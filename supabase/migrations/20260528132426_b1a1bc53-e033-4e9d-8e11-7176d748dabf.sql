-- Hardening security for the admin check function
ALTER FUNCTION public.is_admin_user() SET search_path = public;

-- Ensure only one SMTP setting is active at a time (as requested: "Apenas uma configuração SMTP fica ativa")
-- We can do this with a trigger or just a manual update.
-- Since we are here, let's just make sure.
UPDATE public.smtp_settings SET is_active = false WHERE id NOT IN (
    SELECT id FROM public.smtp_settings ORDER BY updated_at DESC LIMIT 1
);