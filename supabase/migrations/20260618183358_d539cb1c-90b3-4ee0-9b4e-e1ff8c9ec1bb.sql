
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
