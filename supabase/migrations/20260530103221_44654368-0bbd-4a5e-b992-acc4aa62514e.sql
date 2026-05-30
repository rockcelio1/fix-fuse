-- Padronização de Enums e Tipos (Garantir que os valores sejam consistentes)
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ticket_status_type') THEN
        CREATE TYPE public.ticket_status_type AS ENUM (
            'novo', 'em_triagem', 'em_andamento', 'aguardando_usuario', 'aguardando_terceiro', 'resolvido', 'encerrado', 'reaberto', 'cancelado'
        );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ticket_priority_type') THEN
        CREATE TYPE public.ticket_priority_type AS ENUM (
            'baixa', 'media', 'alta', 'critica'
        );
    END IF;
END $$;

-- Índices de Performance
CREATE INDEX IF NOT EXISTS idx_tickets_created_at ON public.tickets(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tickets_status ON public.tickets(status);
CREATE INDEX IF NOT EXISTS idx_tickets_priority ON public.tickets(priority);
CREATE INDEX IF NOT EXISTS idx_tickets_user_id ON public.tickets(user_id);
CREATE INDEX IF NOT EXISTS idx_tickets_assigned_to ON public.tickets(assigned_to);
CREATE INDEX IF NOT EXISTS idx_notifications_user_id_read ON public.notifications(user_id, is_read) WHERE is_read = false;
CREATE INDEX IF NOT EXISTS idx_ticket_comments_ticket_id ON public.ticket_comments(ticket_id, created_at);
CREATE INDEX IF NOT EXISTS idx_ticket_history_ticket_id ON public.ticket_history(ticket_id, created_at);

-- Adicionar chave de idempotência e metadados em notificações
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS event_key TEXT;
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}'::jsonb;
CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_event_key ON public.notifications(event_key) WHERE event_key IS NOT NULL;

-- Tabela de Logs do Sistema
CREATE TABLE IF NOT EXISTS public.system_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    module TEXT NOT NULL,
    event_type TEXT NOT NULL,
    severity TEXT DEFAULT 'info',
    status TEXT,
    description TEXT,
    context JSONB DEFAULT '{}'::jsonb,
    payload JSONB DEFAULT '{}'::jsonb,
    user_id UUID REFERENCES auth.users(id),
    user_email TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

GRANT ALL ON public.system_logs TO authenticated, service_role;
ALTER TABLE public.system_logs ENABLE ROW LEVEL SECURITY;

DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Admins can view system logs') THEN
        CREATE POLICY "Admins can view system logs" ON public.system_logs FOR SELECT TO authenticated 
        USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'administrador'));
    END IF;
END $$;

-- Função RPC: Abertura de Chamado Atômica
CREATE OR REPLACE FUNCTION public.create_ticket_with_notification(
    p_title TEXT,
    p_description TEXT,
    p_category_id UUID,
    p_subcategory_id UUID,
    p_urgency TEXT,
    p_impact TEXT,
    p_user_id UUID,
    p_location TEXT DEFAULT NULL,
    p_tried_solutions TEXT DEFAULT NULL,
    p_requester_full_name TEXT DEFAULT NULL,
    p_requester_job_title TEXT DEFAULT NULL,
    p_requester_phone TEXT DEFAULT NULL
) RETURNS JSONB AS $$
DECLARE
    v_ticket_id UUID;
    v_ticket_number TEXT;
BEGIN
    -- 1. Gerar número do chamado
    v_ticket_number := 'CH-' || lpad(floor(random() * 1000000)::text, 6, '0');

    -- 2. Inserir chamado
    INSERT INTO public.tickets (
        title, description, category_id, subcategory_id, 
        priority, urgency, impact, user_id, opened_by_id, 
        status, ticket_number, location, tried_solutions,
        requester_full_name, requester_job_title, requester_phone
    ) VALUES (
        p_title, p_description, p_category_id, p_subcategory_id,
        p_urgency, p_urgency, p_impact, p_user_id, p_user_id,
        'novo', v_ticket_number, p_location, p_tried_solutions,
        p_requester_full_name, p_requester_job_title, p_requester_phone
    ) RETURNING id INTO v_ticket_id;

    -- 3. Histórico Inicial
    INSERT INTO public.ticket_history (ticket_id, event_type, description, created_by)
    VALUES (v_ticket_id, 'created', 'Chamado aberto pelo sistema.', p_user_id);

    -- 4. Criar Notificações
    INSERT INTO public.notifications (user_id, title, body, link, event_key)
    VALUES (p_user_id, 'Chamado Aberto', 'Seu chamado ' || v_ticket_number || ' foi criado com sucesso.', '/chamados/' || v_ticket_id, 'ticket_created_user_' || v_ticket_id)
    ON CONFLICT (event_key) DO NOTHING;

    -- Log de sucesso
    INSERT INTO public.system_logs (module, event_type, description, user_id, context)
    VALUES ('tickets', 'ticket_created', 'Chamado ' || v_ticket_number || ' criado com sucesso.', p_user_id, jsonb_build_object('ticket_id', v_ticket_id));

    RETURN jsonb_build_object('id', v_ticket_id, 'ticket_number', v_ticket_number);
EXCEPTION WHEN OTHERS THEN
    INSERT INTO public.system_logs (module, event_type, severity, description, user_id, context)
    VALUES ('tickets', 'ticket_creation_failed', 'error', SQLERRM, p_user_id, jsonb_build_object('title', p_title));
    RAISE EXCEPTION 'Erro ao criar chamado: %', SQLERRM;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Ajustar Realtime
ALTER TABLE public.tickets REPLICA IDENTITY FULL;
ALTER TABLE public.notifications REPLICA IDENTITY FULL;
ALTER TABLE public.ticket_comments REPLICA IDENTITY FULL;
ALTER TABLE public.in_app_notifications REPLICA IDENTITY FULL;
