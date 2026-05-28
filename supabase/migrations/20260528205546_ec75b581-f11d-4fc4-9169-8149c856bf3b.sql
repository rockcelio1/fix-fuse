CREATE OR REPLACE FUNCTION public.handle_new_user() 
RETURNS trigger AS $$
DECLARE
    default_role public.app_role := 'solicitante';
    user_full_name TEXT;
    user_provider TEXT;
BEGIN
    -- Determine provider
    IF (new.raw_app_metadata->>'provider' = 'sso') THEN
        user_provider := 'sso_saml';
        
        -- Enforce domain restriction for SSO
        IF NOT (new.email LIKE '%@facom.com.br') THEN
            RAISE EXCEPTION 'Acesso permitido apenas para contas corporativas FACOM.';
        END IF;
    ELSE
        user_provider := 'password';
    END IF;

    user_full_name := COALESCE(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', new.email);

    -- Create or update profile
    INSERT INTO public.profiles (
        id, 
        email, 
        full_name, 
        is_active, 
        status,
        email_confirmed, 
        provider,
        updated_at
    )
    VALUES (
        new.id, 
        new.email, 
        user_full_name, 
        true, 
        'active',
        true, 
        user_provider,
        now()
    )
    ON CONFLICT (id) DO UPDATE SET
        email = EXCLUDED.email,
        full_name = COALESCE(EXCLUDED.full_name, profiles.full_name),
        provider = COALESCE(EXCLUDED.provider, profiles.provider),
        status = 'active',
        is_active = true,
        updated_at = now();

    -- Create role entry if it doesn't exist
    INSERT INTO public.user_roles (user_id, role)
    VALUES (new.id, default_role)
    ON CONFLICT (user_id, role) DO NOTHING;

    RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
