-- Create auth_logs table
CREATE TABLE IF NOT EXISTS public.auth_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id),
    provider TEXT NOT NULL,
    email TEXT,
    status TEXT NOT NULL, -- sso_start, sso_redirect, sso_callback_success, sso_callback_error, sso_domain_blocked
    error_message TEXT,
    metadata JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.auth_logs ENABLE ROW LEVEL SECURITY;

-- Grants
GRANT SELECT, INSERT ON public.auth_logs TO anon;
GRANT SELECT, INSERT ON public.auth_logs TO authenticated;
GRANT ALL ON public.auth_logs TO service_role;

-- Policies
CREATE POLICY "Anyone can insert auth logs" ON public.auth_logs FOR INSERT WITH CHECK (true);
CREATE POLICY "Admins can view auth logs" ON public.auth_logs FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE profiles.id = auth.uid() 
    AND (role = 'admin' OR role = 'administrador')
  )
);

-- Update RLS for email_send_log to be sure
GRANT SELECT, INSERT, UPDATE ON public.email_send_log TO anon;
