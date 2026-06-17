
-- 1) Nova sequência dedicada ao formato CH-NNNNNN, começando em 1
CREATE SEQUENCE IF NOT EXISTS public.tickets_ch_seq
  START WITH 1
  INCREMENT BY 1
  MINVALUE 1
  NO CYCLE;

-- Garantir reinício em 1 (não afeta chamados antigos)
ALTER SEQUENCE public.tickets_ch_seq RESTART WITH 1;

GRANT USAGE, SELECT ON SEQUENCE public.tickets_ch_seq TO authenticated, service_role;

-- 2) Atualiza o gatilho para gerar números sequenciais CH-NNNNNN
CREATE OR REPLACE FUNCTION public.generate_ticket_number()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
  v_next BIGINT;
  v_candidate TEXT;
  v_attempts INT := 0;
BEGIN
  IF NEW.ticket_number IS NULL OR NEW.ticket_number = '' THEN
    LOOP
      v_next := nextval('public.tickets_ch_seq');
      v_candidate := 'CH-' || lpad(v_next::text, 6, '0');
      -- Evita colisão com números antigos (formato aleatório anterior)
      EXIT WHEN NOT EXISTS (SELECT 1 FROM public.tickets WHERE ticket_number = v_candidate);
      v_attempts := v_attempts + 1;
      IF v_attempts > 1000 THEN
        RAISE EXCEPTION 'Não foi possível gerar número de chamado único após 1000 tentativas';
      END IF;
    END LOOP;
    NEW.ticket_number := v_candidate;
  END IF;
  RETURN NEW;
END;
$function$;

-- 3) Atualiza a RPC para delegar a numeração ao gatilho (sequencial)
CREATE OR REPLACE FUNCTION public.create_ticket_with_notification(
  p_title text,
  p_description text,
  p_category_id uuid,
  p_subcategory_id uuid,
  p_urgency text,
  p_impact text,
  p_user_id uuid,
  p_location text DEFAULT NULL::text,
  p_tried_solutions text DEFAULT NULL::text,
  p_requester_full_name text DEFAULT NULL::text,
  p_requester_job_title text DEFAULT NULL::text,
  p_requester_phone text DEFAULT NULL::text,
  p_client_request_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_ticket_id uuid;
    v_ticket_number text;
    v_effective_user_id uuid := auth.uid();
    v_existing_id uuid;
    v_existing_number text;
BEGIN
    IF v_effective_user_id IS NULL THEN
        RAISE EXCEPTION 'Usuário não autenticado.';
    END IF;

    IF p_user_id IS DISTINCT FROM v_effective_user_id AND NOT public.is_admin(v_effective_user_id) THEN
        RAISE EXCEPTION 'Não é permitido abrir chamado para outro usuário.';
    END IF;

    -- Idempotência por client_request_id
    IF p_client_request_id IS NOT NULL THEN
        SELECT id, ticket_number
          INTO v_existing_id, v_existing_number
          FROM public.tickets
         WHERE user_id = p_user_id
           AND client_request_id = p_client_request_id
         LIMIT 1;

        IF v_existing_id IS NOT NULL THEN
            RETURN jsonb_build_object('id', v_existing_id, 'ticket_number', v_existing_number, 'deduplicated', true);
        END IF;
    END IF;

    -- Numeração sequencial gerada pelo gatilho (BEFORE INSERT)
    INSERT INTO public.tickets (
        title, description, category_id, subcategory_id,
        priority, urgency, impact, user_id, opened_by_id,
        status, location, tried_solutions,
        requester_full_name, requester_job_title, requester_phone,
        client_request_id
    ) VALUES (
        p_title, p_description, p_category_id, p_subcategory_id,
        p_urgency::public.ticket_priority,
        p_urgency::public.ticket_urgency,
        p_impact::public.ticket_impact,
        p_user_id, v_effective_user_id,
        'novo'::public.ticket_status, p_location, p_tried_solutions,
        p_requester_full_name, p_requester_job_title, p_requester_phone,
        p_client_request_id
    )
    RETURNING id, ticket_number INTO v_ticket_id, v_ticket_number;

    RETURN jsonb_build_object('id', v_ticket_id, 'ticket_number', v_ticket_number);
EXCEPTION WHEN unique_violation THEN
    IF p_client_request_id IS NOT NULL THEN
        SELECT id, ticket_number
          INTO v_existing_id, v_existing_number
          FROM public.tickets
         WHERE user_id = p_user_id
           AND client_request_id = p_client_request_id
         LIMIT 1;
        IF v_existing_id IS NOT NULL THEN
            RETURN jsonb_build_object('id', v_existing_id, 'ticket_number', v_existing_number, 'deduplicated', true);
        END IF;
    END IF;
    RAISE;
END;
$function$;
