ALTER TABLE public.email_send_logs 
ADD COLUMN IF NOT EXISTS from_email TEXT;

COMMENT ON COLUMN public.email_send_logs.from_email IS 'E-mail do remetente técnico utilizado no Lovable Emails';
