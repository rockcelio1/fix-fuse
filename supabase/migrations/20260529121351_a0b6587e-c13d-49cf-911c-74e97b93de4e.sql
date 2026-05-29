-- Melhorias na tabela de backup_jobs para suportar backups externos e metadados
ALTER TABLE public.backup_jobs ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}';
ALTER TABLE public.backup_jobs ADD COLUMN IF NOT EXISTS provider TEXT DEFAULT 'local';
ALTER TABLE public.backup_jobs ADD COLUMN IF NOT EXISTS file_path TEXT;
ALTER TABLE public.backup_jobs ADD COLUMN IF NOT EXISTS id_externo TEXT;

-- Índices para performance
CREATE INDEX IF NOT EXISTS idx_backup_jobs_status ON public.backup_jobs(status);
CREATE INDEX IF NOT EXISTS idx_email_send_logs_status ON public.email_send_logs(status);
CREATE INDEX IF NOT EXISTS idx_tickets_created_at ON public.tickets(created_at);

-- Função para obter estatísticas de saúde do sistema
CREATE OR REPLACE FUNCTION public.get_system_health_stats()
RETURNS JSONB AS $$
DECLARE
    result JSONB;
    db_size TEXT;
    table_count INT;
    user_count INT;
    ticket_count INT;
    attachment_count INT;
    last_migration TEXT;
BEGIN
    SELECT pg_size_pretty(pg_database_size(current_database())) INTO db_size;
    SELECT count(*) INTO table_count FROM information_schema.tables WHERE table_schema = 'public';
    SELECT count(*) INTO user_count FROM auth.users;
    SELECT count(*) INTO ticket_count FROM public.tickets;
    SELECT count(*) INTO attachment_count FROM public.ticket_attachments;
    
    -- Busca última migration executada (se houver tabela de controle do Supabase)
    BEGIN
        SELECT name INTO last_migration FROM supabase_migrations.schema_migrations ORDER BY version DESC LIMIT 1;
    EXCEPTION WHEN OTHERS THEN
        last_migration := 'N/A';
    END;

    result := jsonb_build_object(
        'db_size', db_size,
        'table_count', table_count,
        'user_count', user_count,
        'ticket_count', ticket_count,
        'attachment_count', attachment_count,
        'last_migration', last_migration,
        'timestamp', now()
    );
    
    RETURN result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.get_system_health_stats() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_system_health_stats() TO service_role;
