
-- Enhance render_notification_template to detect missing variables, log a warning,
-- and safely remove any unresolved placeholders. render remains non-blocking:
-- logging failures never break message rendering.
CREATE OR REPLACE FUNCTION public.render_notification_template(p_event_key text, p_vars jsonb)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_subject text;
  v_body text;
  v_template_id uuid;
  v_key text;
  v_val text;
  v_missing text[] := ARRAY[]::text[];
  v_var text;
  v_combined text;
BEGIN
  SELECT id, subject, body_html
    INTO v_template_id, v_subject, v_body
  FROM public.system_notification_templates
  WHERE event_key = p_event_key AND enabled = true
  LIMIT 1;

  IF v_subject IS NULL THEN RETURN NULL; END IF;

  FOR v_key, v_val IN
    SELECT k, COALESCE(v::text, '') FROM jsonb_each_text(COALESCE(p_vars, '{}'::jsonb)) AS x(k, v)
  LOOP
    -- Empty/whitespace values count as missing so the caller sees a real gap.
    IF v_val IS NULL OR btrim(v_val) = '' THEN
      IF NOT (v_key = ANY (v_missing)) THEN
        v_missing := array_append(v_missing, v_key);
      END IF;
    ELSE
      v_subject := replace(v_subject, '{{' || v_key || '}}', v_val);
      v_body    := replace(v_body,    '{{' || v_key || '}}', v_val);
    END IF;
  END LOOP;

  -- Collect any placeholders that were never provided as variables.
  v_combined := COALESCE(v_subject, '') || ' ' || COALESCE(v_body, '');
  FOR v_var IN
    SELECT DISTINCT (regexp_matches(v_combined, '\{\{\s*([a-zA-Z0-9_]+)\s*\}\}', 'g'))[1]
  LOOP
    IF NOT (v_var = ANY (v_missing)) THEN
      v_missing := array_append(v_missing, v_var);
    END IF;
  END LOOP;

  -- Strip unresolved placeholders so end users never see raw variable names.
  v_subject := regexp_replace(v_subject, '\{\{\s*[a-zA-Z0-9_]+\s*\}\}', '', 'g');
  v_body    := regexp_replace(v_body,    '\{\{\s*[a-zA-Z0-9_]+\s*\}\}', '', 'g');

  -- Persist a warning when anything was missing. Never blocks rendering.
  IF array_length(v_missing, 1) > 0 THEN
    BEGIN
      INSERT INTO public.notification_template_render_warnings
        (template_id, template_event_key, missing_variables, context, metadata)
      VALUES
        (v_template_id, p_event_key, v_missing, 'render_notification_template',
         jsonb_build_object('provided_keys', COALESCE((SELECT array_agg(k) FROM jsonb_object_keys(COALESCE(p_vars,'{}'::jsonb)) AS t(k)), ARRAY[]::text[])));
    EXCEPTION WHEN OTHERS THEN
      -- Logging is best-effort.
      NULL;
    END;
  END IF;

  RETURN jsonb_build_object('subject', v_subject, 'body_html', v_body, 'missing_variables', to_jsonb(v_missing));
END;
$function$;
