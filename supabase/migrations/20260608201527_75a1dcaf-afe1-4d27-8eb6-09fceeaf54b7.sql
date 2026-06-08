
-- =========================================================================
-- MÓDULO: Manutenção Cirúrgica do Banco de Dados
-- Tudo é aditivo. Nada existente é alterado.
-- =========================================================================

-- 1) TABELAS -------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.database_maintenance_backups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  backup_type text NOT NULL DEFAULT 'pre_maintenance',
  file_name text,
  file_path text,
  file_size bigint,
  checksum_sha256 text,
  include_storage boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','running','completed','failed')),
  error_message text,
  related_export_package_id uuid,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);

GRANT SELECT, INSERT, UPDATE ON public.database_maintenance_backups TO authenticated;
GRANT ALL ON public.database_maintenance_backups TO service_role;

ALTER TABLE public.database_maintenance_backups ENABLE ROW LEVEL SECURITY;

CREATE POLICY "db_maint_backups admin read"
  ON public.database_maintenance_backups FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));
CREATE POLICY "db_maint_backups admin insert"
  ON public.database_maintenance_backups FOR INSERT TO authenticated
  WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY "db_maint_backups admin update"
  ON public.database_maintenance_backups FOR UPDATE TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));


CREATE TABLE IF NOT EXISTS public.database_maintenance_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  maintenance_type text NOT NULL
    CHECK (maintenance_type IN (
      'diagnostic','daily_metrics','analyze_only',
      'analyze_and_vacuum','index_recommend','integrity_check'
    )),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','running','completed','completed_with_warnings','failed','cancelled')),
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  backup_id uuid REFERENCES public.database_maintenance_backups(id) ON DELETE SET NULL,
  database_size_before bigint,
  database_size_after bigint,
  reusable_space_before bigint,
  reusable_space_after bigint,
  tables_analyzed jsonb NOT NULL DEFAULT '[]'::jsonb,
  tables_vacuumed jsonb NOT NULL DEFAULT '[]'::jsonb,
  indexes_created jsonb NOT NULL DEFAULT '[]'::jsonb,
  warnings jsonb NOT NULL DEFAULT '[]'::jsonb,
  error_message text,
  report_json jsonb
);

GRANT SELECT, INSERT, UPDATE ON public.database_maintenance_runs TO authenticated;
GRANT ALL ON public.database_maintenance_runs TO service_role;

ALTER TABLE public.database_maintenance_runs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "db_maint_runs admin read"
  ON public.database_maintenance_runs FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));
CREATE POLICY "db_maint_runs admin insert"
  ON public.database_maintenance_runs FOR INSERT TO authenticated
  WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY "db_maint_runs admin update"
  ON public.database_maintenance_runs FOR UPDATE TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));


CREATE TABLE IF NOT EXISTS public.database_index_recommendations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  table_name text NOT NULL,
  columns text[] NOT NULL,
  index_type text NOT NULL DEFAULT 'btree',
  reason text NOT NULL,
  related_query text,
  estimated_impact text,
  risk_level text NOT NULL DEFAULT 'low'
    CHECK (risk_level IN ('low','medium','high')),
  existing_similar_index text,
  status text NOT NULL DEFAULT 'pending_review'
    CHECK (status IN ('pending_review','approved','created','rejected','archived')),
  created_index_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_db_index_recommendations_unique
  ON public.database_index_recommendations (table_name, columns)
  WHERE status IN ('pending_review','approved','created');

GRANT SELECT, INSERT, UPDATE ON public.database_index_recommendations TO authenticated;
GRANT ALL ON public.database_index_recommendations TO service_role;

ALTER TABLE public.database_index_recommendations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "db_index_rec admin read"
  ON public.database_index_recommendations FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));
CREATE POLICY "db_index_rec admin insert"
  ON public.database_index_recommendations FOR INSERT TO authenticated
  WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY "db_index_rec admin update"
  ON public.database_index_recommendations FOR UPDATE TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));


-- 2) FUNÇÕES SEGURAS -----------------------------------------------------

-- Tabelas críticas que NUNCA podem perder linhas após manutenção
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


-- Diagnóstico somente leitura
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


-- ANALYZE em uma tabela (validada). ANALYZE pode rodar dentro de função.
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


-- Recomendação de índices a partir do uso real (heurística leve, somente sugere)
CREATE OR REPLACE FUNCTION public.db_maint_recommend_indexes()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inserted int := 0;
  r RECORD;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  -- Tabelas com muitas leituras sequenciais e poucos scans de índice
  FOR r IN
    SELECT
      s.relname AS table_name,
      s.seq_scan,
      s.idx_scan,
      s.n_live_tup
    FROM pg_stat_user_tables s
    WHERE s.schemaname='public'
      AND s.n_live_tup > 1000
      AND s.seq_scan > COALESCE(s.idx_scan,0) * 4
      AND s.seq_scan > 100
  LOOP
    INSERT INTO public.database_index_recommendations
      (table_name, columns, index_type, reason, estimated_impact, risk_level)
    VALUES (
      r.table_name,
      ARRAY['created_at']::text[],
      'btree',
      format('Tabela %s tem %s scans sequenciais x %s scans de índice (%s linhas vivas). Avaliar índice em created_at.',
        r.table_name, r.seq_scan, COALESCE(r.idx_scan,0), r.n_live_tup),
      'Potencial redução de scans completos em consultas filtradas por data.',
      'low'
    )
    ON CONFLICT DO NOTHING;
    v_inserted := v_inserted + 1;
  END LOOP;

  RETURN jsonb_build_object('candidates_evaluated', v_inserted);
END;
$$;

REVOKE ALL ON FUNCTION public.db_maint_recommend_indexes() FROM public;
GRANT EXECUTE ON FUNCTION public.db_maint_recommend_indexes() TO authenticated;
