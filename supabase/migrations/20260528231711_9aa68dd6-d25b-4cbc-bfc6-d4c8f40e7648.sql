-- 1. Ensure email_send_logs table is correctly structured
DROP TABLE IF EXISTS public.email_send_logs CASCADE;

CREATE TABLE public.email_send_logs (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    email_to TEXT NOT NULL,
    subject TEXT NOT NULL,
    provider TEXT NOT NULL DEFAULT 'lovable_emails',
    status TEXT NOT NULL DEFAULT 'pending', -- pending, sent, failed
    context TEXT,
    error_message TEXT,
    related_user_id UUID,
    related_ticket_id UUID,
    sent_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON public.email_send_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.email_send_logs TO anon;
GRANT ALL ON public.email_send_logs TO service_role;

ALTER TABLE public.email_send_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view all logs" 
ON public.email_send_logs 
FOR SELECT 
USING (
    EXISTS (
        SELECT 1 FROM public.profiles 
        WHERE profiles.id = auth.uid() 
        AND (profiles.role IN ('admin', 'administrador', 'administrator') OR profiles.email = 'cpd@facom.com.br')
    )
);

CREATE POLICY "Users can view their own logs"
ON public.email_send_logs
FOR SELECT
USING (
    auth.uid() = related_user_id 
    OR email_to = (SELECT email FROM auth.users WHERE id = auth.uid())
);

-- 2. Ensure email_verification_codes table
CREATE TABLE IF NOT EXISTS public.email_verification_codes (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    used BOOLEAN DEFAULT false,
    used_at TIMESTAMP WITH TIME ZONE,
    attempts INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- 3. Create helper for Welcome Email
CREATE OR REPLACE FUNCTION public.send_welcome_email(p_user_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_email text;
    v_name text;
BEGIN
    SELECT email, display_name INTO v_email, v_name 
    FROM public.profiles WHERE id = p_user_id;

    IF v_email IS NOT NULL THEN
        PERFORM public.enqueue_email(
            jsonb_build_object(
                'to', v_email,
                'subject', 'Bem-vindo ao FACOM Service Desk',
                'html', '<div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 10px;">' ||
                        '<p>Olá, ' || COALESCE(v_name, 'Usuário') || '.</p>' ||
                        '<p>Seu cadastro foi confirmado com sucesso.</p>' ||
                        '<p>Agora você já pode acessar o FACOM Service Desk para abrir chamados, acompanhar atendimentos e consultar a base de conhecimento.</p>' ||
                        '<p>Acesse o sistema e utilize seu e-mail e senha cadastrados.</p>' ||
                        '<p style="margin-top: 40px; font-size: 12px; color: #666; border-top: 1px solid #eee; padding-top: 20px;">' ||
                        'FACOM F de Almeida Construções LTDA' ||
                        '</p></div>',
                'context', 'welcome_email',
                'related_user_id', p_user_id
            )
        );
    END IF;
END;
$$;

-- 4. Re-setup Triggers for Ticket Notifications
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
    -- Get user details
    SELECT email, display_name INTO v_user_email, v_user_name 
    FROM public.profiles WHERE id = NEW.created_by;

    -- Case 1: NEW TICKET
    IF (TG_OP = 'INSERT') THEN
        v_subject := 'Novo chamado aberto - ' || NEW.id;
        v_body := '<div style="font-family: sans-serif;"><p>Olá, ' || COALESCE(v_user_name, 'Usuário') || '.</p>' ||
                  '<p>Seu chamado foi aberto com sucesso.</p>' ||
                  '<p><b>Número:</b> ' || NEW.id || '<br><b>Título:</b> ' || NEW.title || '<br><b>Status:</b> Novo</p>' ||
                  '<p>A equipe de TI acompanhará sua solicitação.</p>' ||
                  '<p style="margin-top: 20px; font-size: 12px; color: #666;">FACOM F de Almeida Construções LTDA</p></div>';
        
        PERFORM public.enqueue_email(
            jsonb_build_object(
                'to', v_user_email,
                'subject', v_subject,
                'html', v_body,
                'context', 'ticket_created',
                'related_ticket_id', NEW.id,
                'related_user_id', NEW.created_by
            )
        );
    END IF;

    -- Case 2: ASSIGNED
    IF (TG_OP = 'UPDATE' AND NEW.assigned_to IS NOT NULL AND (OLD.assigned_to IS NULL OR OLD.assigned_to != NEW.assigned_to)) THEN
        SELECT email, display_name INTO v_tech_email, v_tech_name 
        FROM public.profiles WHERE id = NEW.assigned_to;

        IF v_tech_email IS NOT NULL THEN
            v_subject := 'Chamado atribuído - ' || NEW.id;
            v_body := '<div style="font-family: sans-serif;"><p>Olá, ' || COALESCE(v_tech_name, 'Técnico') || '.</p>' ||
                      '<p>Um chamado foi atribuído para você.</p>' ||
                      '<p><b>Número:</b> ' || NEW.id || '<br><b>Título:</b> ' || NEW.title || '<br><b>Prioridade:</b> ' || COALESCE(NEW.priority, 'Normal') || '</p>' ||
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
        v_subject := 'Chamado resolvido - ' || NEW.id;
        v_body := '<div style="font-family: sans-serif;"><p>Olá, ' || COALESCE(v_user_name, 'Usuário') || '.</p>' ||
                  '<p>Seu chamado foi marcado como resolvido.</p>' ||
                  '<p><b>Número:</b> ' || NEW.id || '<br><b>Título:</b> ' || NEW.title || '</p>' ||
                  '<p>Caso o problema continue, acesse o sistema e solicite reabertura.</p>' ||
                  '<p style="margin-top: 20px; font-size: 12px; color: #666;">FACOM F de Almeida Construções LTDA</p></div>';
        
        PERFORM public.enqueue_email(
            jsonb_build_object(
                'to', v_user_email,
                'subject', v_subject,
                'html', v_body,
                'context', 'ticket_resolved',
                'related_ticket_id', NEW.id,
                'related_user_id', NEW.created_by
            )
        );
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Add trigger to tickets table
DROP TRIGGER IF EXISTS tr_ticket_notification ON public.tickets;
CREATE TRIGGER tr_ticket_notification
AFTER INSERT OR UPDATE ON public.tickets
FOR EACH ROW
EXECUTE FUNCTION public.handle_ticket_notification();

-- 5. Ticket Response notification
CREATE OR REPLACE FUNCTION public.handle_comment_notification()
RETURNS TRIGGER AS $$
DECLARE
    v_user_email text;
    v_user_name text;
    v_ticket_title text;
    v_ticket_creator_id uuid;
    v_subject text;
    v_body text;
BEGIN
    SELECT title, created_by INTO v_ticket_title, v_ticket_creator_id FROM public.tickets WHERE id = NEW.ticket_id;
    
    -- If comment is not from the creator, notify the creator
    IF (NEW.user_id != v_ticket_creator_id) THEN
        SELECT email, display_name INTO v_user_email, v_user_name 
        FROM public.profiles WHERE id = v_ticket_creator_id;

        IF v_user_email IS NOT NULL THEN
            v_subject := 'Nova resposta no chamado - ' || NEW.ticket_id;
            v_body := '<div style="font-family: sans-serif;"><p>Olá, ' || COALESCE(v_user_name, 'Usuário') || '.</p>' ||
                      '<p>Seu chamado recebeu uma nova atualização.</p>' ||
                      '<p><b>Número:</b> ' || NEW.ticket_id || '<br><b>Título:</b> ' || v_ticket_title || '</p>' ||
                      '<p>Acesse o sistema para visualizar os detalhes.</p>' ||
                      '<p style="margin-top: 20px; font-size: 12px; color: #666;">FACOM F de Almeida Construções LTDA</p></div>';
            
            PERFORM public.enqueue_email(
                jsonb_build_object(
                    'to', v_user_email,
                    'subject', v_subject,
                    'html', v_body,
                    'context', 'ticket_commented',
                    'related_ticket_id', NEW.ticket_id,
                    'related_user_id', v_ticket_creator_id
                )
            );
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS tr_comment_notification ON public.ticket_comments;
CREATE TRIGGER tr_comment_notification
AFTER INSERT ON public.ticket_comments
FOR EACH ROW
EXECUTE FUNCTION public.handle_comment_notification();
