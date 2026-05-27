-- Update auth_provider_settings to mark Microsoft as inactive for Phase 1
UPDATE public.auth_provider_settings 
SET status = 'inactive', 
    active = false,
    updated_at = now()
WHERE provider = 'azure';

-- If it doesn't exist, create it as inactive
INSERT INTO public.auth_provider_settings (provider, provider_type, domain, status, active)
SELECT 'azure', 'oauth', 'facom.com.br', 'inactive', false
WHERE NOT EXISTS (SELECT 1 FROM public.auth_provider_settings WHERE provider = 'azure');
