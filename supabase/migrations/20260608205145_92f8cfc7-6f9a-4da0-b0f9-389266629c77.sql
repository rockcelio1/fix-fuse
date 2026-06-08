-- 1) Audit log table
CREATE TABLE IF NOT EXISTS public.maintenance_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  operation text NOT NULL,
  correlation_id text NOT NULL,
  initiated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  params jsonb NOT NULL DEFAULT '{}'::jsonb,
  result jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL CHECK (status IN ('started','succeeded','failed','forbidden')),
  error_message text,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  duration_ms integer
);

GRANT SELECT ON public.maintenance_audit_log TO authenticated;
GRANT ALL ON public.maintenance_audit_log TO service_role;

ALTER TABLE public.maintenance_audit_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "admins read maintenance audit" ON public.maintenance_audit_log;
CREATE POLICY "admins read maintenance audit"
  ON public.maintenance_audit_log
  FOR SELECT
  TO authenticated
  USING (public.is_admin(auth.uid()));

CREATE INDEX IF NOT EXISTS idx_maintenance_audit_correlation
  ON public.maintenance_audit_log (correlation_id);
CREATE INDEX IF NOT EXISTS idx_maintenance_audit_started_at
  ON public.maintenance_audit_log (started_at DESC);
CREATE INDEX IF NOT EXISTS idx_maintenance_audit_operation_status
  ON public.maintenance_audit_log (operation, status);

-- 2) Permission check function
CREATE OR REPLACE FUNCTION public.db_maint_check_grants(p_tables text[])
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_table text;
  v_required text[] := ARRAY['SELECT','INSERT','UPDATE','DELETE'];
  v_priv text;
  v_missing jsonb := '[]'::jsonb;
  v_table_missing text[];
  v_has boolean;
  v_fix text := '';
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  IF p_tables IS NULL OR array_length(p_tables, 1) IS NULL THEN
    RETURN jsonb_build_object('ok', true, 'missing_grants', '[]'::jsonb, 'fix_sql', '');
  END IF;

  FOREACH v_table IN ARRAY p_tables LOOP
    IF v_table !~ '^[a-z_][a-z0-9_]{0,62}$' THEN
      CONTINUE;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema='public' AND table_type='BASE TABLE' AND table_name = v_table
    ) THEN
      CONTINUE;
    END IF;

    v_table_missing := ARRAY[]::text[];
    FOREACH v_priv IN ARRAY v_required LOOP
      v_has := has_table_privilege('authenticated', format('public.%I', v_table), v_priv);
      IF NOT v_has THEN
        v_table_missing := array_append(v_table_missing, v_priv);
      END IF;
    END LOOP;

    IF array_length(v_table_missing, 1) IS NOT NULL THEN
      v_missing := v_missing || jsonb_build_object(
        'table', v_table,
        'missing', to_jsonb(v_table_missing)
      );
      v_fix := v_fix || format(
        'GRANT %s ON public.%I TO authenticated;%s',
        array_to_string(v_table_missing, ', '),
        v_table,
        E'\n'
      );
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'ok', jsonb_array_length(v_missing) = 0,
    'missing_grants', v_missing,
    'fix_sql', v_fix
  );
END;
$$;

REVOKE ALL ON FUNCTION public.db_maint_check_grants(text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.db_maint_check_grants(text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.db_maint_check_grants(text[]) TO service_role;