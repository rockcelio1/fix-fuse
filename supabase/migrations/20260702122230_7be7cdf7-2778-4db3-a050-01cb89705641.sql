-- 1) Garantir Realtime em in_app_notifications (idempotente)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'in_app_notifications'
  ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.in_app_notifications';
  END IF;
END $$;

ALTER TABLE public.in_app_notifications REPLICA IDENTITY FULL;

-- 2) Abertura de chamado: notificar solicitante + admins (todos os envolvidos)
CREATE OR REPLACE FUNCTION public.handle_ticket_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_actor_id uuid;
  v_actor_name text;
  v_subject text;
  v_html text;
  v_text text;
  v_title text;
  v_number text;
  v_link text;
  v_eval_link text;
  v_status text;
  v_message text;
  v_event_key text;
  v_in_app_title text;
  v_in_app_body text;
  v_eval_block text;
  v_is_reopen boolean;
BEGIN
  v_actor_id := COALESCE(NEW.assigned_to, NEW.opened_by_id, NEW.user_id);
  v_number := COALESCE(NEW.ticket_number, NEW.id::text);
  v_title := COALESCE(NEW.title, 'Chamado');
  v_link := 'https://chamado.facom.com.br/chamados/' || NEW.id::text;
  v_eval_link := v_link || '?avaliar=1';

  v_eval_block :=
    '<div style="background:#fff8e1;border:3px solid #f5a623;border-radius:10px;padding:18px;margin:20px 0;text-align:center">' ||
      '<p style="font-size:20px;font-weight:900;color:#b8860b;margin:0 0 6px;line-height:1.2">⚠️ AVALIAÇÃO OBRIGATÓRIA ⚠️</p>' ||
      '<p style="font-size:18px;font-weight:800;color:#b8860b;margin:0;line-height:1.3">Você só poderá abrir novo chamado APÓS avaliar este chamado!</p>' ||
    '</div>' ||
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:16px auto"><tr>' ||
      '<td align="center" style="padding-right:12px">' ||
        '<a href="' || v_link || '" style="display:inline-block;padding:12px 20px;background:#004a8d;color:#fff;text-decoration:none;border-radius:5px;font-weight:bold">Abrir chamado</a>' ||
      '</td>' ||
      '<td align="center" style="padding-right:8px">' ||
        '<a href="' || v_eval_link || '" style="display:inline-block;padding:12px 20px;background:#e53935;color:#fff;text-decoration:none;border-radius:5px;font-weight:900;box-shadow:0 4px 12px rgba(229,57,53,0.45)">⭐ AVALIAR CHAMADO</a>' ||
      '</td>' ||
      '<td align="left" valign="middle">' ||
        '<span style="font-size:34px;color:#e53935;font-weight:900;line-height:1;display:inline-block">⬅</span>' ||
        '<span style="font-size:13px;color:#e53935;font-weight:800;display:block;line-height:1">AVALIE AQUI</span>' ||
      '</td>' ||
    '</tr></table>';

  SELECT COALESCE(full_name, email) INTO v_actor_name FROM public.profiles WHERE id = v_actor_id;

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

    -- In-app para TODOS os envolvidos (solicitante + admins), com event_key para deduplicação sonora
    BEGIN
      INSERT INTO public.in_app_notifications (user_id, title, content, type_id, related_id, event_key)
      SELECT r.user_id,
             'Chamado ' || v_number || ' aberto',
             CASE WHEN r.user_id = NEW.user_id
                  THEN 'Seu chamado "' || v_title || '" foi registrado.'
                  ELSE 'Novo chamado "' || v_title || '" aberto por ' || COALESCE(v_actor_name, 'usuário') || '.' END,
             'ticket_created', NEW.id,
             'ticket_created:' || NEW.id::text || ':' || r.user_id::text
      FROM public.get_ticket_notification_recipients(NEW.id, NULL, true) r
      ON CONFLICT DO NOTHING;
    EXCEPTION WHEN OTHERS THEN NULL; END;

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
      v_is_reopen := (OLD.status IN ('resolvido','fechado') AND NEW.status NOT IN ('resolvido','fechado'));

      IF v_is_reopen THEN
        v_subject := '[Chamados FACOM] Chamado reaberto #' || v_number;
        v_message := 'O chamado foi reaberto e voltou para atendimento. Todos os envolvidos foram notificados.';
        v_html := '<div style="font-family:Arial,sans-serif;max-width:680px;padding:20px;border:1px solid #f59e0b;border-radius:8px;background:#fffbeb">' ||
          '<h2 style="color:#b45309;margin:0 0 12px">🔄 Chamado reaberto #' || public.escape_html(v_number) || '</h2>' ||
          '<p><b>Título:</b> ' || public.escape_html(v_title) || '</p>' ||
          '<p><b>Status anterior:</b> ' || public.escape_html(OLD.status::text) || ' &rarr; <b>Novo status:</b> ' || public.escape_html(v_status) || '</p>' ||
          '<p>' || public.escape_html(v_message) || '</p>' ||
          '<p><a href="' || v_link || '" style="display:inline-block;background:#b45309;color:#fff;text-decoration:none;padding:10px 16px;border-radius:5px">Abrir chamado</a></p>' ||
          '<p style="font-size:12px;color:#666;margin-top:20px">Mensagem automática do FACOM Service Desk.</p></div>';
        v_text := 'Chamado reaberto #' || v_number || E'\nTítulo: ' || v_title || E'\n' || v_message || E'\n' || v_link;
        PERFORM public.enqueue_ticket_notification_email(
          NEW.id, v_actor_id, 'ticket_reopened', v_subject, v_html, v_text,
          'reopened:' || COALESCE(NEW.updated_at::text, now()::text),
          true,
          jsonb_build_object('operation', 'reopened', 'previous_status', OLD.status, 'new_status', v_status)
        );

        BEGIN
          INSERT INTO public.in_app_notifications (user_id, title, content, type_id, related_id, event_key)
          SELECT r.user_id, 'Chamado ' || v_number || ' reaberto', 'O chamado "' || v_title || '" foi reaberto.', 'ticket_reopened', NEW.id,
                 'ticket_reopened:' || NEW.id::text || ':' || COALESCE(NEW.updated_at::text, now()::text) || ':' || r.user_id::text
          FROM public.get_ticket_notification_recipients(NEW.id, v_actor_id, true) r
          ON CONFLICT DO NOTHING;
        EXCEPTION WHEN OTHERS THEN NULL; END;

      ELSIF v_status IN ('resolvido','fechado') THEN
        -- E-mails/in-app do fechamento são tratados por handle_ticket_closed_notification
        NULL;
      ELSE
        v_subject := '[Chamados FACOM] Atualização no chamado #' || v_number;
        v_message := 'O status do chamado foi alterado para: ' || v_status || '.';
        v_html := '<div style="font-family:Arial,sans-serif;max-width:680px;padding:20px;border:1px solid #e5e7eb;border-radius:8px">' ||
          '<h2 style="color:#004a8d;margin:0 0 12px">Atualização no chamado #' || public.escape_html(v_number) || '</h2>' ||
          '<p><b>Título:</b> ' || public.escape_html(v_title) || '</p><p>' || public.escape_html(v_message) || '</p>' ||
          '<p><a href="' || v_link || '" style="display:inline-block;background:#004a8d;color:#fff;text-decoration:none;padding:10px 16px;border-radius:5px">Abrir chamado</a></p></div>';
        v_text := 'Atualização no chamado #' || v_number || E'\n' || v_message || E'\n' || v_link;
        PERFORM public.enqueue_ticket_notification_email(NEW.id, v_actor_id, 'ticket_updated', v_subject, v_html, v_text,
          'status:' || NEW.id::text || ':' || v_status, false,
          jsonb_build_object('operation', 'status_change', 'status', v_status));
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

