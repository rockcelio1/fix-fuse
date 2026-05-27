-- Adicionar coluna para procedimentos técnicos
ALTER TABLE public.tickets ADD COLUMN IF NOT EXISTS atendimento_procedimentos TEXT;

-- Garantir que a tabela de notificações exista para o Realtime (se já não existir por padrão)
-- Assumindo que o Realtime escuta a tabela tickets, vamos apenas garantir RLS e permissões.

-- Políticas para técnicos (job_title = 'tecnico') poderem atualizar chamados
CREATE POLICY "Technicians can update any ticket"
ON public.tickets
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM profiles 
    WHERE id = auth.uid() 
    AND (job_title = 'tecnico' OR job_title = 'administrador')
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM profiles 
    WHERE id = auth.uid() 
    AND (job_title = 'tecnico' OR job_title = 'administrador')
  )
);
