-- 1. Ensure columns exist (handling existing table structure)
DO $$ 
BEGIN 
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ticket_categories' AND column_name = 'active') THEN
        ALTER TABLE public.ticket_categories ADD COLUMN active BOOLEAN DEFAULT true;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ticket_categories' AND column_name = 'icon') THEN
        ALTER TABLE public.ticket_categories ADD COLUMN icon TEXT DEFAULT 'tag';
    END IF;
    
    -- Subcategories columns
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ticket_subcategories' AND column_name = 'priority_default') THEN
        ALTER TABLE public.ticket_subcategories ADD COLUMN priority_default TEXT;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ticket_subcategories' AND column_name = 'sla_default_hours') THEN
        ALTER TABLE public.ticket_subcategories ADD COLUMN sla_default_hours INTEGER;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ticket_subcategories' AND column_name = 'group_default') THEN
        ALTER TABLE public.ticket_subcategories ADD COLUMN group_default TEXT;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ticket_subcategories' AND column_name = 'active') THEN
        ALTER TABLE public.ticket_subcategories ADD COLUMN active BOOLEAN DEFAULT true;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ticket_subcategories' AND column_name = 'technician_default_id') THEN
        ALTER TABLE public.ticket_subcategories ADD COLUMN technician_default_id UUID REFERENCES auth.users(id);
    END IF;
END $$;

-- 2. Add Unique Constraints (if not present)
ALTER TABLE public.ticket_categories DROP CONSTRAINT IF EXISTS ticket_categories_name_key;
ALTER TABLE public.ticket_categories ADD CONSTRAINT ticket_categories_name_key UNIQUE (name);

ALTER TABLE public.ticket_subcategories DROP CONSTRAINT IF EXISTS ticket_subcategories_category_id_name_key;
ALTER TABLE public.ticket_subcategories ADD CONSTRAINT ticket_subcategories_category_id_name_key UNIQUE (category_id, name);

-- 3. Function to seed categories and subcategories safely
CREATE OR REPLACE FUNCTION public.seed_ticket_structure()
RETURNS void AS $$
DECLARE
    cat_id UUID;
