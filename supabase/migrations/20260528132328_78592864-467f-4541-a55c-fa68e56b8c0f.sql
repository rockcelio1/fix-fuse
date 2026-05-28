-- Create or replace the admin check function
CREATE OR REPLACE FUNCTION public.is_admin_user()
RETURNS boolean AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
    AND (role IN ('admin', 'administrador', 'administrator'))
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Ensure authenticated role can access the tables
GRANT SELECT, INSERT, UPDATE, DELETE ON public.smtp_settings TO authenticated;
GRANT ALL ON public.smtp_settings TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.smtp_test_logs TO authenticated;
GRANT ALL ON public.smtp_test_logs TO service_role;

-- Enable RLS
ALTER TABLE public.smtp_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.smtp_test_logs ENABLE ROW LEVEL SECURITY;

-- Remove old policies
DO $$
BEGIN
    -- smtp_settings policies
    DROP POLICY IF EXISTS "Admins can view SMTP settings" ON public.smtp_settings;
    DROP POLICY IF EXISTS "Admins can insert SMTP settings" ON public.smtp_settings;
    DROP POLICY IF EXISTS "Admins can update SMTP settings" ON public.smtp_settings;
    DROP POLICY IF EXISTS "Admins can delete SMTP settings" ON public.smtp_settings;
    DROP POLICY IF EXISTS "smtp_settings_admin_select" ON public.smtp_settings;
    DROP POLICY IF EXISTS "smtp_settings_admin_insert" ON public.smtp_settings;
    DROP POLICY IF EXISTS "smtp_settings_admin_update" ON public.smtp_settings;
    DROP POLICY IF EXISTS "smtp_settings_admin_delete" ON public.smtp_settings;
    
    -- smtp_test_logs policies
    DROP POLICY IF EXISTS "Admins can view SMTP test logs" ON public.smtp_test_logs;
    DROP POLICY IF EXISTS "Admins can insert SMTP test logs" ON public.smtp_test_logs;
    DROP POLICY IF EXISTS "smtp_test_logs_admin_select" ON public.smtp_test_logs;
    DROP POLICY IF EXISTS "smtp_test_logs_admin_insert" ON public.smtp_test_logs;
    DROP POLICY IF EXISTS "smtp_test_logs_admin_update" ON public.smtp_test_logs;
    DROP POLICY IF EXISTS "smtp_test_logs_admin_delete" ON public.smtp_test_logs;
END $$;

-- Create new centralized policies using is_admin_user()
CREATE POLICY "smtp_settings_admin_select" ON public.smtp_settings FOR SELECT USING (public.is_admin_user());
CREATE POLICY "smtp_settings_admin_insert" ON public.smtp_settings FOR INSERT WITH CHECK (public.is_admin_user());
CREATE POLICY "smtp_settings_admin_update" ON public.smtp_settings FOR UPDATE USING (public.is_admin_user());
CREATE POLICY "smtp_settings_admin_delete" ON public.smtp_settings FOR DELETE USING (public.is_admin_user());

CREATE POLICY "smtp_test_logs_admin_select" ON public.smtp_test_logs FOR SELECT USING (public.is_admin_user());
CREATE POLICY "smtp_test_logs_admin_insert" ON public.smtp_test_logs FOR INSERT WITH CHECK (public.is_admin_user());
CREATE POLICY "smtp_test_logs_admin_update" ON public.smtp_test_logs FOR UPDATE USING (public.is_admin_user());
CREATE POLICY "smtp_test_logs_admin_delete" ON public.smtp_test_logs FOR DELETE USING (public.is_admin_user());