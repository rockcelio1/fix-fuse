
-- =========================================================================
-- 1) Comentários: e-mail (já existia) + notificação no sino para o dono
-- =========================================================================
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

    -- Só notificar o dono quando o comentário vier de outra pessoa
    IF (NEW.author_id IS DISTINCT FROM v_ticket_owner_id) THEN
        SELECT email, COALESCE(full_name, email)
          INTO v_user_email, v_user_name
        FROM public.profiles WHERE id = v_ticket_owner_id;

        IF v_user_email IS NOT NULL THEN
            v_subject := 'Nova resposta no chamado - ' || v_ticket_number;
            v_body := '<div style="font-family: sans-serif;"><p>Olá, ' || COALESCE(v_user_name, 'Usuário') || '.</p>' ||
                      '<p>Seu chamado recebeu uma nova atualização.</p>' ||
                      '<p><b>Número:</b> ' || v_ticket_number || '<br><b>Título:</b> ' || v_ticket_title || '</p>' ||
                      '<p>Acesse o sistema para visualizar os detalhes.</p>' ||
                      '<p style="margin-top: 20px; font-size: 12px; color: #666;">FACOM Service Desk</p></div>';

            BEGIN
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

                INSERT INTO public.ticket_history (ticket_id, actor_id, action, details)
                VALUES (
                    NEW.ticket_id, NEW.author_id, 'notificacao_enviada',
                    jsonb_build_object('canal', 'email', 'evento', 'ticket_commented', 'destinatario', v_user_email)
                );
            EXCEPTION WHEN OTHERS THEN
                INSERT INTO public.ticket_history (ticket_id, actor_id, action, details)
                VALUES (
                    NEW.ticket_id, NEW.author_id, 'notificacao_falhou',
                    jsonb_build_object('canal', 'email', 'evento', 'ticket_commented', 'erro', SQLERRM)
                );
            END;
        END IF;

        -- Sino in-app para o dono do chamado
        BEGIN
            INSERT INTO public.in_app_notifications (user_id, title, content, type_id, related_id)
            VALUES (
                v_ticket_owner_id,
                'Nova resposta no chamado ' || v_ticket_number,
                'Seu chamado "' || v_ticket_title || '" recebeu uma nova resposta.',
                'ticket_commented',
                NEW.ticket_id
            );
        EXCEPTION WHEN OTHERS THEN NULL;
        END;
    END IF;

    RETURN NEW;
END;
$function$;

-- =========================================================================
-- 2) Tickets (INSERT/UPDATE): e-mail + sino para o dono nos eventos chave
-- =========================================================================
CREATE OR REPLACE FUNCTION public.handle_ticket_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_user_email text;
    v_user_name text;
    v_tech_email text;
    v_tech_name text;
    v_subject text;
    v_body text;
