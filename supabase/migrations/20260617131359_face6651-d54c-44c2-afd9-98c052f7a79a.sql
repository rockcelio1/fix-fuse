CREATE OR REPLACE FUNCTION public.ensure_email_unsubscribe_token(p_email text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_email text := lower(trim(coalesce(p_email, '')));
  v_token text;
BEGIN
  IF v_email = '' THEN
    RETURN NULL;
  END IF;

  INSERT INTO public.email_unsubscribe_tokens (email, token)
  VALUES (v_email, encode(gen_random_bytes(24), 'hex'))
  ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email
  RETURNING token INTO v_token;

  RETURN v_token;
END;
$$;

CREATE OR REPLACE FUNCTION public.html_to_plain_text(p_html text, p_fallback text DEFAULT 'FACOM Service Desk')
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path TO 'public'
AS $$
DECLARE
  v_text text := coalesce(p_html, '');
BEGIN
  v_text := regexp_replace(v_text, '<style[\s\S]*?</style>', '', 'gi');
  v_text := regexp_replace(v_text, '<script[\s\S]*?</script>', '', 'gi');
  v_text := regexp_replace(v_text, '<br\s*/?>', E'\n', 'gi');
  v_text := regexp_replace(v_text, '</(p|div|h[1-6]|li|tr)>', E'\n', 'gi');
  v_text := regexp_replace(v_text, '<[^>]+>', '', 'g');
  v_text := replace(v_text, '&nbsp;', ' ');
  v_text := replace(v_text, '&amp;', '&');
  v_text := replace(v_text, '&lt;', '<');
  v_text := replace(v_text, '&gt;', '>');
  v_text := replace(v_text, '&quot;', '"');
  v_text := replace(v_text, '&#39;', '''');
  v_text := regexp_replace(v_text, E'\n{3,}', E'\n\n', 'g');
  v_text := trim(v_text);
  RETURN coalesce(nullif(v_text, ''), p_fallback, 'FACOM Service Desk');
END;
$$;

CREATE OR REPLACE FUNCTION public.escape_html(p_value text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path TO 'public'
AS $$
DECLARE
  v text := coalesce(p_value, '');
BEGIN
  v := replace(v, '&', '&amp;');
  v := replace(v, '<', '&lt;');
  v := replace(v, '>', '&gt;');
  v := replace(v, '"', '&quot;');
  v := replace(v, '''', '&#39;');
  RETURN v;
END;
$$;

CREATE OR REPLACE FUNCTION public.enqueue_email(message jsonb, queue_name text DEFAULT 'transactional_emails'::text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
    v_log_id uuid := gen_random_uuid();
    v_to text;
    v_subject text;
    v_context text;
    v_from_email text;
    v_from_name text;
    v_user_id uuid;
    v_ticket_id uuid;
    v_result jsonb;
    v_enriched_message jsonb;
    v_sender_domain text := 'notify.chamado.facom.com.br';
    v_metadata jsonb;
    v_html text;
    v_text text;
    v_unsubscribe_token text;
    v_idempotency_key text;
    v_existing_id uuid;
    v_suppressed_reason text;
BEGIN
    v_to := lower(trim(COALESCE(message->>'to', message->>'recipient_email', message->>'email_to')));
    v_subject := COALESCE(NULLIF(message->>'subject', ''), 'FACOM Service Desk');
    v_context := COALESCE(NULLIF(message->>'context', ''), NULLIF(message->>'label', ''), 'general');
    v_user_id := NULLIF(message->>'related_user_id','')::uuid;
    v_ticket_id := NULLIF(message->>'related_ticket_id','')::uuid;
    v_html := COALESCE(message->>'html', '<div>' || public.escape_html(COALESCE(message->>'text', v_subject)) || '</div>');
    v_text := COALESCE(NULLIF(message->>'text', ''), public.html_to_plain_text(v_html, v_subject));
    v_idempotency_key := NULLIF(message->>'idempotency_key', '');
    v_from_email := 'noreply@' || v_sender_domain;
    v_from_name := 'FACOM Service Desk';

    IF v_to IS NULL OR v_to = '' OR v_to !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Destinatário inválido ou não informado');
    END IF;

    IF v_idempotency_key IS NOT NULL THEN
      SELECT id INTO v_existing_id
      FROM public.email_send_logs
      WHERE recipient_email = v_to
        AND status IN ('queued', 'pending', 'sent', 'rate_limited')
        AND (
          metadata->>'idempotency_key' = v_idempotency_key
          OR metadata->'payload'->>'idempotency_key' = v_idempotency_key
          OR metadata->'queue_message'->>'idempotency_key' = v_idempotency_key
        )
        AND created_at > now() - interval '24 hours'
      ORDER BY created_at DESC
      LIMIT 1;

      IF v_existing_id IS NOT NULL THEN
        RETURN jsonb_build_object('success', true, 'status', 'skipped_duplicate', 'log_id', v_existing_id);
      END IF;
    END IF;

    SELECT reason INTO v_suppressed_reason
    FROM public.suppressed_emails
    WHERE lower(email) = v_to
    ORDER BY created_at DESC
    LIMIT 1;

    IF v_suppressed_reason IS NOT NULL THEN
      INSERT INTO public.email_send_logs (
        id, message_id, recipient_email, from_email, email_to, subject, context,
        related_user_id, related_ticket_id, status, template_name, provider, error_message, metadata
      ) VALUES (
        v_log_id, v_log_id::text, v_to, v_from_email, v_to, v_subject, v_context,
        v_user_id, v_ticket_id, 'suppressed', v_context, 'lovable_emails', v_suppressed_reason,
        jsonb_build_object('queue_name', queue_name, 'payload', message, 'idempotency_key', v_idempotency_key)
      );
      RETURN jsonb_build_object('success', true, 'status', 'suppressed', 'log_id', v_log_id);
    END IF;

    v_unsubscribe_token := COALESCE(NULLIF(message->>'unsubscribe_token', ''), public.ensure_email_unsubscribe_token(v_to));

    v_metadata := jsonb_build_object(
        'queue_name', queue_name,
        'payload', message,
        'html', v_html,
        'text', v_text,
        'queued_at', now(),
        'idempotency_key', v_idempotency_key,
        'unsubscribe_token_present', v_unsubscribe_token IS NOT NULL
    );

    INSERT INTO public.email_send_logs (
        id, message_id, recipient_email, from_email, email_to, subject, context,
        related_user_id, related_ticket_id, status, template_name, provider, metadata
    ) VALUES (
        v_log_id, v_log_id::text, v_to, v_from_email, v_to, v_subject, v_context,
        v_user_id, v_ticket_id, 'queued', v_context, 'lovable_emails', v_metadata
    );

    v_enriched_message := message
      || jsonb_build_object(
        'to', v_to,
        'recipient_email', v_to,
        'message_id', v_log_id,
        'idempotency_key', COALESCE(v_idempotency_key, v_log_id::text),
        'purpose', COALESCE(message->>'purpose', 'transactional'),
        'from', v_from_name || ' <' || v_from_email || '>',
        'sender_domain', v_sender_domain,
        'subject', v_subject,
        'html', v_html,
        'text', v_text,
        'unsubscribe_token', v_unsubscribe_token,
        'queued_at', COALESCE(message->>'queued_at', now()::text),
        'label', v_context
      );

    BEGIN
        SELECT pgmq.send(queue_name, v_enriched_message) INTO v_result;
        UPDATE public.email_send_logs
        SET metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object('pgmq_id', v_result, 'queue_message', v_enriched_message)
        WHERE id = v_log_id;
        RETURN jsonb_build_object('success', true, 'status', 'queued', 'log_id', v_log_id);
    EXCEPTION WHEN OTHERS THEN
        UPDATE public.email_send_logs
        SET status = 'failed', error_message = SQLERRM
        WHERE id = v_log_id;
        RETURN jsonb_build_object('success', false, 'error', SQLERRM, 'log_id', v_log_id);
    END;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_ticket_notification_recipients(
  p_ticket_id uuid,
  p_actor_id uuid DEFAULT NULL,
  p_include_actor boolean DEFAULT false
)
RETURNS TABLE(user_id uuid, email text, full_name text, recipient_role text, reason text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  WITH ticket AS (
    SELECT id, user_id, opened_by_id, assigned_to
    FROM public.tickets
    WHERE id = p_ticket_id
  ), candidates AS (
    SELECT t.user_id, 1 AS priority, 'criador' AS reason FROM ticket t WHERE t.user_id IS NOT NULL
    UNION ALL
    SELECT t.opened_by_id, 2, 'abriu_o_chamado' FROM ticket t WHERE t.opened_by_id IS NOT NULL
    UNION ALL
    SELECT t.assigned_to, 3, 'tecnico_atribuido' FROM ticket t WHERE t.assigned_to IS NOT NULL
    UNION ALL
    SELECT DISTINCT c.author_id, 4, 'respondeu' FROM public.ticket_comments c WHERE c.ticket_id = p_ticket_id
    UNION ALL
    SELECT DISTINCT e.user_id, 5, 'avaliou' FROM public.ticket_evaluations e WHERE e.ticket_id = p_ticket_id
    UNION ALL
    SELECT p.id, 6, 'administrador' FROM public.profiles p
    WHERE p.is_active = true
      AND p.role = 'administrador'
      AND NOT EXISTS (SELECT 1 FROM ticket t WHERE t.assigned_to IS NOT NULL)
  ), ranked AS (
    SELECT DISTINCT ON (lower(p.email))
      p.id AS user_id,
      lower(trim(p.email)) AS email,
      p.full_name,
      p.role AS recipient_role,
      c.reason,
      c.priority
    FROM candidates c
    JOIN public.profiles p ON p.id = c.user_id
    WHERE p.is_active = true
      AND p.email IS NOT NULL
      AND trim(p.email) <> ''
      AND (p_include_actor OR p_actor_id IS NULL OR p.id IS DISTINCT FROM p_actor_id)
    ORDER BY lower(p.email), c.priority
  )
  SELECT r.user_id, r.email, r.full_name, r.recipient_role, r.reason
  FROM ranked r
  ORDER BY r.priority, r.full_name NULLS LAST, r.email;
$$;

CREATE OR REPLACE FUNCTION public.enqueue_ticket_notification_email(
  p_ticket_id uuid,
  p_actor_id uuid,
  p_context text,
  p_subject text,
  p_html text,
  p_text text DEFAULT NULL,
  p_event_id text DEFAULT NULL,
  p_include_actor boolean DEFAULT false,
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_rec record;
  v_count integer := 0;
  v_idempotency_key text;
BEGIN
  FOR v_rec IN
    SELECT * FROM public.get_ticket_notification_recipients(p_ticket_id, p_actor_id, p_include_actor)
  LOOP
    v_idempotency_key := p_context || ':' || p_ticket_id::text || ':' || COALESCE(p_event_id, 'event') || ':' || v_rec.user_id::text;

    PERFORM public.enqueue_email(
      jsonb_build_object(
        'to', v_rec.email,
        'subject', p_subject,
        'html', p_html,
        'text', COALESCE(p_text, public.html_to_plain_text(p_html, p_subject)),
        'context', p_context,
        'label', p_context,
        'related_ticket_id', p_ticket_id,
        'related_user_id', v_rec.user_id,
        'idempotency_key', v_idempotency_key,
        'metadata', p_metadata || jsonb_build_object('recipient_reason', v_rec.reason)
      ),
      'transactional_emails'
    );
    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_ticket_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_actor_id uuid;
  v_actor_name text;
  v_subject text;
  v_html text;
  v_text text;
  v_title text;
  v_number text;
  v_link text;
  v_status text;
  v_message text;
BEGIN
  v_actor_id := COALESCE(NEW.assigned_to, NEW.opened_by_id, NEW.user_id);
  v_number := COALESCE(NEW.ticket_number, NEW.id::text);
  v_title := COALESCE(NEW.title, 'Chamado');
  v_link := 'https://chamado.facom.com.br/chamados/' || NEW.id::text;

  SELECT COALESCE(full_name, email) INTO v_actor_name
  FROM public.profiles
  WHERE id = v_actor_id;

  IF TG_OP = 'INSERT' THEN
    v_subject := '[Chamados FACOM] Chamado aberto #' || v_number;
    v_message := 'O chamado foi registrado com sucesso e será acompanhado pela equipe responsável.';
    v_html := '<div style="font-family:Arial,sans-serif;max-width:680px;padding:20px;border:1px solid #e5e7eb;border-radius:8px">' ||
      '<h2 style="color:#004a8d;margin:0 0 12px">Chamado aberto #' || public.escape_html(v_number) || '</h2>' ||
      '<p><b>Título:</b> ' || public.escape_html(v_title) || '</p>' ||
      '<p>' || public.escape_html(v_message) || '</p>' ||
      '<p><a href="' || v_link || '" style="display:inline-block;background:#004a8d;color:#fff;text-decoration:none;padding:10px 16px;border-radius:5px">Abrir chamado</a></p>' ||
      '<p style="font-size:12px;color:#666;margin-top:20px">Mensagem automática do FACOM Service Desk.</p></div>';
    v_text := 'Chamado aberto #' || v_number || E'\nTítulo: ' || v_title || E'\n' || v_message || E'\n' || v_link;

    PERFORM public.enqueue_ticket_notification_email(NEW.id, NEW.user_id, 'ticket_created', v_subject, v_html, v_text, 'created:' || NEW.id::text, true,
      jsonb_build_object('operation', 'insert'));

    BEGIN
      INSERT INTO public.in_app_notifications (user_id, title, content, type_id, related_id)
      VALUES (NEW.user_id, 'Chamado ' || v_number || ' aberto', 'Seu chamado "' || v_title || '" foi registrado.', 'ticket_created', NEW.id);
    EXCEPTION WHEN OTHERS THEN NULL;
    END;

    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.assigned_to IS DISTINCT FROM OLD.assigned_to AND NEW.assigned_to IS NOT NULL THEN
      v_status := 'Atribuído';
      v_subject := '[Chamados FACOM] Chamado atribuído #' || v_number;
      v_message := 'O chamado foi atribuído ao responsável técnico.';
      v_html := '<div style="font-family:Arial,sans-serif;max-width:680px;padding:20px;border:1px solid #e5e7eb;border-radius:8px">' ||
        '<h2 style="color:#004a8d;margin:0 0 12px">Chamado atribuído #' || public.escape_html(v_number) || '</h2>' ||
        '<p><b>Título:</b> ' || public.escape_html(v_title) || '</p><p><b>Status:</b> ' || v_status || '</p>' ||
        '<p>' || public.escape_html(v_message) || '</p><p><a href="' || v_link || '" style="display:inline-block;background:#004a8d;color:#fff;text-decoration:none;padding:10px 16px;border-radius:5px">Abrir chamado</a></p>' ||
        '<p style="font-size:12px;color:#666;margin-top:20px">Mensagem automática do FACOM Service Desk.</p></div>';
      v_text := 'Chamado atribuído #' || v_number || E'\nTítulo: ' || v_title || E'\n' || v_message || E'\n' || v_link;
      PERFORM public.enqueue_ticket_notification_email(NEW.id, v_actor_id, 'ticket_assigned', v_subject, v_html, v_text, 'assigned:' || NEW.assigned_to::text, false,
        jsonb_build_object('operation', 'assigned', 'assigned_to', NEW.assigned_to));
    END IF;

    IF NEW.status IS DISTINCT FROM OLD.status THEN
      v_status := NEW.status::text;
      IF v_status = 'resolvido' THEN
        v_subject := '[Chamados FACOM] Chamado resolvido #' || v_number;
        v_message := 'O chamado foi marcado como resolvido. Acesse o sistema para conferir a solução e registrar sua avaliação.';
        PERFORM public.enqueue_ticket_notification_email(
          NEW.id, v_actor_id, 'ticket_resolved', v_subject,
          '<div style="font-family:Arial,sans-serif;max-width:680px;padding:20px;border:1px solid #e5e7eb;border-radius:8px"><h2 style="color:#15803d;margin:0 0 12px">Chamado resolvido #' || public.escape_html(v_number) || '</h2><p><b>Título:</b> ' || public.escape_html(v_title) || '</p><p>' || public.escape_html(v_message) || '</p>' || CASE WHEN COALESCE(NEW.solution, '') <> '' THEN '<div style="background:#f0fdf4;border-left:4px solid #15803d;padding:12px;margin:12px 0;white-space:pre-wrap"><b>Solução:</b><br>' || public.escape_html(NEW.solution) || '</div>' ELSE '' END || '<p><a href="' || v_link || '" style="display:inline-block;background:#15803d;color:#fff;text-decoration:none;padding:10px 16px;border-radius:5px">Abrir chamado</a></p><p style="font-size:12px;color:#666;margin-top:20px">Mensagem automática do FACOM Service Desk.</p></div>',
          'Chamado resolvido #' || v_number || E'\nTítulo: ' || v_title || E'\n' || v_message || E'\n' || COALESCE(NEW.solution, '') || E'\n' || v_link,
          'resolved:' || v_status || ':' || COALESCE(NEW.resolved_at::text, now()::text),
          false,
          jsonb_build_object('operation', 'status_change', 'status', v_status)
        );
      ELSE
        v_subject := '[Chamados FACOM] Atualização no chamado #' || v_number;
        v_message := 'O status do chamado foi alterado para: ' || v_status || '.';
        PERFORM public.enqueue_ticket_notification_email(
          NEW.id, v_actor_id, 'ticket_updated', v_subject,
          '<div style="font-family:Arial,sans-serif;max-width:680px;padding:20px;border:1px solid #e5e7eb;border-radius:8px"><h2 style="color:#004a8d;margin:0 0 12px">Atualização no chamado #' || public.escape_html(v_number) || '</h2><p><b>Título:</b> ' || public.escape_html(v_title) || '</p><p><b>Status:</b> ' || public.escape_html(v_status) || '</p><p>' || public.escape_html(v_message) || '</p><p><a href="' || v_link || '" style="display:inline-block;background:#004a8d;color:#fff;text-decoration:none;padding:10px 16px;border-radius:5px">Abrir chamado</a></p><p style="font-size:12px;color:#666;margin-top:20px">Mensagem automática do FACOM Service Desk.</p></div>',
          'Atualização no chamado #' || v_number || E'\nTítulo: ' || v_title || E'\nStatus: ' || v_status || E'\n' || v_link,
          'status:' || v_status,
          false,
          jsonb_build_object('operation', 'status_change', 'status', v_status)
        );
      END IF;
    ELSIF NEW.atendimento_procedimentos IS DISTINCT FROM OLD.atendimento_procedimentos AND COALESCE(NEW.atendimento_procedimentos, '') <> '' THEN
      v_subject := '[Chamados FACOM] Procedimentos atualizados #' || v_number;
      v_message := 'Os procedimentos de atendimento do chamado foram atualizados.';
      PERFORM public.enqueue_ticket_notification_email(
        NEW.id, v_actor_id, 'ticket_updated', v_subject,
        '<div style="font-family:Arial,sans-serif;max-width:680px;padding:20px;border:1px solid #e5e7eb;border-radius:8px"><h2 style="color:#004a8d;margin:0 0 12px">Procedimentos atualizados #' || public.escape_html(v_number) || '</h2><p><b>Título:</b> ' || public.escape_html(v_title) || '</p><p>' || public.escape_html(v_message) || '</p><div style="background:#f8fafc;border-left:4px solid #004a8d;padding:12px;margin:12px 0;white-space:pre-wrap">' || public.escape_html(NEW.atendimento_procedimentos) || '</div><p><a href="' || v_link || '" style="display:inline-block;background:#004a8d;color:#fff;text-decoration:none;padding:10px 16px;border-radius:5px">Abrir chamado</a></p><p style="font-size:12px;color:#666;margin-top:20px">Mensagem automática do FACOM Service Desk.</p></div>',
        'Procedimentos atualizados #' || v_number || E'\nTítulo: ' || v_title || E'\n' || COALESCE(NEW.atendimento_procedimentos, '') || E'\n' || v_link,
        'procedures:' || COALESCE(md5(NEW.atendimento_procedimentos), ''),
        false,
        jsonb_build_object('operation', 'procedures_updated')
      );
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_comment_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_ticket public.tickets%ROWTYPE;
  v_author_name text;
  v_subject text;
  v_html text;
  v_text text;
  v_link text;
BEGIN
  SELECT * INTO v_ticket FROM public.tickets WHERE id = NEW.ticket_id;
  IF v_ticket.id IS NULL THEN RETURN NEW; END IF;

  SELECT COALESCE(full_name, email) INTO v_author_name
  FROM public.profiles WHERE id = NEW.author_id;

  v_link := 'https://chamado.facom.com.br/chamados/' || NEW.ticket_id::text;
  v_subject := '[Chamados FACOM] Novo comentário #' || COALESCE(v_ticket.ticket_number, NEW.ticket_id::text);
  v_html := '<div style="font-family:Arial,sans-serif;max-width:680px;padding:20px;border:1px solid #e5e7eb;border-radius:8px">' ||
    '<h2 style="color:#004a8d;margin:0 0 12px">Novo comentário no chamado #' || public.escape_html(COALESCE(v_ticket.ticket_number, NEW.ticket_id::text)) || '</h2>' ||
    '<p><b>Título:</b> ' || public.escape_html(COALESCE(v_ticket.title, 'Chamado')) || '</p>' ||
    '<p><b>Comentado por:</b> ' || public.escape_html(COALESCE(v_author_name, 'Usuário')) || '</p>' ||
    '<div style="background:#eef5ff;border-left:4px solid #004a8d;padding:12px;margin:12px 0;white-space:pre-wrap">' || public.escape_html(NEW.body) || '</div>' ||
    '<p><a href="' || v_link || '" style="display:inline-block;background:#004a8d;color:#fff;text-decoration:none;padding:10px 16px;border-radius:5px">Abrir chamado</a></p>' ||
    '<p style="font-size:12px;color:#666;margin-top:20px">Mensagem automática do FACOM Service Desk.</p></div>';
  v_text := 'Novo comentário no chamado #' || COALESCE(v_ticket.ticket_number, NEW.ticket_id::text) || E'\nTítulo: ' || COALESCE(v_ticket.title, 'Chamado') || E'\nComentado por: ' || COALESCE(v_author_name, 'Usuário') || E'\n' || NEW.body || E'\n' || v_link;

  PERFORM public.enqueue_ticket_notification_email(
    NEW.ticket_id,
    NEW.author_id,
    'ticket_commented',
    v_subject,
    v_html,
    v_text,
    'comment:' || NEW.id::text,
    false,
    jsonb_build_object('operation', 'comment', 'comment_id', NEW.id)
  );

  BEGIN
    INSERT INTO public.ticket_history (ticket_id, actor_id, action, details)
    VALUES (NEW.ticket_id, NEW.author_id, 'notificacao_enfileirada', jsonb_build_object('canal', 'email', 'evento', 'ticket_commented'));
  EXCEPTION WHEN OTHERS THEN NULL;
  END;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_ticket_evaluation_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_ticket public.tickets%ROWTYPE;
  v_user_name text;
  v_subject text;
  v_html text;
  v_text text;
  v_classification_label text;
  v_link text;
BEGIN
  SELECT * INTO v_ticket FROM public.tickets WHERE id = NEW.ticket_id;
  IF v_ticket.id IS NULL THEN RETURN NEW; END IF;

  SELECT COALESCE(full_name, email) INTO v_user_name
  FROM public.profiles WHERE id = NEW.user_id;

  v_classification_label := CASE NEW.classification
    WHEN 'pessimo' THEN 'Péssimo'
    WHEN 'ruim' THEN 'Ruim'
    WHEN 'regular' THEN 'Regular'
    WHEN 'bom' THEN 'Bom'
    WHEN 'otimo' THEN 'Ótimo'
    ELSE COALESCE(NEW.classification, 'Não informado')
  END;

  v_link := 'https://chamado.facom.com.br/chamados/' || NEW.ticket_id::text;
  v_subject := '[Chamados FACOM] Avaliação recebida #' || COALESCE(v_ticket.ticket_number, v_ticket.id::text);
  v_html := '<div style="font-family:Arial,sans-serif;max-width:680px;padding:20px;border:1px solid #e5e7eb;border-radius:8px">' ||
    '<h2 style="color:#004a8d;margin:0 0 12px">Avaliação registrada no chamado #' || public.escape_html(COALESCE(v_ticket.ticket_number, v_ticket.id::text)) || '</h2>' ||
    '<p><b>Título:</b> ' || public.escape_html(COALESCE(v_ticket.title, 'Chamado')) || '</p>' ||
    '<p><b>Avaliado por:</b> ' || public.escape_html(COALESCE(v_user_name, 'Usuário')) || '</p>' ||
    '<p><b>Nota:</b> ' || NEW.rating::text || '/5 (' || public.escape_html(v_classification_label) || ')</p>' ||
    '<p><b>Resolvido na visão do usuário:</b> ' || CASE WHEN NEW.is_resolved THEN 'Sim' ELSE 'Não' END || '</p>' ||
    CASE WHEN COALESCE(NEW.feedback_text,'') <> '' THEN '<div style="background:#eef5ff;border-left:4px solid #004a8d;padding:12px;margin:12px 0;white-space:pre-wrap"><b>Comentário:</b><br>' || public.escape_html(NEW.feedback_text) || '</div>' ELSE '' END ||
    CASE WHEN COALESCE(NEW.pending_reason,'') <> '' THEN '<div style="background:#fff7ed;border-left:4px solid #ea580c;padding:12px;margin:12px 0;white-space:pre-wrap"><b>Pendência relatada:</b><br>' || public.escape_html(NEW.pending_reason) || '</div>' ELSE '' END ||
    '<p><a href="' || v_link || '" style="display:inline-block;background:#004a8d;color:#fff;text-decoration:none;padding:10px 16px;border-radius:5px">Abrir chamado</a></p>' ||
    '<p style="font-size:12px;color:#666;margin-top:20px">Mensagem automática do FACOM Service Desk.</p></div>';
  v_text := 'Avaliação registrada no chamado #' || COALESCE(v_ticket.ticket_number, v_ticket.id::text) || E'\nTítulo: ' || COALESCE(v_ticket.title, 'Chamado') || E'\nAvaliado por: ' || COALESCE(v_user_name, 'Usuário') || E'\nNota: ' || NEW.rating::text || '/5 (' || v_classification_label || E')\nResolvido: ' || CASE WHEN NEW.is_resolved THEN 'Sim' ELSE 'Não' END || E'\n' || COALESCE(NEW.feedback_text, '') || E'\n' || COALESCE(NEW.pending_reason, '') || E'\n' || v_link;

  PERFORM public.enqueue_ticket_notification_email(
    NEW.ticket_id,
    NEW.user_id,
    'ticket_evaluated',
    v_subject,
    v_html,
    v_text,
    'evaluation:' || NEW.id::text || ':' || TG_OP,
    true,
    jsonb_build_object('operation', 'evaluation', 'evaluation_id', NEW.id, 'rating', NEW.rating, 'classification', NEW.classification, 'is_resolved', NEW.is_resolved)
  );

  PERFORM public.create_admin_notification(
    p_type      => 'ticket_evaluated',
    p_title     => 'Avaliação no chamado #' || COALESCE(v_ticket.ticket_number, v_ticket.id::text),
    p_body      => COALESCE(v_user_name, 'Usuário') || ' avaliou o chamado "' || v_ticket.title || '" com nota ' || NEW.rating || '/5 (' || v_classification_label || ').',
    p_event_key => 'ticket_evaluated:' || NEW.id::text || ':' || TG_OP,
    p_ticket_id => v_ticket.id,
    p_priority  => CASE WHEN NEW.rating <= 2 OR NOT NEW.is_resolved THEN 'high' ELSE 'normal' END,
    p_link      => '/chamados/' || v_ticket.id::text,
    p_metadata  => jsonb_build_object('evaluation_id', NEW.id, 'rating', NEW.rating, 'classification', NEW.classification, 'is_resolved', NEW.is_resolved, 'evaluator_id', NEW.user_id, 'evaluator_name', v_user_name)
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_ticket_notification ON public.tickets;
CREATE TRIGGER tr_ticket_notification
AFTER INSERT OR UPDATE ON public.tickets
FOR EACH ROW EXECUTE FUNCTION public.handle_ticket_notification();

DROP TRIGGER IF EXISTS tr_comment_notification ON public.ticket_comments;
CREATE TRIGGER tr_comment_notification
AFTER INSERT ON public.ticket_comments
FOR EACH ROW EXECUTE FUNCTION public.handle_comment_notification();

DROP TRIGGER IF EXISTS tr_evaluation_notification ON public.ticket_evaluations;
CREATE TRIGGER tr_evaluation_notification
AFTER INSERT OR UPDATE ON public.ticket_evaluations
FOR EACH ROW EXECUTE FUNCTION public.handle_ticket_evaluation_notification();

GRANT EXECUTE ON FUNCTION public.ensure_email_unsubscribe_token(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.html_to_plain_text(text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.escape_html(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.enqueue_email(jsonb, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_ticket_notification_recipients(uuid, uuid, boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.enqueue_ticket_notification_email(uuid, uuid, text, text, text, text, text, boolean, jsonb) TO service_role;