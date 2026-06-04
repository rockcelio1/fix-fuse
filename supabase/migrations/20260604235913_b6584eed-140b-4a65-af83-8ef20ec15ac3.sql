-- 1. Garantir que a coluna resolved_at existe
DO $$ 
BEGIN 
    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'tickets' AND COLUMN_NAME = 'resolved_at') THEN
        ALTER TABLE public.tickets ADD COLUMN resolved_at TIMESTAMP WITH TIME ZONE;
    END IF;
END $$;

-- 2. Criar ou substituir função para gerenciar o fechamento do chamado
CREATE OR REPLACE FUNCTION public.handle_ticket_resolution()
RETURNS TRIGGER AS $$
BEGIN
    IF (NEW.status = 'resolvido' AND OLD.status != 'resolvido') THEN
        NEW.resolved_at = NOW();
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. Criar gatilho para atualização automática
DROP TRIGGER IF EXISTS on_ticket_resolved ON public.tickets;
CREATE TRIGGER on_ticket_resolved
    BEFORE UPDATE ON public.tickets
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_ticket_resolution();

-- 4. Garantir que a política de RLS permita ao usuário ver seus chamados para avaliação
DROP POLICY IF EXISTS "Users can view their own resolved tickets for evaluation" ON public.tickets;
CREATE POLICY "Users can view their own resolved tickets for evaluation"
ON public.tickets
FOR SELECT
USING (auth.uid() = user_id AND status = 'resolvido');
