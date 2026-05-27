-- Create help_articles table
CREATE TABLE public.help_articles (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    category TEXT NOT NULL, -- 'tutorial', 'manual', 'faq', 'getting-started'
    profile TEXT[] DEFAULT '{solicitante,tecnico,coordenador,administrador}', -- profiles that can see this
    active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create help_tooltips table
CREATE TABLE public.help_tooltips (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    element_key TEXT NOT NULL UNIQUE, -- CSS selector or internal ID
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    how_to_use TEXT,
    active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create help_tutorial_steps table
CREATE TABLE public.help_tutorial_steps (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    tutorial_key TEXT NOT NULL, -- e.g., 'onboarding', 'new-ticket'
    step_order INTEGER NOT NULL,
    target_element TEXT, -- CSS selector
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    animation_type TEXT DEFAULT 'pulse',
    profile TEXT[] DEFAULT '{solicitante,tecnico,coordenador,administrador}',
    active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create user_tutorial_progress table
CREATE TABLE public.user_tutorial_progress (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID REFERENCES auth.users NOT NULL,
    tutorial_key TEXT NOT NULL,
    current_step INTEGER DEFAULT 0,
    completed BOOLEAN DEFAULT false,
    skipped BOOLEAN DEFAULT false,
    completed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    UNIQUE(user_id, tutorial_key)
);

-- Enable RLS
ALTER TABLE public.help_articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.help_tooltips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.help_tutorial_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_tutorial_progress ENABLE ROW LEVEL SECURITY;

-- Grants
GRANT SELECT ON public.help_articles TO authenticated;
GRANT SELECT ON public.help_tooltips TO authenticated;
GRANT SELECT ON public.help_tutorial_steps TO authenticated;
GRANT ALL ON public.user_tutorial_progress TO authenticated;

GRANT ALL ON public.help_articles TO service_role;
GRANT ALL ON public.help_tooltips TO service_role;
GRANT ALL ON public.help_tutorial_steps TO service_role;
GRANT ALL ON public.user_tutorial_progress TO service_role;

-- Policies
CREATE POLICY "Help articles are viewable by authenticated users" ON public.help_articles FOR SELECT TO authenticated USING (active = true);
CREATE POLICY "Help tooltips are viewable by authenticated users" ON public.help_tooltips FOR SELECT TO authenticated USING (active = true);
CREATE POLICY "Tutorial steps are viewable by authenticated users" ON public.help_tutorial_steps FOR SELECT TO authenticated USING (active = true);
CREATE POLICY "Users can manage their own tutorial progress" ON public.user_tutorial_progress FOR ALL TO authenticated USING (auth.uid() = user_id);

-- Initial Content for Manual
INSERT INTO public.help_articles (title, content, category) VALUES 
('O que é o sistema', 'Este sistema serve para solicitar ajuda da equipe de TI de forma organizada. Aqui você pode abrir chamados, acompanhar respostas e verificar o andamento do atendimento.', 'getting-started'),
('Quando abrir chamado', 'Abra um chamado quando tiver problema com computador, internet, impressora, sistemas, acessos, e-mail ou precisar de suporte técnico.', 'getting-started'),
('Como usar a IA', 'Antes de abrir o chamado, a IA tentará ajudar. Ela pode resolver problemas simples rapidamente. Se não conseguir, ela libera a abertura do chamado.', 'manual'),
('Como acompanhar chamado', 'Entre em Meus Chamados para ver tudo que você solicitou. Clique no chamado para ver respostas, status e histórico.', 'manual'),
('Status do chamado', 'Novo: chamado recebido.\nEm atendimento: técnico está analisando.\nAguardando solicitante: falta resposta do usuário.\nResolvido: solução aplicada.\nFechado: atendimento finalizado.', 'faq');

-- Initial Tutorial Steps
INSERT INTO public.help_tutorial_steps (tutorial_key, step_order, target_element, title, description) VALUES 
('onboarding', 1, '.sidebar', 'Menu Lateral', 'Navegue por todas as funcionalidades do sistema através deste menu.'),
('onboarding', 2, '.dashboard-stats', 'Resumo de Atividades', 'Aqui você vê uma visão rápida dos seus chamados e status.'),
('onboarding', 3, '#new-ticket-btn', 'Novo Chamado', 'Clique aqui sempre que precisar de ajuda técnica.');
