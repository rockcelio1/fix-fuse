-- Create table for SSO settings
CREATE TABLE public.sso_settings (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    provider TEXT NOT NULL DEFAULT 'microsoft',
    domain TEXT NOT NULL UNIQUE,
    entity_id TEXT NOT NULL,
    acs_url TEXT NOT NULL,
    metadata_url TEXT,
    tenant_id TEXT,
    app_id TEXT,
    status TEXT NOT NULL DEFAULT 'pending', -- pending, configured, error
    configured_by UUID REFERENCES auth.users(id),
    configured_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    last_test_at TIMESTAMP WITH TIME ZONE,
    active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Create table for SSO test logs
CREATE TABLE public.sso_test_logs (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id),
    email TEXT,
    status TEXT NOT NULL,
    message TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Grants
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sso_settings TO authenticated;
GRANT ALL ON public.sso_settings TO service_role;

GRANT SELECT, INSERT ON public.sso_test_logs TO authenticated;
GRANT ALL ON public.sso_test_logs TO service_role;

-- Enable RLS
ALTER TABLE public.sso_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sso_test_logs ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Admins can manage SSO settings" 
ON public.sso_settings 
FOR ALL 
TO authenticated 
USING (EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE profiles.id = auth.uid() 
    AND profiles.job_title = 'admin'
));

CREATE POLICY "Admins can view test logs" 
ON public.sso_test_logs 
FOR SELECT 
TO authenticated 
USING (EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE profiles.id = auth.uid() 
    AND profiles.job_title = 'admin'
));

CREATE POLICY "Users can insert their own test logs" 
ON public.sso_test_logs 
FOR INSERT 
TO authenticated 
WITH CHECK (auth.uid() = user_id);

-- Trigger for updated_at
CREATE TRIGGER update_sso_settings_updated_at
BEFORE UPDATE ON public.sso_settings
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();
