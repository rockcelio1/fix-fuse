ALTER TABLE public.auth_logs ADD COLUMN IF NOT EXISTS event TEXT;
ALTER TABLE public.auth_logs ADD COLUMN IF NOT EXISTS redirect_url TEXT;

-- Ensure RLS is enabled and policies allow service_role to manage it
ALTER TABLE public.auth_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow authenticated to insert logs" ON public.auth_logs FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Allow service_role full access" ON public.auth_logs FOR ALL TO service_role USING (true);
CREATE POLICY "Allow anon to insert logs" ON public.auth_logs FOR INSERT TO anon WITH CHECK (true);