BEGIN
    SELECT email, full_name INTO v_user_email, v_user_name
    FROM public.profiles WHERE id = NEW.user_id;

    -- Caso 1: NOVO CHAMADO
    IF (TG_OP = 'INSERT') THEN
        v_subject := 'Novo chamado aberto - ' || NEW.ticket_number;
        v_body := '<div style="font-family: sans-serif;"><p>Olá, ' || COALESCE(v_user_name, 'Usuário') || '.</p>' ||
                  '<p>Seu chamado foi aberto com sucesso.</p>' ||
                  '<p><b>Número:</b> ' || NEW.ticket_number || '<br><b>Título:</b> ' || NEW.title || '<br><b>Status:</b> Novo</p>' ||
                  '<p>A equipe de TI acompanhará sua solicitação.</p>' ||
                  '<p style="margin-top: 20px; font-size: 12px; color: #666;">FACOM Service Desk</p></div>';

        IF v_user_email IS NOT NULL THEN
            PERFORM public.enqueue_email(
                jsonb_build_object(
                    'to', v_user_email, 'subject', v_subject, 'html', v_body,
                    'context', 'ticket_created',
                    'related_ticket_id', NEW.id, 'related_user_id', NEW.user_id
                )
            );
        END IF;

        BEGIN
            INSERT INTO public.in_app_notifications (user_id, title, content, type_id, related_id)
            VALUES (
                NEW.user_id,
                'Chamado ' || NEW.ticket_number || ' aberto',
                'Seu chamado "' || NEW.title || '" foi registrado e está aguardando atendimento.',
                'ticket_created', NEW.id
            );
        EXCEPTION WHEN OTHERS THEN NULL;
        END;
    END IF;

    -- Caso 2: ATRIBUÍDO
    IF (TG_OP = 'UPDATE' AND NEW.assigned_to IS NOT NULL AND (OLD.assigned_to IS NULL OR OLD.assigned_to != NEW.assigned_to)) THEN
        SELECT email, full_name INTO v_tech_email, v_tech_name
        FROM public.profiles WHERE id = NEW.assigned_to;

        IF v_tech_email IS NOT NULL THEN
            v_subject := 'Chamado atribuído - ' || NEW.ticket_number;
            v_body := '<div style="font-family: sans-serif;"><p>Olá, ' || COALESCE(v_tech_name, 'Técnico') || '.</p>' ||
                      '<p>Um chamado foi atribuído para você.</p>' ||
                      '<p><b>Número:</b> ' || NEW.ticket_number || '<br><b>Título:</b> ' || NEW.title || '<br><b>Prioridade:</b> ' || COALESCE(NEW.priority::text, 'Normal') || '</p>' ||
                      '<p style="margin-top: 20px; font-size: 12px; color: #666;">FACOM Service Desk</p></div>';

            PERFORM public.enqueue_email(
                jsonb_build_object(
                    'to', v_tech_email, 'subject', v_subject, 'html', v_body,
                    'context', 'ticket_assigned',
                    'related_ticket_id', NEW.id, 'related_user_id', NEW.assigned_to
                )
            );

            BEGIN
                INSERT INTO public.in_app_notifications (user_id, title, content, type_id, related_id)
                VALUES (
                    NEW.assigned_to,
                    'Chamado ' || NEW.ticket_number || ' atribuído a você',
                    'Você foi designado para atender "' || NEW.title || '".',
                    'ticket_assigned', NEW.id
                );
            EXCEPTION WHEN OTHERS THEN NULL;
            END;
        END IF;
    END IF;

    -- Caso 3: RESOLVIDO / FECHADO
    IF (TG_OP = 'UPDATE' AND NEW.status::text = 'resolvido' AND OLD.status::text != 'resolvido') THEN
        v_subject := 'Chamado resolvido - ' || NEW.ticket_number;
        v_body := '<div style="font-family: sans-serif;"><p>Olá, ' || COALESCE(v_user_name, 'Usuário') || '.</p>' ||
                  '<p>Seu chamado foi marcado como resolvido.</p>' ||
                  '<p><b>Número:</b> ' || NEW.ticket_number || '<br><b>Título:</b> ' || NEW.title || '</p>' ||
                  '<p>Por favor, acesse o sistema para avaliar o atendimento. Caso o problema continue, solicite a reabertura.</p>' ||
                  '<p style="margin-top: 20px; font-size: 12px; color: #666;">FACOM Service Desk</p></div>';

        IF v_user_email IS NOT NULL THEN
            PERFORM public.enqueue_email(
                jsonb_build_object(
                    'to', v_user_email, 'subject', v_subject, 'html', v_body,
                    'context', 'ticket_resolved',
                    'related_ticket_id', NEW.id, 'related_user_id', NEW.user_id
                )
            );
        END IF;

        BEGIN
            INSERT INTO public.in_app_notifications (user_id, title, content, type_id, related_id)
            VALUES (
                NEW.user_id,
                'Chamado ' || NEW.ticket_number || ' resolvido — avalie o atendimento',
                'O chamado "' || NEW.title || '" foi finalizado. Sua avaliação é obrigatória.',
                'ticket_resolved', NEW.id
            );
        EXCEPTION WHEN OTHERS THEN NULL;
        END;
    END IF;

    RETURN NEW;
END;
$function$;

-- =========================================================================
-- 3) Avaliação do usuário: e-mail + sino para o técnico e admins
-- =========================================================================
CREATE OR REPLACE FUNCTION public.handle_ticket_evaluation_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_ticket public.tickets%ROWTYPE;
    v_user_name text;
    v_tech_email text;
    v_tech_name text;
    v_subject text;
    v_body text;
    v_classification_label text;
