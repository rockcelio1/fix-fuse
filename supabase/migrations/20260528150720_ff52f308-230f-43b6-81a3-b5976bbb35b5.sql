-- Garantir que o usuário com este e-mail tenha o papel de administrador
DO $$
DECLARE
    target_user_id UUID;
BEGIN
    SELECT id INTO target_user_id FROM auth.users WHERE email = 'cpd@facom.com.br';
    
    IF target_user_id IS NOT NULL THEN
        -- Remove papéis antigos para evitar duplicidade se não houver constraint unique
        DELETE FROM public.user_roles WHERE user_id = target_user_id;
        
        -- Insere o papel para administrador
        INSERT INTO public.user_roles (user_id, role)
        VALUES (target_user_id, 'administrador');
        
        -- Garante que o perfil esteja completo
        IF EXISTS (SELECT 1 FROM public.profiles WHERE id = target_user_id) THEN
            UPDATE public.profiles SET 
                full_name = 'Administrador CPD',
                job_title = 'Administrador de Rede'
            WHERE id = target_user_id;
        ELSE
            INSERT INTO public.profiles (id, email, full_name, job_title)
            VALUES (target_user_id, 'cpd@facom.com.br', 'Administrador CPD', 'Administrador de Rede');
        END IF;
    END IF;
END $$;

-- Atualizar a função de verificação de admin para considerar o e-mail específico também
CREATE OR REPLACE FUNCTION public.is_admin_user()
RETURNS BOOLEAN AS $$
DECLARE
    current_email TEXT;
BEGIN
    -- Busca o e-mail do usuário autenticado
    SELECT email INTO current_email FROM auth.users WHERE id = auth.uid();
    
    -- Se for o e-mail master ou tiver o papel no banco, é admin
    RETURN (current_email = 'cpd@facom.com.br') OR EXISTS (
        SELECT 1 FROM public.user_roles 
        WHERE user_id = auth.uid() 
        AND role IN ('admin', 'administrador', 'coordenador')
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
