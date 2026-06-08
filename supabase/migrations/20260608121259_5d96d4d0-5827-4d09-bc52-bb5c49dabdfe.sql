-- Idempotência: previne duplicação de relatos e chamados por cliques repetidos

-- 1) system_issue_reports
ALTER TABLE public.system_issue_reports
  ADD COLUMN IF NOT EXISTS client_request_id uuid;

CREATE UNIQUE INDEX IF NOT EXISTS system_issue_reports_user_request_uidx
  ON public.system_issue_reports(reporter_user_id, client_request_id)
  WHERE client_request_id IS NOT NULL;

-- 2) tickets
ALTER TABLE public.tickets
  ADD COLUMN IF NOT EXISTS client_request_id uuid;

CREATE UNIQUE INDEX IF NOT EXISTS tickets_user_request_uidx
  ON public.tickets(user_id, client_request_id)
  WHERE client_request_id IS NOT NULL;

-- 3) Atualiza RPC para aceitar p_client_request_id e ser idempotente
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
    v_attempt int := 0;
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

    -- Idempotência: se já existe chamado deste usuário com mesmo client_request_id, retorna-o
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

    LOOP
        v_attempt := v_attempt + 1;
        v_ticket_number := 'CH-' || lpad(floor(random() * 1000000)::text, 6, '0');
        EXIT WHEN NOT EXISTS (SELECT 1 FROM public.tickets WHERE ticket_number = v_ticket_number);
        IF v_attempt >= 10 THEN
            v_ticket_number := 'CH-' || to_char(now(), 'YYMMDDHH24MISS') || '-' || substr(gen_random_uuid()::text, 1, 4);
            EXIT;
        END IF;
    END LOOP;

    INSERT INTO public.tickets (
        title, description, category_id, subcategory_id,
        priority, urgency, impact, user_id, opened_by_id,
        status, ticket_number, location, tried_solutions,
        requester_full_name, requester_job_title, requester_phone,
        client_request_id
    ) VALUES (
        p_title, p_description, p_category_id, p_subcategory_id,
        p_urgency::public.ticket_priority,
        p_urgency::public.ticket_urgency,
        p_impact::public.ticket_impact,
        p_user_id, v_effective_user_id,
        'novo'::public.ticket_status, v_ticket_number, p_location, p_tried_solutions,
        p_requester_full_name, p_requester_job_title, p_requester_phone,
        p_client_request_id
    )
    RETURNING id INTO v_ticket_id;

    RETURN jsonb_build_object('id', v_ticket_id, 'ticket_number', v_ticket_number);
EXCEPTION WHEN unique_violation THEN
    -- Race: outro request criou simultaneamente; retornar o existente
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