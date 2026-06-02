CREATE OR REPLACE FUNCTION public.handle_comment_notification()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_user_email text;
    v_user_name text;
    v_ticket_title text;
    v_ticket_number text;
    v_ticket_owner_id uuid;
    v_subject text;
    v_body text;
BEGIN
    SELECT title, ticket_number, user_id
      INTO v_ticket_title, v_ticket_number, v_ticket_owner_id
    FROM public.tickets WHERE id = NEW.ticket_id;

    IF (NEW.author_id IS DISTINCT FROM v_ticket_owner_id) THEN
        SELECT email, COALESCE(full_name, display_name, email) INTO v_user_email, v_user_name
        FROM public.profiles WHERE id = v_ticket_owner_id;

        IF v_user_email IS NOT NULL THEN
            v_subject := 'Nova resposta no chamado - ' || v_ticket_number;
            v_body := '<div style="font-family: sans-serif;"><p>Olá, ' || COALESCE(v_user_name, 'Usuário') || '.</p>' ||
                      '<p>Seu chamado recebeu uma nova atualização.</p>' ||
                      '<p><b>Número:</b> ' || v_ticket_number || '<br><b>Título:</b> ' || v_ticket_title || '</p>' ||
                      '<p>Acesse o sistema para visualizar os detalhes.</p>' ||
                      '<p style="margin-top: 20px; font-size: 12px; color: #666;">FACOM F de Almeida Construções LTDA</p></div>';

            PERFORM public.enqueue_email(
                jsonb_build_object(
                    'to', v_user_email,
                    'subject', v_subject,
                    'html', v_body,
                    'context', 'ticket_commented',
                    'related_ticket_id', NEW.ticket_id,
                    'related_user_id', v_ticket_owner_id
                )
            );
        END IF;
    END IF;

    RETURN NEW;
END;
$function$;