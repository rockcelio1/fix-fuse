-- Enrich comment notification e-mail with ticket context summary + last message
-- and keep the deep link pointing to the exact comment for direct reply.
CREATE OR REPLACE FUNCTION public.handle_comment_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_ticket public.tickets%ROWTYPE;
  v_author_name text;
  v_category_name text;
  v_subject text;
  v_html text;
  v_text text;
  v_link text;
  v_summary text;
  v_prev_body text;
  v_prev_author text;
  v_prev_at timestamptz;
BEGIN
  SELECT * INTO v_ticket FROM public.tickets WHERE id = NEW.ticket_id;
  IF v_ticket.id IS NULL THEN RETURN NEW; END IF;

  SELECT COALESCE(full_name, email) INTO v_author_name
  FROM public.profiles WHERE id = NEW.author_id;

  BEGIN
    SELECT name INTO v_category_name FROM public.ticket_categories WHERE id = v_ticket.category_id;
  EXCEPTION WHEN OTHERS THEN v_category_name := NULL;
  END;

  -- Resumo do contexto: primeiros 240 chars da descrição original.
  v_summary := COALESCE(NULLIF(TRIM(v_ticket.description), ''), '');
  IF length(v_summary) > 240 THEN
    v_summary := substr(v_summary, 1, 240) || '…';
  END IF;

  -- Última mensagem anterior a esta (para dar contexto da conversa).
  SELECT c.body, COALESCE(p.full_name, p.email), c.created_at
    INTO v_prev_body, v_prev_author, v_prev_at
  FROM public.ticket_comments c
  LEFT JOIN public.profiles p ON p.id = c.author_id
  WHERE c.ticket_id = NEW.ticket_id AND c.id <> NEW.id
  ORDER BY c.created_at DESC
  LIMIT 1;
  IF v_prev_body IS NOT NULL AND length(v_prev_body) > 240 THEN
    v_prev_body := substr(v_prev_body, 1, 240) || '…';
  END IF;

  v_link := 'https://chamado.facom.com.br/chamados/' || NEW.ticket_id::text
         || '?tab=comments&comment=' || NEW.id::text
         || '&source=email#comment-' || NEW.id::text;

  v_subject := '[Chamados FACOM] Novo comentário #' || COALESCE(v_ticket.ticket_number, NEW.ticket_id::text);

  v_html := '<div style="font-family:Arial,sans-serif;max-width:680px;padding:20px;border:1px solid #e5e7eb;border-radius:8px">'
    || '<h2 style="color:#004a8d;margin:0 0 12px">Novo comentário no chamado #' || public.escape_html(COALESCE(v_ticket.ticket_number, NEW.ticket_id::text)) || '</h2>'
    || '<p style="margin:4px 0"><b>Título:</b> ' || public.escape_html(COALESCE(v_ticket.title, 'Chamado')) || '</p>'
    || CASE WHEN v_category_name IS NOT NULL
         THEN '<p style="margin:4px 0"><b>Categoria:</b> ' || public.escape_html(v_category_name) || '</p>'
         ELSE '' END
    || '<p style="margin:4px 0"><b>Status:</b> ' || public.escape_html(COALESCE(v_ticket.status::text, '—')) || '</p>'
    || CASE WHEN v_summary <> ''
         THEN '<p style="margin:8px 0 4px"><b>Resumo do chamado:</b></p>'
              || '<div style="background:#f8fafc;border:1px solid #e5e7eb;border-radius:6px;padding:10px;color:#334155;white-space:pre-wrap">' || public.escape_html(v_summary) || '</div>'
         ELSE '' END
    || CASE WHEN v_prev_body IS NOT NULL
         THEN '<p style="margin:14px 0 4px"><b>Última mensagem</b> — ' || public.escape_html(COALESCE(v_prev_author, 'Usuário')) || ':</p>'
              || '<div style="background:#f1f5f9;border-left:3px solid #94a3b8;padding:10px;white-space:pre-wrap;color:#475569">' || public.escape_html(v_prev_body) || '</div>'
         ELSE '' END
    || '<p style="margin:14px 0 4px"><b>Nova mensagem</b> — ' || public.escape_html(COALESCE(v_author_name, 'Usuário')) || ':</p>'
    || '<div style="background:#eef5ff;border-left:4px solid #004a8d;padding:12px;margin:0 0 12px;white-space:pre-wrap">' || public.escape_html(NEW.body) || '</div>'
    || '<p><a href="' || v_link || '" style="display:inline-block;background:#004a8d;color:#fff;text-decoration:none;padding:10px 18px;border-radius:5px;font-weight:600">Responder este comentário</a></p>'
    || '<p style="font-size:12px;color:#666;margin-top:20px">Ao clicar você será levado direto ao ponto exato desta mensagem no chamado.</p>'
    || '</div>';

  v_text := 'Novo comentário no chamado #' || COALESCE(v_ticket.ticket_number, NEW.ticket_id::text)
    || E'\nTítulo: ' || COALESCE(v_ticket.title, 'Chamado')
    || CASE WHEN v_summary <> '' THEN E'\nResumo: ' || v_summary ELSE '' END
    || CASE WHEN v_prev_body IS NOT NULL THEN E'\nÚltima mensagem (' || COALESCE(v_prev_author,'Usuário') || '): ' || v_prev_body ELSE '' END
    || E'\nNova mensagem (' || COALESCE(v_author_name, 'Usuário') || '): ' || NEW.body
    || E'\nAbrir: ' || v_link;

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