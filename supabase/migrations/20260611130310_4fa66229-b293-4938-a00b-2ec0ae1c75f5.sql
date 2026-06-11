CREATE OR REPLACE FUNCTION public.db_maint_diagnose()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
    result jsonb;
    db_size bigint;
    tbl_count int;
    idx_count int;
    locks int;
    conn_count int;
    pg_stat_avail boolean;
BEGIN
    SELECT pg_database_size(current_database()) INTO db_size;
    SELECT count(*) INTO tbl_count FROM information_schema.tables WHERE table_schema = 'public';
    SELECT count(*) INTO idx_count FROM pg_indexes WHERE schemaname = 'public';
    SELECT count(*) INTO locks FROM pg_locks WHERE NOT granted;
    SELECT count(*) INTO conn_count FROM pg_stat_activity;
    
    SELECT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_stat_statements') INTO pg_stat_avail;

    result = jsonb_build_object(
        'collected_at', now(),
        'database_size', db_size,
        'table_count', tbl_count,
        'index_count', idx_count,
        'waiting_locks', locks,
        'connections', conn_count,
        'pg_stat_statements_available', pg_stat_avail,
        'tables', (
            SELECT jsonb_agg(t) FROM (
                SELECT 
                    relname as table,
                    pg_total_relation_size(relid) as total_size,
                    pg_relation_size(relid) as table_size,
                    pg_total_relation_size(relid) - pg_relation_size(relid) as indexes_size,
                    n_live_tup as live_tuples,
                    n_dead_tup as dead_tuples,
                    last_vacuum,
                    last_autovacuum,
                    last_analyze,
                    last_autoanalyze,
                    n_mod_since_analyze
                FROM pg_stat_user_tables
                WHERE schemaname = 'public'
                ORDER BY pg_total_relation_size(relid) DESC
            ) t
        ),
        'indexes_low_usage', (
            SELECT jsonb_agg(i) FROM (
                SELECT 
                    indexrelname as index,
                    relname as table,
                    idx_scan as scans,
                    pg_relation_size(indexrelid) as size
                FROM pg_stat_user_indexes
                WHERE schemaname = 'public' AND idx_scan < 50
                ORDER BY pg_relation_size(indexrelid) DESC
                LIMIT 10
            ) i
        )
    );

    RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.db_maint_count_critical()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    result jsonb;
BEGIN
    -- Conta registros em tabelas críticas para garantir que nada foi perdido durante manutenção
    result = jsonb_build_object(
        'tickets', (SELECT count(*) FROM tickets),
        'profiles', (SELECT count(*) FROM profiles),
        'knowledge_articles', (SELECT count(*) FROM knowledge_articles)
    );
    RETURN result;
END;
$$;

-- Funções auxiliares caso não existam
CREATE OR REPLACE FUNCTION public.db_maint_analyze_table(p_table text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    EXECUTE format('ANALYZE public.%I', p_table);
    RETURN jsonb_build_object('success', true, 'table', p_table);
END;
$$;

GRANT EXECUTE ON FUNCTION public.db_maint_diagnose() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.db_maint_count_critical() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.db_maint_analyze_table(text) TO authenticated, service_role;

-- Garantir que a coluna last_welcome_viewed_at existe
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS last_welcome_viewed_at TIMESTAMP WITH TIME ZONE;
GRANT ALL ON TABLE public.profiles TO service_role;
GRANT ALL ON TABLE public.profiles TO authenticated;
