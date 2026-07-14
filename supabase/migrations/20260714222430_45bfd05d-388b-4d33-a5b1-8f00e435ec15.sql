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

  -- Deep link com referência ao comentário exato para abrir o chamado
  -- posicionado na mensagem correta do thread.
  v_link := 'https://chamado.facom.com.br/chamados/' || NEW.ticket_id::text
         || '?tab=comments&comment=' || NEW.id::text
         || '#comment-' || NEW.id::text;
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