ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS last_recovery_request_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS recovery_requests_this_month INTEGER DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS recovery_month_index INTEGER DEFAULT EXTRACT(MONTH FROM CURRENT_DATE);

CREATE OR REPLACE FUNCTION public.check_recovery_quota(user_email TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    user_record RECORD;
    current_month INTEGER := EXTRACT(MONTH FROM CURRENT_DATE);
    can_proceed BOOLEAN := TRUE;
    error_msg TEXT := '';
BEGIN
    SELECT id, last_recovery_request_at, recovery_requests_this_month, recovery_month_index 
    INTO user_record 
    FROM public.profiles 
    WHERE email = user_email;

    IF user_record.id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Usuário não encontrado');
    END IF;

    -- Reset monthly counter if month changed
    IF user_record.recovery_month_index IS NULL OR user_record.recovery_month_index != current_month THEN
        UPDATE public.profiles 
        SET recovery_requests_this_month = 0, recovery_month_index = current_month 
        WHERE id = user_record.id;
        user_record.recovery_requests_this_month := 0;
    END IF;

    -- Check daily limit (1 per day)
    IF user_record.last_recovery_request_at IS NOT NULL AND 
       user_record.last_recovery_request_at >= (CURRENT_TIMESTAMP - INTERVAL '1 day') THEN
        can_proceed := FALSE;
        error_msg := 'Você já solicitou um código hoje. Limite de 1 por dia.';
    END IF;

    -- Check monthly limit (2 per month)
    IF can_proceed AND user_record.recovery_requests_this_month >= 2 THEN
        can_proceed := FALSE;
        error_msg := 'Você atingiu o limite de 2 solicitações de código por mês.';
    END IF;

    IF can_proceed THEN
        RETURN jsonb_build_object('success', true);
    ELSE
        RETURN jsonb_build_object('success', false, 'error', error_msg);
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.increment_recovery_quota(user_email TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    UPDATE public.profiles 
    SET last_recovery_request_at = CURRENT_TIMESTAMP,
        recovery_requests_this_month = recovery_requests_this_month + 1,
        recovery_month_index = EXTRACT(MONTH FROM CURRENT_DATE)
    WHERE email = user_email;
END;
$$;

GRANT EXECUTE ON FUNCTION public.check_recovery_quota(TEXT) TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.increment_recovery_quota(TEXT) TO authenticated, anon;