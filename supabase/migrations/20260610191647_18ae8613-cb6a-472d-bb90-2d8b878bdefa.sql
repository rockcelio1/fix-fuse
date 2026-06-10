-- =========================================================================
-- Otimização e Restauração de Funções Adicionais
-- =========================================================================

-- 1) Índices de desempenho
CREATE INDEX IF NOT EXISTS idx_in_app_notifications_user_id ON public.in_app_notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_in_app_notifications_created_at ON public.in_app_notifications(created_at DESC);

-- 2) Função de verificação de permissões (GRANTs)
CREATE OR REPLACE FUNCTION public.db_maint_check_grants(p_tables text[])
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_table text;
  v_missing_grants jsonb := '[]'::jsonb;
  v_fix_sql text := '';
  v_role text := 'authenticated';
  v_has_select boolean;
  v_has_insert boolean;
  v_has_update boolean;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  FOREACH v_table IN ARRAY p_tables LOOP
    -- Check SELECT
    SELECT has_table_privilege(v_role, format('public.%I', v_table), 'SELECT') INTO v_has_select;
    -- Check INSERT
    SELECT has_table_privilege(v_role, format('public.%I', v_table), 'INSERT') INTO v_has_insert;
    -- Check UPDATE
    SELECT has_table_privilege(v_role, format('public.%I', v_table), 'UPDATE') INTO v_has_update;

    IF NOT (v_has_select AND v_has_insert AND v_has_update) THEN
      v_missing_grants := v_missing_grants || jsonb_build_object(
        'table', v_table,
        'missing', ARRAY(
          SELECT m FROM unnest(ARRAY['SELECT', 'INSERT', 'UPDATE']) m
          WHERE (m = 'SELECT' AND NOT v_has_select)
             OR (m = 'INSERT' AND NOT v_has_insert)
             OR (m = 'UPDATE' AND NOT v_has_update)
        )
      );
      v_fix_sql := v_fix_sql || format('GRANT SELECT, INSERT, UPDATE ON public.%I TO authenticated; ', v_table);
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'ok', (jsonb_array_length(v_missing_grants) = 0),
    'missing_grants', v_missing_grants,
    'fix_sql', v_fix_sql
  );
END;
$$;

REVOKE ALL ON FUNCTION public.db_maint_check_grants(text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.db_maint_check_grants(text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.db_maint_check_grants(text[]) TO service_role;

-- 3) Função de compatibilidade is_admin_user
CREATE OR REPLACE FUNCTION public.is_admin_user()
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'administrador')
$$;

GRANT EXECUTE ON FUNCTION public.is_admin_user() TO authenticated, service_role;
