-- Create auth_provider_settings table
CREATE TABLE IF NOT EXISTS public.auth_provider_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider TEXT NOT NULL,
    provider_type TEXT NOT NULL DEFAULT 'oauth',
    domain TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    active BOOLEAN NOT NULL DEFAULT true,
    configured_by UUID REFERENCES auth.users(id),
    configured_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    last_test_at TIMESTAMP WITH TIME ZONE,
    last_test_status TEXT,
    last_error_message TEXT,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Grant access
GRANT SELECT, INSERT, UPDATE, DELETE ON public.auth_provider_settings TO authenticated;
GRANT SELECT ON public.auth_provider_settings TO anon;
GRANT ALL ON public.auth_provider_settings TO service_role;

-- Enable RLS
ALTER TABLE public.auth_provider_settings ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Public read for auth_provider_settings" ON public.auth_provider_settings
    FOR SELECT USING (true);

CREATE POLICY "Admin full access for auth_provider_settings" ON public.auth_provider_settings
    FOR ALL TO authenticated USING (
        EXISTS (
            SELECT 1 FROM public.user_roles
            WHERE user_roles.user_id = auth.uid()
            AND user_roles.role = 'administrador'
        )
    );

-- Deactivate SAML in sso_settings
UPDATE public.sso_settings 
SET active = false, 
    status = 'SAML desativado',
    metadata_url = 'Desativado devido a restrição de domínio verificado no Microsoft Entra ID'
WHERE domain = 'facom.com.br';

-- Insert initial Microsoft OAuth settings
INSERT INTO public.auth_provider_settings (provider, provider_type, domain, status, active)
VALUES ('azure', 'oauth', 'facom.com.br', 'active', true)
ON CONFLICT DO NOTHING;

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_auth_provider_settings_updated_at ON public.auth_provider_settings;
CREATE TRIGGER update_auth_provider_settings_updated_at
    BEFORE UPDATE ON public.auth_provider_settings
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();
