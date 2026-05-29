-- Criar tabela de tipos de notificação
CREATE TABLE public.notification_types (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT
);

-- Inserir tipos padrão
INSERT INTO public.notification_types (id, name, description) VALUES
('welcome', 'Boas-vindas', 'Receber e-mail de boas-vindas após o cadastro.'),
('password_reset', 'Recuperação de Senha', 'Receber e-mail com código para redefinir senha.'),
('ticket_created', 'Novo Chamado', 'Notificar quando um novo chamado for aberto.'),
('ticket_assigned', 'Chamado Atribuído', 'Notificar quando um chamado for atribuído a um técnico.'),
('ticket_resolved', 'Chamado Resolvido', 'Notificar quando um chamado for marcado como resolvido.'),
('ticket_updated', 'Nova Resposta', 'Notificar quando houver uma nova mensagem no chamado.');

-- Criar tabela de preferências do usuário
CREATE TABLE public.user_notification_preferences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    notification_type_id TEXT REFERENCES public.notification_types(id) ON DELETE CASCADE NOT NULL,
    email_enabled BOOLEAN DEFAULT true,
    in_app_enabled BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    UNIQUE(user_id, notification_type_id)
);

-- Criar tabela de notificações in-app
CREATE TABLE public.in_app_notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    type_id TEXT REFERENCES public.notification_types(id),
    related_id UUID,
    read_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Habilitar RLS
ALTER TABLE public.notification_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.in_app_notifications ENABLE ROW LEVEL SECURITY;

-- Permissões
GRANT SELECT ON public.notification_types TO authenticated;
GRANT ALL ON public.user_notification_preferences TO authenticated;
GRANT ALL ON public.in_app_notifications TO authenticated;

GRANT ALL ON public.notification_types TO service_role;
GRANT ALL ON public.user_notification_preferences TO service_role;
GRANT ALL ON public.in_app_notifications TO service_role;

-- Políticas
CREATE POLICY "Notification types are viewable by everyone authenticated"
ON public.notification_types FOR SELECT TO authenticated USING (true);

CREATE POLICY "Users can manage their own preferences"
ON public.user_notification_preferences FOR ALL TO authenticated
USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can view their own in-app notifications"
ON public.in_app_notifications FOR SELECT TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Users can update their own in-app notifications (mark as read)"
ON public.in_app_notifications FOR UPDATE TO authenticated
USING (auth.uid() = user_id);

-- Função para criar preferências padrão ao criar um perfil
CREATE OR REPLACE FUNCTION public.create_default_notification_preferences()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.user_notification_preferences (user_id, notification_type_id)
    SELECT NEW.id, nt.id FROM public.notification_types nt;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger para perfis existentes ou novos
CREATE TRIGGER tr_create_default_notification_preferences
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.create_default_notification_preferences();

-- Popular preferências para usuários atuais
INSERT INTO public.user_notification_preferences (user_id, notification_type_id)
SELECT au.id, nt.id 
FROM auth.users au
CROSS JOIN public.notification_types nt
ON CONFLICT (user_id, notification_type_id) DO NOTHING;
