-- Remover gatilhos e funções antigas para evitar conflitos
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP TRIGGER IF EXISTS on_auth_user_created_profile ON auth.users;
DROP FUNCTION IF EXISTS public.handle_new_user();
DROP FUNCTION IF EXISTS public.handle_new_user_profile();

-- Criar nova função consolidada para gerenciar novos usuários
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
    default_role public.app_role;
    target_role TEXT;
BEGIN
    -- Determinar o papel (role)
    target_role := COALESCE(NEW.raw_user_meta_data->>'role', 'solicitante');
    
    -- Validar se o papel existe no enum, senão usa solicitante
    BEGIN
        default_role := target_role::public.app_role;
    EXCEPTION WHEN OTHERS THEN
        default_role := 'solicitante'::public.app_role;
    END;

    -- Inserir ou atualizar perfil
    INSERT INTO public.profiles (
        id, 
        email, 
        full_name, 
        phone, 
        status, 
        is_active,
        email_confirmed, 
        updated_at
    )
    VALUES (
        NEW.id, 
        NEW.email, 
        COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', NEW.email), 
        NEW.raw_user_meta_data->>'phone', 
        'pending', 
        true,
        false, 
        now()
    )
    ON CONFLICT (id) DO UPDATE SET
        email = EXCLUDED.email,
        full_name = COALESCE(EXCLUDED.full_name, profiles.full_name),
        phone = COALESCE(EXCLUDED.phone, profiles.phone),
        updated_at = now();

    -- Inserir papel (role)
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, default_role)
    ON CONFLICT (user_id, role) DO NOTHING;

    -- Registrar auditoria
    INSERT INTO public.user_audit_logs (user_id, action, description)
    VALUES (NEW.id, 'user_created', 'Usuário criado no sistema via gatilho de autenticação.');

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Criar o novo gatilho único
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
