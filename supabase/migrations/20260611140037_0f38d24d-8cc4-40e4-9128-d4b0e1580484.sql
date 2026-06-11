-- 1. Tabela de logs de auditoria para falhas
CREATE TABLE IF NOT EXISTS public.profile_save_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id),
    error_message TEXT,
    payload JSONB,
    context TEXT DEFAULT 'profile_save',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

GRANT INSERT ON public.profile_save_logs TO authenticated;
GRANT ALL ON public.profile_save_logs TO service_role;
ALTER TABLE public.profile_save_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can insert their own logs" ON public.profile_save_logs
    FOR INSERT WITH CHECK (auth.uid() = user_id);

-- 2. Validação no Banco de Dados (Backend)
-- Nota: Usando NOT VALID para não quebrar dados existentes que estão fora do padrão

-- Garante que patrimônio tenha 6 dígitos se não for nulo
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS check_patrimony_format;
ALTER TABLE public.profiles ADD CONSTRAINT check_patrimony_format 
    CHECK (patrimony IS NULL OR patrimony ~ '^\d{6}$') NOT VALID;

-- Garante que telefone tenha o formato esperado (27) xxxxx-xxxx
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS check_phone_format;
ALTER TABLE public.profiles ADD CONSTRAINT check_phone_format 
    CHECK (phone IS NULL OR phone = '' OR phone ~ '^\(27\) \d{5}-\d{4}$') NOT VALID;

-- Garante que nome completo tenha pelo menos duas palavras (se informado)
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS check_full_name_format;
ALTER TABLE public.profiles ADD CONSTRAINT check_full_name_format 
    CHECK (full_name IS NULL OR full_name = '' OR (trim(full_name) ~ '^[^\s]+\s+[^\s].*')) NOT VALID;

-- 3. Função para logar erros facilmente via RPC
CREATE OR REPLACE FUNCTION public.log_profile_error(p_user_id UUID, p_error TEXT, p_payload JSONB)
RETURNS VOID AS $$
BEGIN
    INSERT INTO public.profile_save_logs (user_id, error_message, payload)
    VALUES (p_user_id, p_error, p_payload);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.log_profile_error TO authenticated;