BEGIN
    -- Hardware
    INSERT INTO public.ticket_categories (name, icon) VALUES ('Hardware', 'monitor') ON CONFLICT (name) DO UPDATE SET icon = 'monitor' RETURNING id INTO cat_id;
    INSERT INTO public.ticket_subcategories (category_id, name, priority_default, sla_default_hours, group_default) VALUES 
    (cat_id, 'Computador não liga', 'alta', 4, 'Suporte Técnico'),
    (cat_id, 'Lentidão do computador', 'media', 48, 'Suporte Técnico'),
    (cat_id, 'Troca de equipamento', 'baixa', 72, 'Infraestrutura'),
    (cat_id, 'Upgrade de memória', 'baixa', 72, 'Infraestrutura'),
    (cat_id, 'Problema no HD / SSD', 'alta', 8, 'Suporte Técnico'),
    (cat_id, 'Tela quebrada', 'media', 24, 'Suporte Técnico'),
    (cat_id, 'Teclado com defeito', 'baixa', 24, 'Suporte Técnico'),
    (cat_id, 'Mouse com defeito', 'baixa', 24, 'Suporte Técnico'),
    (cat_id, 'Problema na bateria', 'media', 24, 'Suporte Técnico'),
    (cat_id, 'Superaquecimento', 'media', 8, 'Suporte Técnico'),
    (cat_id, 'Notebook não carrega', 'alta', 4, 'Suporte Técnico'),
    (cat_id, 'Troca de peça', 'baixa', 48, 'Infraestrutura'),
    (cat_id, 'Instalação de equipamento', 'baixa', 48, 'Infraestrutura')
    ON CONFLICT (category_id, name) DO NOTHING;

    -- Software
    INSERT INTO public.ticket_categories (name, icon) VALUES ('Software', 'code') ON CONFLICT (name) DO UPDATE SET icon = 'code' RETURNING id INTO cat_id;
    INSERT INTO public.ticket_subcategories (category_id, name, priority_default, sla_default_hours, group_default) VALUES 
    (cat_id, 'Instalação de programa', 'baixa', 24, 'Suporte Técnico'),
    (cat_id, 'Atualização de sistema', 'baixa', 48, 'Suporte Técnico'),
    (cat_id, 'Erro em aplicativo', 'media', 8, 'Suporte Técnico'),
    (cat_id, 'Programa travando', 'media', 8, 'Suporte Técnico'),
    (cat_id, 'Licenciamento', 'baixa', 72, 'TI'),
    (cat_id, 'Ativação de software', 'baixa', 24, 'Suporte Técnico'),
    (cat_id, 'Remoção de software', 'baixa', 24, 'Suporte Técnico'),
    (cat_id, 'Solicitação de novo software', 'baixa', 72, 'TI'),
    (cat_id, 'Configuração de sistema', 'media', 8, 'Suporte Técnico'),
    (cat_id, 'Falha de integração', 'alta', 4, 'Desenvolvimento')
    ON CONFLICT (category_id, name) DO NOTHING;

    -- Rede / Internet
    INSERT INTO public.ticket_categories (name, icon) VALUES ('Rede / Internet', 'wifi') ON CONFLICT (name) DO UPDATE SET icon = 'wifi' RETURNING id INTO cat_id;
    INSERT INTO public.ticket_subcategories (category_id, name, priority_default, sla_default_hours, group_default) VALUES 
    (cat_id, 'Sem internet', 'alta', 2, 'Infraestrutura'),
    (cat_id, 'Internet lenta', 'media', 8, 'Infraestrutura'),
    (cat_id, 'Problema no Wi-Fi', 'media', 8, 'Infraestrutura'),
    (cat_id, 'Sem acesso VPN', 'alta', 4, 'Infraestrutura'),
    (cat_id, 'Queda de conexão', 'alta', 2, 'Infraestrutura'),
    (cat_id, 'Configuração de rede', 'baixa', 24, 'Infraestrutura'),
    (cat_id, 'Liberação de acesso', 'media', 8, 'Infraestrutura'),
    (cat_id, 'Problema DNS', 'alta', 2, 'Infraestrutura'),
    (cat_id, 'Problema em switch', 'alta', 1, 'Infraestrutura'),
    (cat_id, 'Problema em roteador', 'alta', 1, 'Infraestrutura')
    ON CONFLICT (category_id, name) DO NOTHING;

    -- E-mail Corporativo
    INSERT INTO public.ticket_categories (name, icon) VALUES ('E-mail Corporativo', 'mail') ON CONFLICT (name) DO UPDATE SET icon = 'mail' RETURNING id INTO cat_id;
    INSERT INTO public.ticket_subcategories (category_id, name, priority_default, sla_default_hours, group_default) VALUES 
    (cat_id, 'Não recebe e-mail', 'alta', 4, 'TI'),
    (cat_id, 'Não envia e-mail', 'alta', 4, 'TI'),
    (cat_id, 'Caixa cheia', 'media', 8, 'TI'),
    (cat_id, 'Criar conta', 'baixa', 24, 'TI'),
    (cat_id, 'Alterar assinatura', 'baixa', 48, 'Comunicação'),
    (cat_id, 'Configurar Outlook', 'baixa', 8, 'Suporte Técnico'),
    (cat_id, 'Recuperação de conta', 'alta', 2, 'Segurança'),
    (cat_id, 'Problema com calendário', 'media', 8, 'TI'),
    (cat_id, 'Lista de distribuição', 'baixa', 24, 'TI')
    ON CONFLICT (category_id, name) DO NOTHING;

    -- Acesso / Usuários
    INSERT INTO public.ticket_categories (name, icon) VALUES ('Acesso / Usuários', 'user') ON CONFLICT (name) DO UPDATE SET icon = 'user' RETURNING id INTO cat_id;
    INSERT INTO public.ticket_subcategories (category_id, name, priority_default, sla_default_hours, group_default) VALUES 
    (cat_id, 'Reset de senha', 'alta', 1, 'Suporte Técnico'),
    (cat_id, 'Bloqueio de conta', 'alta', 1, 'Suporte Técnico'),
    (cat_id, 'Novo usuário', 'baixa', 24, 'RH / TI'),
    (cat_id, 'Alteração de perfil', 'media', 8, 'RH / TI'),
    (cat_id, 'Permissão de acesso', 'media', 8, 'TI'),
    (cat_id, 'MFA / Autenticação', 'alta', 2, 'Segurança'),
    (cat_id, 'Remoção de acesso', 'alta', 1, 'TI'),
    (cat_id, 'Cadastro de colaborador', 'baixa', 24, 'RH')
    ON CONFLICT (category_id, name) DO NOTHING;

    -- Impressoras
    INSERT INTO public.ticket_categories (name, icon) VALUES ('Impressoras', 'printer') ON CONFLICT (name) DO UPDATE SET icon = 'printer' RETURNING id INTO cat_id;
    INSERT INTO public.ticket_subcategories (category_id, name, priority_default, sla_default_hours, group_default) VALUES 
    (cat_id, 'Impressora offline', 'media', 8, 'Suporte Técnico'),
    (cat_id, 'Sem impressão', 'media', 8, 'Suporte Técnico'),
    (cat_id, 'Papel atolado', 'baixa', 2, 'Suporte Técnico'),
    (cat_id, 'Troca de toner', 'baixa', 4, 'Suporte Técnico'),
    (cat_id, 'Instalação', 'baixa', 24, 'Suporte Técnico'),
    (cat_id, 'Impressão lenta', 'baixa', 24, 'Suporte Técnico'),
    (cat_id, 'Scanner com erro', 'media', 8, 'Suporte Técnico'),
    (cat_id, 'Compartilhamento', 'baixa', 24, 'Suporte Técnico')
    ON CONFLICT (category_id, name) DO NOTHING;

    -- Telefonia
    INSERT INTO public.ticket_categories (name, icon) VALUES ('Telefonia / Comunicação', 'phone') ON CONFLICT (name) DO UPDATE SET icon = 'phone' RETURNING id INTO cat_id;
    INSERT INTO public.ticket_subcategories (category_id, name, priority_default, sla_default_hours, group_default) VALUES 
    (cat_id, 'Ramal sem funcionamento', 'alta', 4, 'Telefonia'),
    (cat_id, 'Configuração de telefone', 'baixa', 24, 'Telefonia'),
    (cat_id, 'Softphone', 'media', 8, 'Suporte Técnico'),
    (cat_id, 'Videoconferência', 'alta', 1, 'Infraestrutura'),
    (cat_id, 'Sem áudio', 'media', 4, 'Suporte Técnico'),
    (cat_id, 'Troca de aparelho', 'baixa', 48, 'Telefonia')
    ON CONFLICT (category_id, name) DO NOTHING;

    -- Sistema SENIOR
    INSERT INTO public.ticket_categories (name, icon) VALUES ('Sistema SENIOR', 'server') ON CONFLICT (name) DO UPDATE SET icon = 'server' RETURNING id INTO cat_id;
    INSERT INTO public.ticket_subcategories (category_id, name, priority_default, sla_default_hours, group_default) VALUES 
    (cat_id, 'Erro no sistema', 'alta', 4, 'Sistemas'),
    (cat_id, 'Lentidão', 'media', 8, 'Sistemas'),
    (cat_id, 'Relatório', 'baixa', 24, 'Sistemas'),
    (cat_id, 'Permissão', 'media', 8, 'Sistemas'),
    (cat_id, 'Integração', 'alta', 8, 'Desenvolvimento'),
    (cat_id, 'Solicitação de melhoria', 'baixa', 168, 'Sistemas'),
    (cat_id, 'Cadastro', 'baixa', 24, 'Sistemas'),
    (cat_id, 'Importação de dados', 'media', 24, 'Sistemas'),
    (cat_id, 'Acesso ao Senior', 'alta', 2, 'Sistemas'),
    (cat_id, 'Acesso via MSTSC', 'alta', 2, 'Infraestrutura')
    ON CONFLICT (category_id, name) DO NOTHING;

    -- Sistema SIENGE
    INSERT INTO public.ticket_categories (name, icon) VALUES ('Sistema SIENGE', 'building') ON CONFLICT (name) DO UPDATE SET icon = 'building' RETURNING id INTO cat_id;
    INSERT INTO public.ticket_subcategories (category_id, name, priority_default, sla_default_hours, group_default) VALUES 
    (cat_id, 'Erro no sistema', 'alta', 4, 'Sistemas'),
    (cat_id, 'Lentidão', 'media', 8, 'Sistemas'),
    (cat_id, 'Relatório', 'baixa', 24, 'Sistemas'),
    (cat_id, 'Permissão', 'media', 8, 'Sistemas'),
    (cat_id, 'Integração', 'alta', 8, 'Desenvolvimento'),
    (cat_id, 'Solicitação de melhoria', 'baixa', 168, 'Sistemas'),
    (cat_id, 'Cadastro', 'baixa', 24, 'Sistemas'),
    (cat_id, 'Importação de dados', 'media', 24, 'Sistemas'),
    (cat_id, 'Acesso ao Sienge', 'alta', 2, 'Sistemas')
    ON CONFLICT (category_id, name) DO NOTHING;

    -- Segurança da Informação
    INSERT INTO public.ticket_categories (name, icon) VALUES ('Segurança da Informação', 'shield') ON CONFLICT (name) DO UPDATE SET icon = 'shield' RETURNING id INTO cat_id;
    INSERT INTO public.ticket_subcategories (category_id, name, priority_default, sla_default_hours, group_default) VALUES 
    (cat_id, 'Vírus / Malware', 'critica', 1, 'Segurança'),
    (cat_id, 'Suspeita de invasão', 'critica', 1, 'Segurança'),
    (cat_id, 'Bloqueio de dispositivo', 'alta', 4, 'Segurança'),
    (cat_id, 'Liberação de acesso', 'media', 8, 'Segurança'),
    (cat_id, 'Antivírus', 'baixa', 24, 'Suporte Técnico'),
    (cat_id, 'Incidente de segurança', 'alta', 2, 'Segurança'),
    (cat_id, 'Auditoria', 'baixa', 168, 'Segurança')
    ON CONFLICT (category_id, name) DO NOTHING;

    -- Solicitações Gerais
    INSERT INTO public.ticket_categories (name, icon) VALUES ('Solicitações Gerais', 'clipboard') ON CONFLICT (name) DO UPDATE SET icon = 'clipboard' RETURNING id INTO cat_id;
    INSERT INTO public.ticket_subcategories (category_id, name, priority_default, sla_default_hours, group_default) VALUES 
    (cat_id, 'Compra de equipamento', 'baixa', 168, 'Compras'),
    (cat_id, 'Solicitação de acessório', 'baixa', 48, 'TI'),
    (cat_id, 'Mudança de posto', 'baixa', 72, 'Infraestrutura'),
    (cat_id, 'Atendimento presencial', 'media', 24, 'Suporte Técnico'),
    (cat_id, 'Suporte remoto', 'media', 8, 'Suporte Técnico'),
    (cat_id, 'Orientação técnica', 'baixa', 24, 'Suporte Técnico'),
    (cat_id, 'Outro', 'baixa', 48, 'TI')
    ON CONFLICT (category_id, name) DO NOTHING;

    -- Remove old category
    DELETE FROM public.ticket_categories WHERE name = 'Sistema Interno / ERP';
END;
$$ LANGUAGE plpgsql;

-- Execute seeding
SELECT public.seed_ticket_structure();
DROP FUNCTION public.seed_ticket_structure();
