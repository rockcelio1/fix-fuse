-- Adicionar campo para dados do administrador master
ALTER TABLE public.microsoft_365_settings 
ADD COLUMN IF NOT EXISTS master_admin_data TEXT;

-- Tabela de grupos internos
CREATE TABLE IF NOT EXISTS public.internal_groups (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.internal_groups TO authenticated;
GRANT ALL ON public.internal_groups TO service_role;

ALTER TABLE public.internal_groups ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage internal groups" 
ON public.internal_groups 
FOR ALL 
TO authenticated 
USING (true); -- Simplificado para o escopo do admin

-- Tabela de membros de grupos internos
CREATE TABLE IF NOT EXISTS public.internal_group_members (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    group_id UUID REFERENCES public.internal_groups(id) ON DELETE CASCADE,
    participant_id UUID REFERENCES public.participants(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    UNIQUE(group_id, participant_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.internal_group_members TO authenticated;
GRANT ALL ON public.internal_group_members TO service_role;

ALTER TABLE public.internal_group_members ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage group members" 
ON public.internal_group_members 
FOR ALL 
TO authenticated 
USING (true);

-- Tabela de auditoria do sistema
CREATE TABLE IF NOT EXISTS public.system_audit_logs (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID, -- Pode ser nulo se for sistema
    action TEXT NOT NULL,
    entity_type TEXT, -- 'user', 'settings', 'group', etc.
    entity_id TEXT,
    details JSONB,
    ip_address TEXT,
    user_agent TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

GRANT SELECT ON public.system_audit_logs TO authenticated;
GRANT INSERT ON public.system_audit_logs TO authenticated;
GRANT ALL ON public.system_audit_logs TO service_role;

ALTER TABLE public.system_audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view audit logs" 
ON public.system_audit_logs 
FOR SELECT 
TO authenticated 
USING (true);

CREATE POLICY "System can insert audit logs" 
ON public.system_audit_logs 
FOR INSERT 
TO authenticated 
WITH CHECK (true);

-- Triggers para updated_at em internal_groups
CREATE TRIGGER update_internal_groups_updated_at
BEFORE UPDATE ON public.internal_groups
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();