BEGIN
    SELECT * INTO v_ticket FROM public.tickets WHERE id = NEW.ticket_id;
    IF v_ticket.id IS NULL THEN RETURN NEW; END IF;

    SELECT COALESCE(full_name, email) INTO v_user_name
    FROM public.profiles WHERE id = NEW.user_id;

    v_classification_label := CASE NEW.classification
        WHEN 'pessimo' THEN 'Péssimo'
        WHEN 'ruim' THEN 'Ruim'
        WHEN 'regular' THEN 'Regular'
        WHEN 'bom' THEN 'Bom'
        WHEN 'otimo' THEN 'Ótimo'
        ELSE NEW.classification
    END;

    v_subject := 'Avaliação recebida - chamado ' || COALESCE(v_ticket.ticket_number, v_ticket.id::text);
    v_body := '<div style="font-family: sans-serif;">' ||
              '<p>Uma nova avaliação foi registrada.</p>' ||
              '<p><b>Chamado:</b> ' || COALESCE(v_ticket.ticket_number, v_ticket.id::text) ||
              '<br><b>Título:</b> ' || v_ticket.title ||
              '<br><b>Avaliado por:</b> ' || COALESCE(v_user_name, 'Usuário') ||
              '<br><b>Nota:</b> ' || NEW.rating || '/5 (' || v_classification_label || ')' ||
              '<br><b>Resolvido na visão do usuário:</b> ' || CASE WHEN NEW.is_resolved THEN 'Sim' ELSE 'Não' END ||
              '</p>' ||
              CASE WHEN COALESCE(NEW.feedback_text,'') <> '' THEN
                   '<p><b>Comentário:</b><br>' || NEW.feedback_text || '</p>' ELSE '' END ||
              CASE WHEN COALESCE(NEW.pending_reason,'') <> '' THEN
                   '<p><b>Pendência relatada:</b><br>' || NEW.pending_reason || '</p>' ELSE '' END ||
              '<p style="margin-top: 20px; font-size: 12px; color: #666;">FACOM Service Desk</p></div>';

    -- E-mail e sino para o técnico responsável
    IF v_ticket.assigned_to IS NOT NULL THEN
        SELECT email, COALESCE(full_name, email) INTO v_tech_email, v_tech_name
        FROM public.profiles WHERE id = v_ticket.assigned_to;

        IF v_tech_email IS NOT NULL THEN
            PERFORM public.enqueue_email(
                jsonb_build_object(
                    'to', v_tech_email, 'subject', v_subject, 'html', v_body,
                    'context', 'ticket_evaluated',
                    'related_ticket_id', v_ticket.id, 'related_user_id', v_ticket.assigned_to
                )
            );
        END IF;

        BEGIN
            INSERT INTO public.in_app_notifications (user_id, title, content, type_id, related_id)
            VALUES (
                v_ticket.assigned_to,
                'Avaliação recebida no chamado ' || COALESCE(v_ticket.ticket_number, v_ticket.id::text),
                COALESCE(v_user_name, 'Usuário') || ' avaliou seu atendimento: ' || NEW.rating || '/5 (' || v_classification_label || ').',
                'ticket_evaluated', v_ticket.id
            );
        EXCEPTION WHEN OTHERS THEN NULL;
        END;
    END IF;

    -- Notificação master + sino para administradores (já dispara e-mail via fila do queue admin)
    PERFORM public.create_admin_notification(
        p_type      => 'ticket_evaluated',
        p_title     => 'Avaliação no chamado #' || COALESCE(v_ticket.ticket_number, v_ticket.id::text),
        p_body      => COALESCE(v_user_name, 'Usuário') || ' avaliou o chamado "' || v_ticket.title ||
                       '" com nota ' || NEW.rating || '/5 (' || v_classification_label || ').',
        p_event_key => 'ticket_evaluated:' || NEW.id::text,
        p_ticket_id => v_ticket.id,
        p_priority  => CASE WHEN NEW.rating <= 2 OR NOT NEW.is_resolved THEN 'high' ELSE 'normal' END,
        p_link      => '/tickets/' || v_ticket.id::text,
        p_metadata  => jsonb_build_object(
            'evaluation_id', NEW.id,
            'rating', NEW.rating,
            'classification', NEW.classification,
            'is_resolved', NEW.is_resolved,
            'evaluator_id', NEW.user_id,
            'evaluator_name', v_user_name
        )
    );

    RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS tr_evaluation_notification ON public.ticket_evaluations;
CREATE TRIGGER tr_evaluation_notification
AFTER INSERT OR UPDATE ON public.ticket_evaluations
FOR EACH ROW EXECUTE FUNCTION public.handle_ticket_evaluation_notification();
