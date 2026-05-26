-- Tabela de assuntos pré-definidos
CREATE TABLE IF NOT EXISTS public.ticket_subjects (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    subject TEXT NOT NULL UNIQUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Permissões para ticket_subjects
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ticket_subjects TO authenticated;
GRANT ALL ON public.ticket_subjects TO service_role;

-- RLS para ticket_subjects
ALTER TABLE public.ticket_subjects ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view subjects" ON public.ticket_subjects FOR SELECT USING (true);
CREATE POLICY "Admins can manage subjects" ON public.ticket_subjects FOR ALL TO authenticated USING (
  EXISTS (
    SELECT 1 FROM public.user_roles 
    WHERE user_id = auth.uid() AND role = 'administrador'
  )
);

-- Adicionar configurações de sincronização automática
ALTER TABLE public.microsoft_365_settings 
ADD COLUMN IF NOT EXISTS auto_sync_enabled BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS sync_interval_minutes INTEGER DEFAULT 60;

-- Adicionar flag de técnico ao perfil para facilitar
ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS is_technical BOOLEAN DEFAULT false;

-- Trigger para atualizar updated_at em ticket_subjects
-- First check if the function exists
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'update_updated_at_column') THEN
        CREATE FUNCTION public.update_updated_at_column()
        RETURNS TRIGGER AS $func$
        BEGIN
            NEW.updated_at = now();
            RETURN NEW;
        END;
        $func$ LANGUAGE plpgsql;
    END IF;
END $$;

DROP TRIGGER IF EXISTS update_ticket_subjects_updated_at ON public.ticket_subjects;
CREATE TRIGGER update_ticket_subjects_updated_at
BEFORE UPDATE ON public.ticket_subjects
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();
