-- Remove duplicatas mantendo o registro mais recente, depois adiciona unique constraint
DELETE FROM public.profiles a USING public.profiles b
WHERE a.email = b.email AND a.email IS NOT NULL AND a.ctid < b.ctid;

ALTER TABLE public.profiles ADD CONSTRAINT profiles_email_key UNIQUE (email);