-- Set search_path for functions missing it (with correct signatures)
ALTER FUNCTION public.delete_email(text, bigint) SET search_path = public;
ALTER FUNCTION public.read_email_batch(text, integer, integer) SET search_path = public;
ALTER FUNCTION public.enqueue_email(text, jsonb) SET search_path = public;
ALTER FUNCTION public.enqueue_email(jsonb, text) SET search_path = public;
ALTER FUNCTION public.move_to_dlq(text, text, bigint, jsonb) SET search_path = public;

-- Revoke public execution on SECURITY DEFINER functions and grant to authenticated
DO $$ 
DECLARE 
    func_record RECORD;
BEGIN 
    FOR func_record IN 
        SELECT proname, oidvectortypes(proargtypes) as arg_types
        FROM pg_proc 
        JOIN pg_namespace ON pg_proc.pronamespace = pg_namespace.oid 
        WHERE nspname = 'public' AND prosecdef = true
    LOOP 
        EXECUTE 'REVOKE EXECUTE ON FUNCTION public.' || quote_ident(func_record.proname) || '(' || func_record.arg_types || ') FROM public';
        EXECUTE 'GRANT EXECUTE ON FUNCTION public.' || quote_ident(func_record.proname) || '(' || func_record.arg_types || ') TO authenticated';
        EXECUTE 'GRANT EXECUTE ON FUNCTION public.' || quote_ident(func_record.proname) || '(' || func_record.arg_types || ') TO service_role';
    END LOOP;
END $$;

-- Tighten RLS policies
-- ai_conversations
ALTER TABLE public.ai_conversations DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_conversations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins can view all conversations" ON public.ai_conversations;
DROP POLICY IF EXISTS "Users can manage their own conversations" ON public.ai_conversations;
CREATE POLICY "Admins can view all conversations" ON public.ai_conversations FOR SELECT TO authenticated USING (is_admin(auth.uid()));
CREATE POLICY "Users can manage their own conversations" ON public.ai_conversations FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- system_settings
ALTER TABLE public.system_settings DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public read-only access" ON public.system_settings;
CREATE POLICY "Allow authenticated read-only access" ON public.system_settings FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins can manage system settings" ON public.system_settings FOR ALL TO authenticated USING (is_admin(auth.uid()));

-- feature_releases
ALTER TABLE public.feature_releases DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.feature_releases ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "fr admin manage" ON public.feature_releases;
CREATE POLICY "fr admin manage" ON public.feature_releases FOR ALL TO authenticated USING (is_admin(auth.uid()));
CREATE POLICY "fr authenticated read" ON public.feature_releases FOR SELECT TO authenticated USING (true);
