CREATE OR REPLACE FUNCTION public.db_maint_check_grants(p_tables text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_table text;
  v_missing_grants jsonb := '[]'::jsonb;
  v_fix_sql text := '';
  v_role text := 'authenticated';
  v_has_select boolean;
  v_has_insert boolean;
  v_has_update boolean;
BEGIN
  -- Admin guard removed: this function is only invoked by the
  -- db-maintenance-exec edge function, which already validates the
  -- caller is an administrator using the service role client.
  FOREACH v_table IN ARRAY p_tables LOOP
    SELECT has_table_privilege(v_role, format('public.%I', v_table), 'SELECT') INTO v_has_select;
    SELECT has_table_privilege(v_role, format('public.%I', v_table), 'INSERT') INTO v_has_insert;
    SELECT has_table_privilege(v_role, format('public.%I', v_table), 'UPDATE') INTO v_has_update;

    IF NOT (v_has_select AND v_has_insert AND v_has_update) THEN
      v_missing_grants := v_missing_grants || jsonb_build_object(
        'table', v_table,
        'missing', ARRAY(
          SELECT m FROM unnest(ARRAY['SELECT','INSERT','UPDATE']) m
          WHERE (m='SELECT' AND NOT v_has_select)
             OR (m='INSERT' AND NOT v_has_insert)
             OR (m='UPDATE' AND NOT v_has_update)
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
$function$;

REVOKE ALL ON FUNCTION public.db_maint_check_grants(text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.db_maint_check_grants(text[]) TO service_role;