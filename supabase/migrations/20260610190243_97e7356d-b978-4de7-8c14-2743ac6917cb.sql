ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS last_welcome_viewed_at TIMESTAMP WITH TIME ZONE;
GRANT ALL ON TABLE public.profiles TO service_role;
