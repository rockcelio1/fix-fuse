
-- 1) Render function: strip leftover {{var}} tokens after substitution
CREATE OR REPLACE FUNCTION public.render_notification_template(p_event_key text, p_vars jsonb)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_subject text; v_body text; v_key text; v_val text;
BEGIN
  SELECT subject, body_html INTO v_subject, v_body
  FROM public.system_notification_templates
  WHERE event_key = p_event_key AND enabled = true
  LIMIT 1;

  IF v_subject IS NULL THEN RETURN NULL; END IF;

  FOR v_key, v_val IN
    SELECT k, COALESCE(v::text,'') FROM jsonb_each_text(COALESCE(p_vars,'{}'::jsonb)) AS x(k, v)
  LOOP
    v_subject := replace(v_subject, '{{'||v_key||'}}', v_val);
    v_body    := replace(v_body,    '{{'||v_key||'}}', v_val);
  END LOOP;

  -- Remove any unresolved {{...}} placeholders so users never see raw variable names
  v_subject := regexp_replace(v_subject, '\{\{\s*[a-zA-Z0-9_]+\s*\}\}', '', 'g');
  v_body    := regexp_replace(v_body,    '\{\{\s*[a-zA-Z0-9_]+\s*\}\}', '', 'g');

  RETURN jsonb_build_object('subject', v_subject, 'body_html', v_body);
END;
$function$;

-- 2) Ticket closed/resolved handler: pass the missing variables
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
  v_cta_url text; v_ticket_url text; v_subject text; v_body text;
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
  v_ticket_url := v_base_url || '/chamados/' || NEW.id;
  v_cta_url := v_ticket_url || '?avaliar=1';
  v_event_key := CASE WHEN NEW.status = 'fechado' THEN 'ticket_closed' ELSE 'ticket_resolved' END;

  v_vars := jsonb_build_object(
    'ticket_number', v_number,
    'ticket_title', COALESCE(NEW.title,''),
    'title', COALESCE(NEW.title,''),
    'ticket_url', v_ticket_url,
    'evaluation_url', v_cta_url,
    'resolution_text', v_reason,
    'closure_reason', v_reason,
    'duration', v_duration,
    'user_name', COALESCE(v_user_name,'Usuário'),
    'tech_name', COALESCE(v_tech_name,'Equipe FACOM'),
    'technician_name', COALESCE(v_tech_name,'Equipe FACOM'),
    'system_name', 'Sistema de Chamados FACOM',
    'support_email', 'cpd@facom.com.br',
    'current_date', to_char(now() AT TIME ZONE 'America/Sao_Paulo','DD/MM/YYYY')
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
      'context', v_event_key,
      'related_ticket_id', NEW.id, 'related_user_id', NEW.assigned_to,
      'idempotency_key', v_event_key || ':' || NEW.id::text || ':' || NEW.assigned_to::text
    ));
  END IF;

  RETURN NEW;
END;
$function$;
