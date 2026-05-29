-- Remover views existentes com cascata para limpar dependências
DROP VIEW IF EXISTS public.email_queue_all CASCADE;
DROP VIEW IF EXISTS public.email_queue CASCADE;

-- Criar a tabela real de fila
CREATE TABLE public.email_queue (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    recipient_email TEXT NOT NULL,
    recipient_name TEXT,
    from_email TEXT NOT NULL DEFAULT 'noreply@notify.chamado.facom.com.br',
    subject TEXT NOT NULL,
    template_name TEXT NOT NULL,
    payload JSONB DEFAULT '{}'::jsonb,
    provider TEXT NOT NULL DEFAULT 'lovable_emails',
    status TEXT NOT NULL DEFAULT 'pending', -- pending, queued, sending, sent, failed, rate_limited
    attempts INTEGER DEFAULT 0,
    max_attempts INTEGER DEFAULT 5,
    next_retry_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    last_error TEXT,
    related_user_id UUID,
    related_ticket_id UUID,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    sent_at TIMESTAMP WITH TIME ZONE,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    CONSTRAINT email_queue_recipient_check CHECK (recipient_email IS NOT NULL AND recipient_email <> '')
);

-- Re-criar a view email_queue_all para compatibilidade (se necessário por outros componentes)
CREATE OR REPLACE VIEW public.email_queue_all AS
SELECT * FROM public.email_queue;

-- Índices para performance
CREATE INDEX IF NOT EXISTS idx_email_queue_status_retry ON public.email_queue (status, next_retry_at) WHERE status IN ('pending', 'queued', 'rate_limited');

-- Permissões
GRANT SELECT, INSERT, UPDATE, DELETE ON public.email_queue TO authenticated;
GRANT ALL ON public.email_queue TO service_role;
GRANT SELECT ON public.email_queue_all TO authenticated;

-- RLS
ALTER TABLE public.email_queue ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view all email queue items"
ON public.email_queue FOR SELECT
USING (EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
));

CREATE POLICY "Admins can manage email queue"
ON public.email_queue FOR ALL
USING (EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
));

-- Trigger para updated_at
CREATE TRIGGER update_email_queue_updated_at
BEFORE UPDATE ON public.email_queue
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();
