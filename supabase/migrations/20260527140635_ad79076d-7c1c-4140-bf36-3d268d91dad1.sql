-- Ensure app_settings has the necessary keys for Microsoft 365 integration
INSERT INTO public.app_settings (key, value)
VALUES 
  ('m365_import_domain', '"facom.com.br"'),
  ('m365_import_active_only', 'true'),
  ('m365_sync_frequency_daily', '1'),
  ('m365_auto_import_enabled', 'true'),
  ('m365_password_sync_enabled', 'true'),
  ('m365_allowed_access_domains', '"facom.com.br"')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;

-- Note: We assume the administrator will configure the OAuth provider (Azure/Entra ID) 
-- in the Supabase dashboard to match the transparent login requirement.
-- We also ensure the profiles table has the necessary columns for transparent login mapping.

DO $$ 
BEGIN 
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'profiles' AND column_name = 'microsoft_user_id') THEN
    ALTER TABLE public.profiles ADD COLUMN microsoft_user_id TEXT;
  END IF;
END $$;
