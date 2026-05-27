INSERT INTO public.app_settings (key, value) VALUES 
('m365_import_domain', '"facom.com.br"'),
('m365_import_active_only', 'true'),
('m365_sync_frequency_daily', '1'),
('m365_auto_import_enabled', 'true'),
('m365_password_sync_enabled', 'true'),
('m365_allowed_access_domains', '"facom.com.br"')
ON CONFLICT (key) DO NOTHING;