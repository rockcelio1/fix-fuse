-- Extender microsoft_365_settings se necessário
ALTER TABLE public.microsoft_365_settings 
ADD COLUMN IF NOT EXISTS allowed_domains TEXT[],
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT now();

-- Tabela para grupos do Microsoft 365
CREATE TABLE IF NOT EXISTS public.microsoft_365_groups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    microsoft_group_id TEXT UNIQUE NOT NULL,
    display_name TEXT NOT NULL,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.microsoft_365_groups TO authenticated;
GRANT ALL ON public.microsoft_365_groups TO service_role;
ALTER TABLE public.microsoft_365_groups ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin can manage MS groups" ON public.microsoft_365_groups FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'administrador'));

-- Tabela para mapeamento de grupos MS para papéis internos
CREATE TABLE IF NOT EXISTS public.microsoft_365_group_mappings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    microsoft_group_id TEXT REFERENCES public.microsoft_365_groups(microsoft_group_id) ON DELETE CASCADE,
    internal_role TEXT NOT NULL, -- Administrador, RH, Gestor, etc.
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    UNIQUE(microsoft_group_id, internal_role)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.microsoft_365_group_mappings TO authenticated;
GRANT ALL ON public.microsoft_365_group_mappings TO service_role;
ALTER TABLE public.microsoft_365_group_mappings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin can manage mappings" ON public.microsoft_365_group_mappings FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'administrador'));

-- Tabela de Participantes (para o fluxo de contratação)
CREATE TABLE IF NOT EXISTS public.participants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    microsoft_user_id TEXT UNIQUE,
    full_name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    email_login TEXT,
    phone TEXT,
    mobile_whatsapp TEXT,
    job_title TEXT,
    department TEXT,
    location TEXT,
    is_active_microsoft BOOLEAN DEFAULT true,
    is_active_system BOOLEAN DEFAULT true,
    internal_role TEXT,
    origin TEXT DEFAULT 'manual', -- 'office_365' ou 'manual'
    last_login_at TIMESTAMP WITH TIME ZONE,
    last_sync_at TIMESTAMP WITH TIME ZONE,
    notify_email BOOLEAN DEFAULT true,
    notify_whatsapp BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.participants TO authenticated;
GRANT ALL ON public.participants TO service_role;
ALTER TABLE public.participants ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view participants" ON public.participants FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin can manage participants" ON public.participants FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'administrador'));

-- Histórico de Sincronização Detalhado
CREATE TABLE IF NOT EXISTS public.microsoft_365_sync_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    executed_by UUID REFERENCES auth.users(id),
    domain TEXT,
    total_found INTEGER DEFAULT 0,
    total_imported INTEGER DEFAULT 0,
    total_updated INTEGER DEFAULT 0,
    total_ignored INTEGER DEFAULT 0,
    status TEXT NOT NULL, -- 'success', 'error'
    error_message TEXT,
    execution_time_ms INTEGER,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

GRANT SELECT, INSERT ON public.microsoft_365_sync_history TO authenticated;
GRANT ALL ON public.microsoft_365_sync_history TO service_role;
ALTER TABLE public.microsoft_365_sync_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin can view sync history" ON public.microsoft_365_sync_history FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'administrador'));

-- Adicionar campos de integração em profiles
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS microsoft_user_id TEXT UNIQUE,
ADD COLUMN IF NOT EXISTS tenant_id TEXT,
ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMP WITH TIME ZONE;
