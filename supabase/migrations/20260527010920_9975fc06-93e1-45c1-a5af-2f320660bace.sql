-- Tabela de Avaliações de Chamados
CREATE TABLE IF NOT EXISTS public.ticket_evaluations (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    ticket_id UUID NOT NULL REFERENCES public.tickets(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id),
    rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
    classification TEXT NOT NULL CHECK (classification IN ('pessimo', 'mui ruim', 'ruim', 'bom', 'muito bom', 'otimo')),
    feedback_text TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    UNIQUE(ticket_id)
);

-- Habilitar RLS para ticket_evaluations
ALTER TABLE public.ticket_evaluations ENABLE ROW LEVEL SECURITY;

-- Grants para ticket_evaluations
GRANT SELECT, INSERT ON public.ticket_evaluations TO authenticated;
GRANT ALL ON public.ticket_evaluations TO service_role;

-- Políticas para ticket_evaluations
CREATE POLICY "Users can view their own evaluations" ON public.ticket_evaluations
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own evaluations" ON public.ticket_evaluations
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins and technicians can view all evaluations" ON public.ticket_evaluations
    FOR SELECT TO authenticated 
    USING (EXISTS (
        SELECT 1 FROM public.user_roles 
        WHERE user_id = auth.uid() AND role IN ('administrador', 'tecnico')
    ));

-- Tabela de Configurações de Notificação de E-mail
CREATE TABLE IF NOT EXISTS public.email_notifications_settings (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    event_type TEXT NOT NULL UNIQUE, -- e.g., 'ticket_created', 'ticket_assigned', 'ticket_resolved', 'ticket_closed'
    is_enabled BOOLEAN NOT NULL DEFAULT true,
    sender_email TEXT,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Habilitar RLS para email_notifications_settings
ALTER TABLE public.email_notifications_settings ENABLE ROW LEVEL SECURITY;

-- Grants para email_notifications_settings
GRANT SELECT ON public.email_notifications_settings TO authenticated;
GRANT ALL ON public.email_notifications_settings TO service_role;
GRANT ALL ON public.email_notifications_settings TO authenticated; -- Admin specific below

-- Políticas para email_notifications_settings
CREATE POLICY "Anyone can view notification settings" ON public.email_notifications_settings
    FOR SELECT USING (true);

CREATE POLICY "Admins can manage notification settings" ON public.email_notifications_settings
    FOR ALL TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.user_roles 
        WHERE user_id = auth.uid() AND role = 'administrador'
    ));

-- Inserir eventos padrão de chamados
INSERT INTO public.email_notifications_settings (event_type, description) VALUES
('ticket_created', 'Novo chamado aberto'),
('ticket_assigned', 'Chamado atribuído a um técnico'),
('ticket_status_changed', 'Mudança de status do chamado'),
('ticket_comment_added', 'Novo comentário adicionado'),
('ticket_resolved', 'Chamado marcado como resolvido'),
('ticket_closed', 'Chamado finalizado/fechado')
ON CONFLICT (event_type) DO NOTHING;
