-- Ensure the table has all required columns
ALTER TABLE public.sso_settings 
ADD COLUMN IF NOT EXISTS app_id TEXT,
ADD COLUMN IF NOT EXISTS tenant_id TEXT;

-- Use GRANT to set permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sso_settings TO authenticated;
GRANT ALL ON public.sso_settings TO service_role;

-- Fix RLS Policies for sso_settings
DROP POLICY IF EXISTS "Admins can manage sso_settings" ON public.sso_settings;
DROP POLICY IF EXISTS "Anyone can view active sso settings" ON public.sso_settings;

-- Policy to allow everyone to view active settings (needed for login page to check if SSO is active)
CREATE POLICY "Public can view active SSO settings" 
ON public.sso_settings 
FOR SELECT 
USING (active = true);

-- Policy to allow admins to manage settings
CREATE POLICY "Admins can manage SSO settings" 
ON public.sso_settings 
FOR ALL 
TO authenticated 
USING (public.is_admin() OR auth.uid() = configured_by)
WITH CHECK (public.is_admin());

-- Pre-configure the official SAML data for facom.com.br
INSERT INTO public.sso_settings (
  domain, 
  provider, 
  entity_id, 
  acs_url, 
  metadata_url, 
  tenant_id, 
  app_id, 
  status, 
  active,
  configured_at
) 
VALUES (
  'facom.com.br', 
  'microsoft_saml', 
  'https://rmdqzwqbdgatbjwdgzge.supabase.co/auth/v1/sso/saml/metadata', 
  'https://rmdqzwqbdgatbjwdgzge.supabase.co/auth/v1/sso/saml/acs', 
  'https://login.microsoftonline.com/4239dd58-b43f-4ce6-b683-427b5122c559/federationmetadata/2007-06/federationmetadata.xml?appid=1e9b3801-414a-4274-b4a6-9ee173503ac4', 
  '4239dd58-b43f-4ce6-b683-427b5122c559', 
  '1e9b3801-414a-4274-b4a6-9ee173503ac4', 
  'active', 
  true,
  now()
)
ON CONFLICT (domain) DO UPDATE SET
  provider = EXCLUDED.provider,
  entity_id = EXCLUDED.entity_id,
  acs_url = EXCLUDED.acs_url,
  metadata_url = EXCLUDED.metadata_url,
  tenant_id = EXCLUDED.tenant_id,
  app_id = EXCLUDED.app_id,
  status = EXCLUDED.status,
  active = EXCLUDED.active,
  configured_at = EXCLUDED.configured_at;

-- Ensure profiles are created automatically on login/signup
CREATE OR REPLACE FUNCTION public.handle_new_user_profile()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, name, role, active)
  VALUES (
    NEW.id, 
    NEW.email, 
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', NEW.email),
    'solicitante',
    true
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    name = COALESCE(EXCLUDED.name, profiles.name),
    updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Create trigger if it doesn't exist
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'on_auth_user_created_profile') THEN
    CREATE TRIGGER on_auth_user_created_profile
      AFTER INSERT ON auth.users
      FOR EACH ROW EXECUTE FUNCTION public.handle_new_user_profile();
  END IF;
END $$;
