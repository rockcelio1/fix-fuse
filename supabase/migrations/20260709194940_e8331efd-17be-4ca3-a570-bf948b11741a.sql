
-- Allowlist of tables safe to purge by retention policy
CREATE OR REPLACE FUNCTION public.apply_retention_policy(_policy_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _policy public.data_retention_policies%ROWTYPE;
  _allowed_tables text[] := ARRAY[
    'auth_logs','system_logs','notification_logs','ai_chat_logs',
    'email_send_logs','email_send_log','security_audit_remediation_logs',
    'sla_audit_logs','system_audit_logs','storage_audit_logs',
    'notification_delivery_queue','notification_send_jobs','audit_logs',
    'dns_check_logs','user_audit_logs','profile_save_logs','ticket_draft_logs',
    'email_provider_audit_logs','notification_template_audit_logs',
    'notification_template_render_warnings','ai_prompt_history',
    'ai_category_suggestion_logs','sso_test_logs','maintenance_audit_log'
  ];
  _deleted bigint := 0;
  _sql text;
BEGIN
  IF NOT public.has_role(auth.uid(), 'administrador'::app_role) THEN
    RAISE EXCEPTION 'Acesso restrito a administradores';
  END IF;

  SELECT * INTO _policy FROM public.data_retention_policies WHERE id = _policy_id;
  IF _policy.id IS NULL THEN
    RAISE EXCEPTION 'Política não encontrada';
  END IF;
  IF NOT _policy.is_active THEN
    RAISE EXCEPTION 'Política inativa';
  END IF;
  IF NOT (_policy.table_name = ANY(_allowed_tables)) THEN
    RAISE EXCEPTION 'Tabela % não está na allowlist de expurgo automático', _policy.table_name;
  END IF;

  _sql := format(
    'WITH d AS (DELETE FROM public.%I WHERE created_at < now() - (%L || '' days'')::interval RETURNING 1) SELECT count(*) FROM d',
    _policy.table_name, _policy.retention_days
  );
  EXECUTE _sql INTO _deleted;

  UPDATE public.data_retention_policies
     SET last_purge_at = now()
   WHERE id = _policy_id;

  INSERT INTO public.maintenance_audit_log (action, target, executed_by, metadata)
  VALUES (
    'lgpd_retention_purge',
    _policy.table_name || '/' || _policy.data_type,
    auth.uid(),
    jsonb_build_object(
      'policy_id', _policy_id,
      'retention_days', _policy.retention_days,
      'deleted', _deleted
    )
  );

  RETURN jsonb_build_object(
    'ok', true,
    'table', _policy.table_name,
    'deleted', _deleted,
    'retention_days', _policy.retention_days
  );
END;
$$;

REVOKE ALL ON FUNCTION public.apply_retention_policy(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.apply_retention_policy(uuid) TO authenticated, service_role;

-- Batch runner used by scheduled jobs
CREATE OR REPLACE FUNCTION public.run_all_auto_retention_policies()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _p public.data_retention_policies%ROWTYPE;
  _results jsonb := '[]'::jsonb;
  _r jsonb;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'administrador'::app_role) THEN
    RAISE EXCEPTION 'Acesso restrito';
  END IF;
  FOR _p IN
    SELECT * FROM public.data_retention_policies
     WHERE is_active = true AND auto_purge_enabled = true
  LOOP
    BEGIN
      _r := public.apply_retention_policy(_p.id);
      _results := _results || _r;
    EXCEPTION WHEN OTHERS THEN
      _results := _results || jsonb_build_object(
        'ok', false, 'policy_id', _p.id, 'error', SQLERRM
      );
    END;
  END LOOP;
  RETURN jsonb_build_object('ok', true, 'runs', _results);
END;
$$;

REVOKE ALL ON FUNCTION public.run_all_auto_retention_policies() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.run_all_auto_retention_policies() TO authenticated, service_role;
