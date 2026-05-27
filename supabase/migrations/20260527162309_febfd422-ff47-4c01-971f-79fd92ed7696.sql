-- Helper function to check for admin role
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'administrador'
  ) OR EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid() AND (job_title ILIKE '%admin%' OR job_title ILIKE '%administrador%')
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Drop old policies
DROP POLICY IF EXISTS "Admins can manage SSO settings" ON public.sso_settings;
DROP POLICY IF EXISTS "Admins can view test logs" ON public.sso_test_logs;
DROP POLICY IF EXISTS "Users can insert their own test logs" ON public.sso_test_logs;
DROP POLICY IF EXISTS "Admins can manage sso_settings" ON public.sso_settings;
DROP POLICY IF EXISTS "Admins can manage sso_test_logs" ON public.sso_test_logs;
DROP POLICY IF EXISTS "Users can insert test logs" ON public.sso_test_logs;
DROP POLICY IF EXISTS "Admins can manage sso_test_logs_select" ON public.sso_test_logs;
DROP POLICY IF EXISTS "Admins can manage sso_test_logs_update" ON public.sso_test_logs;
DROP POLICY IF EXISTS "Admins can manage sso_test_logs_delete" ON public.sso_test_logs;

-- Re-enable RLS
ALTER TABLE public.sso_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sso_test_logs ENABLE ROW LEVEL SECURITY;

-- Policies for sso_settings
CREATE POLICY "Admins can manage sso_settings"
ON public.sso_settings
FOR ALL
TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

-- Policies for sso_test_logs
CREATE POLICY "Admins can manage sso_test_logs_select"
ON public.sso_test_logs
FOR SELECT
TO authenticated
USING (public.is_admin());

CREATE POLICY "Admins can manage sso_test_logs_update"
ON public.sso_test_logs
FOR UPDATE
TO authenticated
USING (public.is_admin());

CREATE POLICY "Admins can manage sso_test_logs_delete"
ON public.sso_test_logs
FOR DELETE
TO authenticated
USING (public.is_admin());

CREATE POLICY "Users can insert test logs"
ON public.sso_test_logs
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

-- Ensure columns exist
DO $$ 
BEGIN 
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'sso_settings' AND column_name = 'configured_by') THEN
    ALTER TABLE public.sso_settings ADD COLUMN configured_by UUID REFERENCES auth.users(id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'sso_settings' AND column_name = 'configured_at') THEN
    ALTER TABLE public.sso_settings ADD COLUMN configured_at TIMESTAMP WITH TIME ZONE DEFAULT now();
  END IF;
END $$;
