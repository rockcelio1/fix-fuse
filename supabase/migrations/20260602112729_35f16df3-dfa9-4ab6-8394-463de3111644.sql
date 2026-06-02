INSERT INTO public.system_settings (key, value, description)
VALUES (
  'branding',
  jsonb_build_object(
    'logo_url', '/__l5e/assets-v1/86c7681c-de7e-4348-acd5-a541933f58cb/logo-chamados-facom.png',
    'app_name', 'CHAMADOS FACOM'
  ),
  'Identidade visual do sistema (logo, nome do app). Editável pelo administrador.'
)
ON CONFLICT (key) DO NOTHING;

GRANT SELECT ON public.system_settings TO anon;

DROP POLICY IF EXISTS "Anyone can read branding settings" ON public.system_settings;
CREATE POLICY "Anyone can read branding settings"
ON public.system_settings
FOR SELECT
TO anon, authenticated
USING (key = 'branding');