-- Criar a tabela email_send_logs se não existir
CREATE TABLE IF NOT EXISTS public.email_send_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email_to TEXT NOT NULL,
    subject TEXT,
    template_name TEXT,
    provider TEXT DEFAULT 'lovable_emails',
    status TEXT DEFAULT 'pending',
    context TEXT,
    error_message TEXT,
    related_user_id UUID REFERENCES auth.users(id),
    related_ticket_id UUID,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    sent_at TIMESTAMP WITH TIME ZONE
);

-- Habilitar RLS
ALTER TABLE public.email_send_logs ENABLE ROW LEVEL SECURITY;

-- Conceder permissões
GRANT SELECT, INSERT, UPDATE ON public.email_send_logs TO authenticated;
GRANT ALL ON public.email_send_logs TO service_role;

-- Criar política para o service_role
CREATE POLICY "Service role can do everything on email_send_logs" 
ON public.email_send_logs 
FOR ALL 
TO service_role 
USING (true) 
WITH CHECK (true);

-- Criar política para usuários autenticados verem seus próprios logs (opcional, mas bom ter)
CREATE POLICY "Users can view their own email logs" 
ON public.email_send_logs 
FOR SELECT 
TO authenticated 
USING (auth.uid() = related_user_id);
