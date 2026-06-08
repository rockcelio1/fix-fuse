CREATE OR REPLACE FUNCTION public.create_ticket_with_notification(
    p_title text, p_description text, p_category_id uuid, p_subcategory_id uuid,
    p_urgency text, p_impact text, p_user_id uuid,
    p_location text DEFAULT NULL, p_tried_solutions text DEFAULT NULL,
    p_requester_full_name text DEFAULT NULL, p_requester_job_title text DEFAULT NULL,
    p_requester_phone text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
    v_ticket_id uuid;
    v_ticket_number text;
    v_attempt int := 0;
    v_effective_user_id uuid := auth.uid();
BEGIN
    IF v_effective_user_id IS NULL THEN
        RAISE EXCEPTION 'Usuário não autenticado.';
    END IF;

    IF p_user_id IS DISTINCT FROM v_effective_user_id AND NOT public.is_admin(v_effective_user_id) THEN
        RAISE EXCEPTION 'Não é permitido abrir chamado para outro usuário.';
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
        requester_full_name, requester_job_title, requester_phone
    ) VALUES (
        p_title, p_description, p_category_id, p_subcategory_id,
        p_urgency::public.ticket_priority,
        p_urgency::public.ticket_urgency,
        p_impact::public.ticket_impact,
        p_user_id, v_effective_user_id,
        'novo'::public.ticket_status, v_ticket_number, p_location, p_tried_solutions,
        p_requester_full_name, p_requester_job_title, p_requester_phone
    )
    RETURNING id INTO v_ticket_id;

    RETURN jsonb_build_object('id', v_ticket_id, 'ticket_number', v_ticket_number);
END;
$function$;