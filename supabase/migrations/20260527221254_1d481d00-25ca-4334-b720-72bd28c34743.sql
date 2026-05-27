-- Adiciona coluna force_password_change à tabela profiles
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS force_password_change BOOLEAN DEFAULT FALSE;

-- Garante que todos os usuários existentes tenham esse campo como false por padrão
UPDATE public.profiles SET force_password_change = FALSE WHERE force_password_change IS NULL;

-- Criar uma função para exportar participantes para perfis/usuários
CREATE OR REPLACE FUNCTION public.export_participants_to_users(default_password_hash TEXT)
RETURNS JSONB AS $$
DECLARE
    participant_record RECORD;
    new_user_id UUID;
    imported_count INTEGER := 0;
    skipped_count INTEGER := 0;
BEGIN
    -- Esta função supõe que a criação do usuário no Auth seja feita via Edge Function
    -- Mas aqui podemos preparar os perfis.
    -- No entanto, usuários Auth precisam ser criados via admin.createUser.
    -- Portanto, a lógica principal ficará na Edge Function.
    
    RETURN jsonb_build_object('status', 'ready_for_edge_function');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
