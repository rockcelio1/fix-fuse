-- =========================================================================
-- Restauração de Funções de Segurança e Manutenção
-- =========================================================================

-- 1) Funções de verificação de papel
CREATE OR REPLACE FUNCTION public.is_admin(_user_id UUID)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = 'administrador')
$$;

CREATE OR REPLACE FUNCTION public.is_staff(_user_id UUID)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('tecnico','coordenador','administrador'))
$$;

CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

GRANT EXECUTE ON FUNCTION public.is_admin(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_staff(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.has_role(UUID, public.app_role) TO authenticated, service_role;


-- 2) Funções de diagnóstico do banco de dados
CREATE OR REPLACE FUNCTION public.db_maint_count_critical()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result jsonb := '{}'::jsonb;
  v_count bigint;
  v_table text;
  v_critical text[] := ARRAY[
    'profiles','tickets','ticket_comments','ticket_history',
    'notifications','system_issue_reports','user_audit_logs',
    'email_send_logs','user_roles','knowledge_articles'
  ];
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  FOREACH v_table IN ARRAY v_critical LOOP
    BEGIN
      EXECUTE format('SELECT count(*) FROM public.%I', v_table) INTO v_count;
      v_result := v_result || jsonb_build_object(v_table, v_count);
    EXCEPTION WHEN OTHERS THEN
      v_result := v_result || jsonb_build_object(v_table, null);
    END;
  END LOOP;
  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.db_maint_count_critical() FROM public;
GRANT EXECUTE ON FUNCTION public.db_maint_count_critical() TO authenticated;
GRANT EXECUTE ON FUNCTION public.db_maint_count_critical() TO service_role;


CREATE OR REPLACE FUNCTION public.db_maint_diagnose()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_db_size bigint;
  v_table_count int;
  v_index_count int;
  v_tables jsonb;
  v_indexes_unused jsonb;
  v_locks int;
  v_connections int;
  v_pgss_available boolean;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  SELECT pg_database_size(current_database()) INTO v_db_size;
  SELECT count(*) INTO v_table_count
    FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE';
  SELECT count(*) INTO v_index_count
    FROM pg_indexes WHERE schemaname='public';
  SELECT count(*) INTO v_locks FROM pg_locks WHERE NOT granted;
  SELECT count(*) INTO v_connections FROM pg_stat_activity
    WHERE datname = current_database();
  SELECT EXISTS (SELECT 1 FROM pg_extension WHERE extname='pg_stat_statements') INTO v_pgss_available;

  SELECT jsonb_agg(t ORDER BY (t->>'total_size')::bigint DESC) INTO v_tables
  FROM (
    SELECT jsonb_build_object(
      'table', c.relname,
      'total_size', pg_total_relation_size(c.oid),
      'table_size', pg_relation_size(c.oid),
      'indexes_size', pg_indexes_size(c.oid),
      'live_tuples', s.n_live_tup,
      'dead_tuples', s.n_dead_tup,
      'last_vacuum', s.last_vacuum,
      'last_autovacuum', s.last_autovacuum,
      'last_analyze', s.last_analyze,
      'last_autoanalyze', s.last_autoanalyze,
      'n_mod_since_analyze', s.n_mod_since_analyze
    ) AS t
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    LEFT JOIN pg_stat_user_tables s ON s.relid = c.oid
    WHERE n.nspname='public' AND c.relkind='r'
    ORDER BY pg_total_relation_size(c.oid) DESC
    LIMIT 100
  ) sub;

  SELECT jsonb_agg(jsonb_build_object(
    'index', indexrelname,
    'table', relname,
    'scans', idx_scan,
    'size', pg_relation_size(indexrelid)
  ) ORDER BY pg_relation_size(indexrelid) DESC) INTO v_indexes_unused
  FROM pg_stat_user_indexes
  WHERE schemaname='public' AND idx_scan < 50 AND pg_relation_size(indexrelid) > 1024*1024
  LIMIT 50;

  RETURN jsonb_build_object(
    'collected_at', now(),
    'database_size', v_db_size,
    'table_count', v_table_count,
    'index_count', v_index_count,
    'waiting_locks', v_locks,
    'connections', v_connections,
    'pg_stat_statements_available', v_pgss_available,
    'tables', COALESCE(v_tables, '[]'::jsonb),
    'indexes_low_usage', COALESCE(v_indexes_unused, '[]'::jsonb)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.db_maint_diagnose() FROM public;
GRANT EXECUTE ON FUNCTION public.db_maint_diagnose() TO authenticated;
GRANT EXECUTE ON FUNCTION public.db_maint_diagnose() TO service_role;


CREATE OR REPLACE FUNCTION public.db_maint_analyze_table(p_table text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_exists boolean;
  v_start timestamptz := clock_timestamp();
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF p_table !~ '^[a-z_][a-z0-9_]{0,62}$' THEN
    RAISE EXCEPTION 'invalid_table_name';
  END IF;
  SELECT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema='public' AND table_type='BASE TABLE' AND table_name = p_table
  ) INTO v_exists;
  IF NOT v_exists THEN
    RAISE EXCEPTION 'table_not_found';
  END IF;
  EXECUTE format('ANALYZE public.%I', p_table);
  RETURN jsonb_build_object(
    'table', p_table,
    'duration_ms', extract(epoch FROM clock_timestamp() - v_start)*1000,
    'analyzed_at', now()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.db_maint_analyze_table(text) FROM public;
GRANT EXECUTE ON FUNCTION public.db_maint_analyze_table(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.db_maint_analyze_table(text) TO service_role;
