-- Create auth_logs table if it doesn't exist or ensure it has correct structure
CREATE TABLE IF NOT EXISTS public.auth_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id),
    provider TEXT,
    email TEXT,
    status TEXT,
    event TEXT,
    error_message TEXT,
    redirect_url TEXT,
    domain_used TEXT,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Create dns_check_logs table
CREATE TABLE IF NOT EXISTS public.dns_check_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    domain_checked TEXT NOT NULL,
    record_type TEXT NOT NULL,
    expected_value TEXT,
    found_values TEXT[],
    status TEXT NOT NULL, -- 'found', 'not_found', 'mismatch', 'error', 'pending_propagation'
    error_message TEXT,
    checked_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    checked_by UUID REFERENCES auth.users(id)
);

-- Ensure email_send_logs has the correct structure and recipient_email is not null
ALTER TABLE public.email_send_logs 
ALTER COLUMN recipient_email SET NOT NULL;

-- Enable RLS
ALTER TABLE public.auth_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dns_check_logs ENABLE ROW LEVEL SECURITY;

-- Policies for auth_logs (Admin can view all, users can view their own)
CREATE POLICY "Admins can view all auth logs" 
ON public.auth_logs FOR SELECT 
TO authenticated 
USING (
  EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE profiles.id = auth.uid() 
    AND (profiles.role IN ('admin', 'administrador') OR profiles.email = 'cpd@facom.com.br')
  )
);

CREATE POLICY "Users can view their own auth logs" 
ON public.auth_logs FOR SELECT 
TO authenticated 
USING (user_id = auth.uid());

CREATE POLICY "Allow system to insert auth logs" 
ON public.auth_logs FOR INSERT 
TO anon, authenticated 
WITH CHECK (true);

-- Policies for dns_check_logs (Admins only)
CREATE POLICY "Admins can view dns logs" 
ON public.dns_check_logs FOR SELECT 
TO authenticated 
USING (
  EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE profiles.id = auth.uid() 
    AND (profiles.role IN ('admin', 'administrador') OR profiles.email = 'cpd@facom.com.br')
  )
);

CREATE POLICY "Admins can insert dns logs" 
ON public.dns_check_logs FOR INSERT 
TO authenticated 
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE profiles.id = auth.uid() 
    AND (profiles.role IN ('admin', 'administrador') OR profiles.email = 'cpd@facom.com.br')
  )
);

-- Grant access
GRANT SELECT, INSERT ON public.auth_logs TO anon, authenticated, service_role;
GRANT SELECT, INSERT ON public.dns_check_logs TO authenticated, service_role;
GRANT ALL ON public.email_send_logs TO authenticated, service_role;