-- 3) Fechamento/resolução: in-app para todos os envolvidos (inclui admins)
CREATE OR REPLACE FUNCTION public.handle_ticket_closed_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_user_email text; v_user_name text;
  v_tech_email text; v_tech_name text;
  v_minutes int; v_duration text;
  v_base_url text := 'https://chamado.facom.com.br';
  v_cta_url text; v_subject text; v_body text;
  v_reason text; v_number text;
  v_event_key text;
  v_rendered jsonb;
  v_vars jsonb;
BEGIN
  IF NOT (NEW.status IN ('fechado','resolvido')
          AND (OLD.status IS DISTINCT FROM NEW.status)) THEN
    RETURN NEW;
  END IF;

  SELECT email, COALESCE(full_name, email) INTO v_user_email, v_user_name
  FROM public.profiles WHERE id = NEW.user_id;

  IF NEW.assigned_to IS NOT NULL THEN
    SELECT email, COALESCE(full_name, email) INTO v_tech_email, v_tech_name
    FROM public.profiles WHERE id = NEW.assigned_to;
  END IF;

  v_minutes := GREATEST(0, EXTRACT(EPOCH FROM (COALESCE(NEW.resolved_at, now()) - NEW.created_at))::int / 60);
  IF v_minutes < 60 THEN
    v_duration := v_minutes || ' min';
  ELSIF v_minutes < 1440 THEN
    v_duration := (v_minutes/60) || 'h ' || (v_minutes%60) || 'min';
  ELSE
    v_duration := (v_minutes/1440) || 'd ' || ((v_minutes%1440)/60) || 'h';
  END IF;

  v_reason := COALESCE(NULLIF(trim(NEW.closure_reason),''), 'Não informado');
  v_number := COALESCE(NEW.ticket_number::text, NEW.id::text);
  v_cta_url := v_base_url || '/chamados/' || NEW.id || '?avaliar=1';
  v_event_key := CASE WHEN NEW.status = 'fechado' THEN 'ticket_closed' ELSE 'ticket_resolved' END;

  v_vars := jsonb_build_object(
    'ticket_number', v_number,
    'title', COALESCE(NEW.title,''),
    'closure_reason', v_reason,
    'duration', v_duration,
    'user_name', COALESCE(v_user_name,'Usuário'),
    'tech_name', COALESCE(v_tech_name,'Equipe FACOM')
  );

  BEGIN
    v_rendered := public.render_notification_template(v_event_key, v_vars);
  EXCEPTION WHEN OTHERS THEN
    v_rendered := NULL;
  END;

  IF v_rendered IS NOT NULL THEN
    v_subject := v_rendered->>'subject';
    v_body := '<div style="font-family:Inter,Arial,sans-serif;max-width:640px;margin:0 auto;background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:24px">'
           || (v_rendered->>'body_html')
           || '<div style="text-align:center;margin:24px 0 0"><a href="' || v_cta_url
           || '" style="display:inline-block;background:#dc2626;color:#fff;text-decoration:none;font-weight:700;padding:14px 28px;border-radius:10px">⭐ Avaliar agora</a></div></div>';
  ELSE
    v_subject := 'Chamado #' || v_number || ' foi ' ||
                 CASE WHEN NEW.status='fechado' THEN 'fechado' ELSE 'resolvido' END ||
                 ' — avalie o atendimento';
    v_body :=
      '<div style="font-family:Inter,Arial,sans-serif;max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden">' ||
        '<div style="background:linear-gradient(135deg,#dc2626,#b91c1c);padding:24px 28px;color:#fff">' ||
          '<div style="font-size:12px;letter-spacing:.12em;text-transform:uppercase;opacity:.85">FACOM Service Desk</div>' ||
          '<div style="font-size:22px;font-weight:700;margin-top:6px">Chamado #' || v_number || ' encerrado</div>' ||
        '</div>' ||
        '<div style="padding:24px 28px;color:#111827;font-size:15px;line-height:1.55">' ||
          '<p>Olá, <b>' || COALESCE(v_user_name,'Usuário') || '</b>.</p>' ||
          '<p>Tempo de atendimento: ' || v_duration || ' · Técnico: ' || COALESCE(v_tech_name,'Equipe FACOM') || '</p>' ||
          '<p>Motivo: ' || v_reason || '</p>' ||
          '<div style="text-align:center;margin:24px 0"><a href="' || v_cta_url || '" style="display:inline-block;background:#dc2626;color:#fff;text-decoration:none;font-weight:700;padding:14px 28px;border-radius:10px">⭐ Avaliar agora</a></div>' ||
        '</div>' ||
      '</div>';
  END IF;

  IF v_user_email IS NOT NULL THEN
    PERFORM public.enqueue_email(jsonb_build_object(
      'to', v_user_email, 'subject', v_subject, 'html', v_body,
      'context', v_event_key,
      'related_ticket_id', NEW.id, 'related_user_id', NEW.user_id,
      'idempotency_key', v_event_key || ':' || NEW.id::text || ':' || NEW.user_id::text
    ));
  END IF;

  IF v_tech_email IS NOT NULL AND v_tech_email <> COALESCE(v_user_email,'') THEN
    PERFORM public.enqueue_email(jsonb_build_object(
      'to', v_tech_email, 'subject', v_subject, 'html', v_body,
      'context', v_event_key || '_tech',
      'related_ticket_id', NEW.id, 'related_user_id', NEW.assigned_to,
      'idempotency_key', v_event_key || ':' || NEW.id::text || ':' || NEW.assigned_to::text
    ));
  END IF;

  -- E-mail para administradores (além de solicitante/técnico)
  BEGIN
    PERFORM public.enqueue_email(jsonb_build_object(
      'to', r.email, 'subject', v_subject, 'html', v_body,
      'context', v_event_key || '_admin',
      'related_ticket_id', NEW.id, 'related_user_id', r.user_id,
      'idempotency_key', v_event_key || ':' || NEW.id::text || ':' || r.user_id::text
    ))
    FROM public.get_ticket_notification_recipients(NEW.id, NULL, true) r
    WHERE r.recipient_role = 'administrador'
      AND r.email IS NOT NULL
      AND r.email <> COALESCE(v_user_email,'')
      AND r.email <> COALESCE(v_tech_email,'');
  EXCEPTION WHEN OTHERS THEN NULL; END;

  -- In-app para TODOS os envolvidos (solicitante + técnico + admins)
  BEGIN
    INSERT INTO public.in_app_notifications (user_id, title, content, type_id, related_id, event_key)
    SELECT r.user_id,
           'Chamado ' || v_number || ' ' || CASE WHEN NEW.status='fechado' THEN 'fechado' ELSE 'resolvido' END,
           CASE WHEN r.user_id = NEW.user_id
                THEN 'Avalie o atendimento do chamado "' || COALESCE(NEW.title,'') || '".'
                ELSE 'O chamado "' || COALESCE(NEW.title,'') || '" foi ' ||
                     CASE WHEN NEW.status='fechado' THEN 'fechado' ELSE 'resolvido' END || '.' END,
           v_event_key, NEW.id,
           v_event_key || ':' || NEW.id::text || ':' || r.user_id::text
    FROM public.get_ticket_notification_recipients(NEW.id, NULL, true) r
    ON CONFLICT DO NOTHING;
  EXCEPTION WHEN OTHERS THEN NULL; END;

  RETURN NEW;
