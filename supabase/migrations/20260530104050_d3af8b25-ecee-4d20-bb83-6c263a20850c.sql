-- Primeiro, identificamos o provedor SSO existente
DO $$
DECLARE
    v_provider_id UUID;
BEGIN
    -- Busca o ID do provedor SSO
    SELECT id INTO v_provider_id FROM auth.sso_providers LIMIT 1;

    IF v_provider_id IS NOT NULL THEN
        -- Insere o domínio facom.com.br se não existir
        IF NOT EXISTS (SELECT 1 FROM auth.sso_domains WHERE domain = 'facom.com.br') THEN
            INSERT INTO auth.sso_domains (id, sso_provider_id, domain, created_at, updated_at)
            VALUES (gen_random_uuid(), v_provider_id, 'facom.com.br', now(), now());
        END IF;
    END IF;
END $$;
