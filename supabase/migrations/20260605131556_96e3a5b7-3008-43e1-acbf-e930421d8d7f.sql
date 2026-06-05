-- Adicionar novas colunas para avaliação de chamados
ALTER TABLE public.ticket_evaluations ADD COLUMN IF NOT EXISTS is_resolved BOOLEAN DEFAULT TRUE;
ALTER TABLE public.ticket_evaluations ADD COLUMN IF NOT EXISTS pending_reason TEXT;

-- Garantir que as permissões estejam corretas
GRANT SELECT, INSERT, UPDATE ON public.ticket_evaluations TO authenticated;
GRANT ALL ON public.ticket_evaluations TO service_role;

-- Corrigir e adicionar políticas de RLS
DROP POLICY IF EXISTS "ticket_evaluations insert own" ON public.ticket_evaluations;
DROP POLICY IF EXISTS "Users can update their own evaluations" ON public.ticket_evaluations;

CREATE POLICY "Users can insert their own evaluations" 
ON public.ticket_evaluations 
FOR INSERT 
TO authenticated 
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own evaluations" 
ON public.ticket_evaluations 
FOR UPDATE 
TO authenticated 
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Atualizar políticas de visualização para garantir consistência
DROP POLICY IF EXISTS "Users can view their own evaluations" ON public.ticket_evaluations;
CREATE POLICY "Users can view their own evaluations" 
ON public.ticket_evaluations 
FOR SELECT 
TO authenticated 
USING (
    (user_id = auth.uid()) OR 
    (EXISTS (
        SELECT 1 FROM user_roles 
        WHERE user_id = auth.uid() 
        AND role IN ('administrador', 'tecnico', 'coordenador')
    ))
);
