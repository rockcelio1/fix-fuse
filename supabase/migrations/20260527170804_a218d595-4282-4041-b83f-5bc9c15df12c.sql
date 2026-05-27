-- Update existing configuration for facom.com.br or insert if not exists
INSERT INTO public.sso_settings (
    domain, 
    provider, 
    entity_id, 
    acs_url, 
    metadata_url, 
    app_id, 
    tenant_id, 
    status, 
    active, 
    updated_at
) 
VALUES (
    'facom.com.br', 
    'microsoft', 
    'https://rmdqzwqbdgatbjwdgzge.supabase.co/auth/v1/sso/saml/metadata', 
    'https://rmdqzwqbdgatbjwdgzge.supabase.co/auth/v1/sso/saml/acs', 
    'https://login.microsoftonline.com/4239dd58-b43f-4ce6-b683-427b5122c559/federationmetadata/2007-06/federationmetadata.xml?appid=1e9b3801-414a-4274-b4a6-9ee173503ac4', 
    '1e9b3801-414a-4274-b4a6-9ee173503ac4', 
    '4239dd58-b43f-4ce6-b683-427b5122c559', 
    'configured', 
    true, 
    now()
)
ON CONFLICT (domain) DO UPDATE SET
    entity_id = EXCLUDED.entity_id,
    acs_url = EXCLUDED.acs_url,
    metadata_url = EXCLUDED.metadata_url,
    app_id = EXCLUDED.app_id,
    tenant_id = EXCLUDED.tenant_id,
    status = EXCLUDED.status,
    active = EXCLUDED.active,
    updated_at = now();

-- Ensure proper grants
GRANT SELECT ON public.sso_settings TO anon, authenticated;

-- Update RLS policies
DROP POLICY IF EXISTS "Anyone can view active sso settings" ON public.sso_settings;
CREATE POLICY "Anyone can view active sso settings" 
ON public.sso_settings 
FOR SELECT 
USING (active = true);

-- Re-enable RLS just in case
ALTER TABLE public.sso_settings ENABLE ROW LEVEL SECURITY;
