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
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;