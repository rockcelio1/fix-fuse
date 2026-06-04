DO $$ 
DECLARE 
    func_record RECORD;
BEGIN 
    FOR func_record IN 
        SELECT proname, oidvectortypes(proargtypes) as arg_types
        FROM pg_proc 
        JOIN pg_namespace ON pg_proc.pronamespace = pg_namespace.oid 
        WHERE nspname = 'public'
    LOOP 
        EXECUTE 'ALTER FUNCTION public.' || quote_ident(func_record.proname) || '(' || func_record.arg_types || ') SET search_path = public';
    END LOOP;
END $$;
