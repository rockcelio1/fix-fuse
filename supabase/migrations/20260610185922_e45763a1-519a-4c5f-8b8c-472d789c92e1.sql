ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS user_notification_prefs JSONB DEFAULT '{"animation_speed": 1.0, "animation_style": "smooth"}'::jsonb;
GRANT ALL ON TABLE public.profiles TO service_role;
