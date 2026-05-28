CREATE OR REPLACE FUNCTION public.handle_ticket_notification()
RETURNS TRIGGER AS $$
DECLARE
    v_user_email text;
    v_user_name text;
    v_tech_email text;
    v_tech_name text;
    v_subject text;
    v_body text;
BEGIN
    -- Get user details (requester)
    SELECT email, display_name INTO v_user_email, v_user_name 
    FROM public.profiles WHERE id = NEW.user_id;

    -- Case 1: NEW TICKET
    IF (TG_OP = 'INSERT') THEN
        v_subject := 'Novo chamado aberto - ' || NEW.ticket_number;
        v_body := '<div style="font-family: sans-serif;"><p>Olá, ' || COALESCE(v_user_name, 'Usuário') || '.</p>' ||
                  '<p>Seu chamado foi aberto com sucesso.</p>' ||
                  '<p><b>Número:</b> ' || NEW.ticket_number || '<br><b>Título:</b> ' || NEW.title || '<br><b>Status:</b> Novo</p>' ||
                  '<p>A equipe de TI acompanhará sua solicitação.</p>' ||
                  '<p style="margin-top: 20px; font-size: 12px; color: #666;">FACOM F de Almeida Construções LTDA</p></div>';
        
        PERFORM public.enqueue_email(
            jsonb_build_object(
                'to', v_user_email,
                'subject', v_subject,
                'html', v_body,
                'context', 'ticket_created',
                'related_ticket_id', NEW.id,
                'related_user_id', NEW.user_id
            )
        );
    END IF;

    -- Case 2: ASSIGNED
    IF (TG_OP = 'UPDATE' AND NEW.assigned_to IS NOT NULL AND (OLD.assigned_to IS NULL OR OLD.assigned_to != NEW.assigned_to)) THEN
        SELECT email, display_name INTO v_tech_email, v_tech_name 
        FROM public.profiles WHERE id = NEW.assigned_to;

        IF v_tech_email IS NOT NULL THEN
            v_subject := 'Chamado atribuído - ' || NEW.ticket_number;
            v_body := '<div style="font-family: sans-serif;"><p>Olá, ' || COALESCE(v_tech_name, 'Técnico') || '.</p>' ||
                      '<p>Um chamado foi atribuído para você.</p>' ||
                      '<p><b>Número:</b> ' || NEW.ticket_number || '<br><b>Título:</b> ' || NEW.title || '<br><b>Prioridade:</b> ' || COALESCE(NEW.priority, 'Normal') || '</p>' ||
                      '<p style="margin-top: 20px; font-size: 12px; color: #666;">FACOM F de Almeida Construções LTDA</p></div>';
            
            PERFORM public.enqueue_email(
                jsonb_build_object(
                    'to', v_tech_email,
                    'subject', v_subject,
                    'html', v_body,
                    'context', 'ticket_assigned',
                    'related_ticket_id', NEW.id,
                    'related_user_id', NEW.assigned_to
                )
            );
        END IF;
    END IF;

    -- Case 3: RESOLVED
    IF (TG_OP = 'UPDATE' AND NEW.status = 'resolved' AND OLD.status != 'resolved') THEN
        v_subject := 'Chamado resolvido - ' || NEW.ticket_number;
        v_body := '<div style="font-family: sans-serif;"><p>Olá, ' || COALESCE(v_user_name, 'Usuário') || '.</p>' ||
                  '<p>Seu chamado foi marcado como resolvido.</p>' ||
                  '<p><b>Número:</b> ' || NEW.ticket_number || '<br><b>Título:</b> ' || NEW.title || '</p>' ||
                  '<p>Caso o problema continue, acesse o sistema e solicite reabertura.</p>' ||
                  '<p style="margin-top: 20px; font-size: 12px; color: #666;">FACOM F de Almeida Construções LTDA</p></div>';
        
        PERFORM public.enqueue_email(
            jsonb_build_object(
                'to', v_user_email,
                'subject', v_subject,
                'html', v_body,
                'context', 'ticket_resolved',
                'related_ticket_id', NEW.id,
                'related_user_id', NEW.user_id
            )
        );
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.handle_comment_notification()
RETURNS TRIGGER AS $$
DECLARE
    v_user_email text;
    v_user_name text;
    v_ticket_title text;
    v_ticket_number text;
    v_ticket_owner_id uuid;
    v_subject text;
    v_body text;
BEGIN
    SELECT title, ticket_number, user_id INTO v_ticket_title, v_ticket_number, v_ticket_owner_id FROM public.tickets WHERE id = NEW.ticket_id;
    
    -- If comment is not from the owner, notify the owner
    IF (NEW.user_id != v_ticket_owner_id) THEN
        SELECT email, display_name INTO v_user_email, v_user_name 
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
$$ LANGUAGE plpgsql SECURITY DEFINER;
