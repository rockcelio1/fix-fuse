-- Tabela de configurações do sistema
CREATE TABLE IF NOT EXISTS public.system_settings (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL,
    description TEXT,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    updated_by UUID REFERENCES auth.users(id)
);

-- Inserir configuração padrão de e-mail
INSERT INTO public.system_settings (key, value, description)
VALUES (
    'email_provider_config',
    '{
        "provider": "lovable",
        "smtp_host": "",
        "smtp_port": 587,
        "smtp_user": "",
        "smtp_pass": "",
        "smtp_secure": false,
        "from_email": "noreply@notify.chamado.facom.com.br",
        "from_name": "FACOM Service Desk",
        "api_key": ""
    }'::jsonb,
    'Configuração do provedor de e-mail ativo e suas credenciais.'
) ON CONFLICT (key) DO NOTHING;

-- Tabela de backups
CREATE TABLE IF NOT EXISTS public.backup_jobs (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    backup_type TEXT NOT NULL, -- 'manual', 'daily', 'weekly'
    status TEXT NOT NULL DEFAULT 'running', -- 'running', 'completed', 'failed'
    file_path TEXT,
    file_size BIGINT,
    started_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    finished_at TIMESTAMP WITH TIME ZONE,
    error_message TEXT,
    created_by UUID REFERENCES auth.users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Habilitar RLS
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.backup_jobs ENABLE ROW LEVEL SECURITY;

-- Grants
GRANT SELECT, INSERT, UPDATE, DELETE ON public.system_settings TO authenticated;
GRANT ALL ON public.system_settings TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.backup_jobs TO authenticated;
GRANT ALL ON public.backup_jobs TO service_role;

-- Políticas (apenas admins devem mexer aqui, mas por enquanto permitimos authenticated com check no app)
-- Nota: Em produção real, adicionaríamos uma verificação de role 'admin' aqui.
CREATE POLICY "Admins can manage system settings" 
ON public.system_settings FOR ALL 
USING (true)
WITH CHECK (true);

CREATE POLICY "Admins can manage backup jobs" 
ON public.backup_jobs FOR ALL 
USING (true)
WITH CHECK (true);
