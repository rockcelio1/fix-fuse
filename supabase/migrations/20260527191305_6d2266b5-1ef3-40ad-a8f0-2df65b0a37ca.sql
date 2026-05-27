ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS provider TEXT;

-- Update existing profiles that might have been created via SAML or Password
UPDATE public.profiles SET provider = 'password' WHERE provider IS NULL;