END;
$function$;

-- 4) Avaliação: além do e-mail e da notificação admin, criar in-app para todos os envolvidos
CREATE OR REPLACE FUNCTION public.handle_ticket_evaluation_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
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
  v_text := 'Avaliação registrada no chamado #' || COALESCE(v_ticket.ticket_number, v_ticket.id::text) || E'\nNota: ' || NEW.rating::text || '/5 (' || v_classification_label || E')\n' || v_link;

  PERFORM public.enqueue_ticket_notification_email(
    NEW.ticket_id, NEW.user_id, 'ticket_evaluated',
    v_subject, v_html, v_text,
    'evaluation:' || NEW.id::text || ':' || TG_OP, true,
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

  -- In-app (sino) para TODOS os envolvidos, inclusive administradores
  BEGIN
    INSERT INTO public.in_app_notifications (user_id, title, content, type_id, related_id, event_key)
    SELECT r.user_id,
           'Avaliação recebida no chamado ' || COALESCE(v_ticket.ticket_number, v_ticket.id::text),
           COALESCE(v_user_name, 'Usuário') || ' avaliou com nota ' || NEW.rating || '/5 (' || v_classification_label || ').',
           'ticket_evaluated', v_ticket.id,
           'ticket_evaluated:' || NEW.id::text || ':' || TG_OP || ':' || r.user_id::text
    FROM public.get_ticket_notification_recipients(v_ticket.id, NULL, true) r
    ON CONFLICT DO NOTHING;
  EXCEPTION WHEN OTHERS THEN NULL; END;

  RETURN NEW;
END;
$function$;