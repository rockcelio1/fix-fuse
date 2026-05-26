-- Adicionar campo para hash da senha master (para validação de exclusão)
ALTER TABLE public.microsoft_365_settings 
ADD COLUMN IF NOT EXISTS master_password_hash TEXT;

-- Garantir que a tabela de auditoria tenha campos para motivo e autorização
ALTER TABLE public.system_audit_logs 
ADD COLUMN IF NOT EXISTS deletion_reason TEXT,
ADD COLUMN IF NOT EXISTS authorized_by_master BOOLEAN DEFAULT false;
