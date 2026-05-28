-- Create table for SMTP test logs if it doesn't exist
CREATE TABLE IF NOT EXISTS public.smtp_test_logs (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    smtp_setting_id UUID REFERENCES public.smtp_settings(id) ON DELETE CASCADE,
    test_email TEXT NOT NULL,
    status TEXT NOT NULL, -- 'success' or 'failure'
    message TEXT,
    tested_by UUID REFERENCES auth.users(id),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Grant permissions for smtp_test_logs
GRANT SELECT, INSERT ON public.smtp_test_logs TO authenticated;
GRANT ALL ON public.smtp_test_logs TO service_role;

-- Enable RLS on smtp_test_logs
ALTER TABLE public.smtp_test_logs ENABLE ROW LEVEL SECURITY;

-- Drop existing policies on smtp_settings to recreate them correctly
DROP POLICY IF EXISTS "Admins can manage SMTP settings" ON public.smtp_settings;
DROP POLICY IF EXISTS "Admins can view SMTP settings" ON public.smtp_settings;
DROP POLICY IF EXISTS "Admins can insert SMTP settings" ON public.smtp_settings;
DROP POLICY IF EXISTS "Admins can update SMTP settings" ON public.smtp_settings;
DROP POLICY IF EXISTS "Admins can delete SMTP settings" ON public.smtp_settings;

-- Create comprehensive policies for smtp_settings based on profiles.role
CREATE POLICY "Admins can view SMTP settings" 
ON public.smtp_settings FOR SELECT 
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE profiles.id = auth.uid() 
    AND (role = 'admin' OR role = 'administrador')
  )
);

CREATE POLICY "Admins can insert SMTP settings" 
ON public.smtp_settings FOR INSERT 
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE profiles.id = auth.uid() 
    AND (role = 'admin' OR role = 'administrador')
  )
);

CREATE POLICY "Admins can update SMTP settings" 
ON public.smtp_settings FOR UPDATE 
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE profiles.id = auth.uid() 
    AND (role = 'admin' OR role = 'administrador')
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE profiles.id = auth.uid() 
    AND (role = 'admin' OR role = 'administrador')
  )
);

CREATE POLICY "Admins can delete SMTP settings" 
ON public.smtp_settings FOR DELETE 
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE profiles.id = auth.uid() 
    AND (role = 'admin' OR role = 'administrador')
  )
);

-- Create policies for smtp_test_logs
CREATE POLICY "Admins can view SMTP test logs" 
ON public.smtp_test_logs FOR SELECT 
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE profiles.id = auth.uid() 
    AND (role = 'admin' OR role = 'administrador')
  )
);

CREATE POLICY "Admins can insert SMTP test logs" 
ON public.smtp_test_logs FOR INSERT 
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE profiles.id = auth.uid() 
    AND (role = 'admin' OR role = 'administrador')
  )
);

-- Trigger to ensure only one SMTP setting is active
CREATE OR REPLACE FUNCTION public.ensure_single_active_smtp()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.is_active THEN
        UPDATE public.smtp_settings
        SET is_active = false
        WHERE id != NEW.id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS tr_ensure_single_active_smtp ON public.smtp_settings;
CREATE TRIGGER tr_ensure_single_active_smtp
BEFORE INSERT OR UPDATE OF is_active ON public.smtp_settings
FOR EACH ROW
WHEN (NEW.is_active = true)
EXECUTE FUNCTION public.ensure_single_active_smtp();
