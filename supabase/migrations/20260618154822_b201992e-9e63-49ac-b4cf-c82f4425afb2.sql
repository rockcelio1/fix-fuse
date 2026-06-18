
-- Plug DB-managed templates into existing triggers + mirror events into in_app_notifications
-- with the correct event_key so user sound preferences are respected.

-- 1) handle_ticket_closed_notification: try render_notification_template first, fallback to inline.
--    Also insert in_app_notifications for requester and technician (event_key = ticket_closed/ticket_resolved).
CREATE OR REPLACE FUNCTION public.handle_ticket_closed_notification()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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

  SELECT email, display_name INTO v_user_email, v_user_name
  FROM public.profiles WHERE id = NEW.user_id;

  IF NEW.assigned_to IS NOT NULL THEN
    SELECT email, display_name INTO v_tech_email, v_tech_name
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

  -- Try DB template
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
    -- Fallback inline (preserves previous behavior)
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

  -- E-mails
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

  -- In-app mirror with correct event_key (respeita preferências de som)
  BEGIN
    INSERT INTO public.in_app_notifications (user_id, title, content, type_id, related_id)
    VALUES (NEW.user_id,
            'Chamado ' || v_number || ' ' || CASE WHEN NEW.status='fechado' THEN 'fechado' ELSE 'resolvido' END,
            'Avalie o atendimento do chamado "' || COALESCE(NEW.title,'') || '".',
            v_event_key, NEW.id);
  EXCEPTION WHEN OTHERS THEN NULL; END;

  IF NEW.assigned_to IS NOT NULL AND NEW.assigned_to <> NEW.user_id THEN
    BEGIN
      INSERT INTO public.in_app_notifications (user_id, title, content, type_id, related_id)
      VALUES (NEW.assigned_to,
              'Chamado ' || v_number || ' encerrado',
              'O chamado "' || COALESCE(NEW.title,'') || '" foi encerrado.',
              v_event_key, NEW.id);
    EXCEPTION WHEN OTHERS THEN NULL; END;
  END IF;

  RETURN NEW;
END;
$$;

-- 2) handle_comment_notification: keep existing e-mail enqueue, add DB template attempt + in_app mirror.
CREATE OR REPLACE FUNCTION public.handle_comment_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ticket public.tickets%ROWTYPE;
  v_author_name text;
  v_subject text;
  v_html text;
  v_text text;
  v_link text;
  v_rendered jsonb;
  v_vars jsonb;
  v_rec record;
BEGIN
  SELECT * INTO v_ticket FROM public.tickets WHERE id = NEW.ticket_id;
  IF v_ticket.id IS NULL THEN RETURN NEW; END IF;

  SELECT COALESCE(full_name, email) INTO v_author_name
  FROM public.profiles WHERE id = NEW.author_id;

  v_link := 'https://chamado.facom.com.br/chamados/' || NEW.ticket_id::text;
  v_vars := jsonb_build_object(
    'ticket_number', COALESCE(v_ticket.ticket_number, NEW.ticket_id::text),
    'title', COALESCE(v_ticket.title,'Chamado'),
    'author', COALESCE(v_author_name,'Usuário')
  );

  BEGIN
    v_rendered := public.render_notification_template('ticket_commented', v_vars);
  EXCEPTION WHEN OTHERS THEN v_rendered := NULL; END;

  IF v_rendered IS NOT NULL THEN
    v_subject := v_rendered->>'subject';
    v_html := '<div style="font-family:Inter,Arial,sans-serif;max-width:680px;padding:20px;border:1px solid #e5e7eb;border-radius:8px">'
           || (v_rendered->>'body_html')
           || '<div style="background:#eef5ff;border-left:4px solid #004a8d;padding:12px;margin:12px 0;white-space:pre-wrap">'
           || public.escape_html(NEW.body) || '</div>'
           || '<p><a href="' || v_link || '" style="display:inline-block;background:#004a8d;color:#fff;text-decoration:none;padding:10px 16px;border-radius:5px">Abrir chamado</a></p></div>';
  ELSE
    v_subject := '[Chamados FACOM] Novo comentário #' || COALESCE(v_ticket.ticket_number, NEW.ticket_id::text);
    v_html := '<div style="font-family:Arial,sans-serif;max-width:680px;padding:20px;border:1px solid #e5e7eb;border-radius:8px">' ||
      '<h2 style="color:#004a8d;margin:0 0 12px">Novo comentário no chamado #' || public.escape_html(COALESCE(v_ticket.ticket_number, NEW.ticket_id::text)) || '</h2>' ||
      '<p><b>Comentado por:</b> ' || public.escape_html(COALESCE(v_author_name, 'Usuário')) || '</p>' ||
      '<div style="background:#eef5ff;border-left:4px solid #004a8d;padding:12px;margin:12px 0;white-space:pre-wrap">' || public.escape_html(NEW.body) || '</div>' ||
      '<p><a href="' || v_link || '" style="display:inline-block;background:#004a8d;color:#fff;text-decoration:none;padding:10px 16px;border-radius:5px">Abrir chamado</a></p></div>';
  END IF;

  v_text := 'Novo comentário no chamado ' || COALESCE(v_ticket.ticket_number, NEW.ticket_id::text) || E'\n' || NEW.body || E'\n' || v_link;

  PERFORM public.enqueue_ticket_notification_email(
    NEW.ticket_id, NEW.author_id, 'ticket_commented',
    v_subject, v_html, v_text,
    'comment:' || NEW.id::text, false,
    jsonb_build_object('operation','comment','comment_id', NEW.id)
  );

  -- In-app mirror with event_key=ticket_commented for every recipient
  FOR v_rec IN
    SELECT * FROM public.get_ticket_notification_recipients(NEW.ticket_id, NEW.author_id, false)
  LOOP
    BEGIN
      INSERT INTO public.in_app_notifications (user_id, title, content, type_id, related_id)
      VALUES (v_rec.user_id,
              'Novo comentário no chamado ' || COALESCE(v_ticket.ticket_number, NEW.ticket_id::text),
              COALESCE(v_author_name,'Usuário') || ': ' || LEFT(NEW.body, 180),
              'ticket_commented', NEW.ticket_id);
    EXCEPTION WHEN OTHERS THEN NULL; END;
  END LOOP;

  RETURN NEW;
END;
$$;
