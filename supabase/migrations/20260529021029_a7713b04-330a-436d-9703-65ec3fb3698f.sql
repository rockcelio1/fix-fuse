-- Remover a tabela plural se eu acabei de criar ela vazia no passo anterior
DROP TABLE IF EXISTS public.email_send_logs;

-- Renomear a tabela singular para plural
ALTER TABLE IF EXISTS public.email_send_log RENAME TO email_send_logs;

-- Garantir que todos os campos solicitados existem
ALTER TABLE public.email_send_logs ADD COLUMN IF NOT EXISTS context TEXT;
ALTER TABLE public.email_send_logs ADD COLUMN IF NOT EXISTS provider TEXT DEFAULT 'lovable_emails';
ALTER TABLE public.email_send_logs ADD COLUMN IF NOT EXISTS related_user_id UUID REFERENCES auth.users(id);
ALTER TABLE public.email_send_logs ADD COLUMN IF NOT EXISTS related_ticket_id UUID;
ALTER TABLE public.email_send_logs ADD COLUMN IF NOT EXISTS email_to TEXT;
ALTER TABLE public.email_send_logs ADD COLUMN IF NOT EXISTS sent_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE public.email_send_logs ADD COLUMN IF NOT EXISTS subject TEXT;

-- Sincronizar dados se necessário
UPDATE public.email_send_logs SET email_to = recipient_email WHERE email_to IS NULL;

-- Limpar e recriar políticas
DROP POLICY IF EXISTS "Service role can do everything on email_send_log" ON public.email_send_logs;
DROP POLICY IF EXISTS "Users can view their own email log" ON public.email_send_logs;
DROP POLICY IF EXISTS "Service role can do everything on email_send_logs" ON public.email_send_logs;
DROP POLICY IF EXISTS "Users can view their own email logs" ON public.email_send_logs;

CREATE POLICY "Service role can do everything on email_send_logs" 
ON public.email_send_logs 
FOR ALL 
TO service_role 
USING (true) 
WITH CHECK (true);

CREATE POLICY "Users can view their own email logs" 
ON public.email_send_logs 
FOR SELECT 
TO authenticated 
USING (auth.uid() = related_user_id);
