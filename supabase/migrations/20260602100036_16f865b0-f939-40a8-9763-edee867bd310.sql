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
    v_enqueue_result jsonb;
BEGIN
    SELECT title, ticket_number, user_id
      INTO v_ticket_title, v_ticket_number, v_ticket_owner_id
    FROM public.tickets WHERE id = NEW.ticket_id;

    -- Notificar apenas quando o autor do comentário NÃO é o dono do chamado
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
                      '<p style="margin-top: 20px; font-size: 12px; color: #666;">FACOM F de Almeida Construções LTDA</p></div>';

            BEGIN
                v_enqueue_result := public.enqueue_email(
                    jsonb_build_object(
                        'to', v_user_email,
                        'subject', v_subject,
                        'html', v_body,
                        'context', 'ticket_commented',
                        'related_ticket_id', NEW.ticket_id,
                        'related_user_id', v_ticket_owner_id
                    )
                );

                -- Auditoria: notificação enfileirada com sucesso
                INSERT INTO public.ticket_history (ticket_id, actor_id, action, details)
                VALUES (
                    NEW.ticket_id,
                    NEW.author_id,
                    'notificacao_enviada',
                    jsonb_build_object(
                        'channel', 'email',
                        'event', 'ticket_commented',
                        'recipient_email', v_user_email,
                        'recipient_user_id', v_ticket_owner_id,
                        'comment_id', NEW.id,
                        'subject', v_subject,
                        'queue_result', v_enqueue_result,
                        'sent_at', now()
                    )
                );
            EXCEPTION WHEN OTHERS THEN
                -- Auditoria: falha ao tentar enfileirar a notificação
                BEGIN
                    INSERT INTO public.ticket_history (ticket_id, actor_id, action, details)
                    VALUES (
                        NEW.ticket_id,
                        NEW.author_id,
                        'notificacao_falhou',
                        jsonb_build_object(
                            'channel', 'email',
                            'event', 'ticket_commented',
                            'recipient_email', v_user_email,
                            'recipient_user_id', v_ticket_owner_id,
                            'comment_id', NEW.id,
                            'error_message', SQLERRM,
                            'error_state', SQLSTATE
                        )
                    );
                EXCEPTION WHEN OTHERS THEN
                    -- Nunca falhar a inserção do comentário por causa de auditoria
                    NULL;
                END;
            END;
        ELSE
            -- Sem e-mail do destinatário: registrar mesmo assim, para auditoria
            BEGIN
                INSERT INTO public.ticket_history (ticket_id, actor_id, action, details)
                VALUES (
                    NEW.ticket_id,
                    NEW.author_id,
                    'notificacao_ignorada',
                    jsonb_build_object(
                        'channel', 'email',
                        'event', 'ticket_commented',
                        'recipient_user_id', v_ticket_owner_id,
                        'reason', 'destinatario_sem_email',
                        'comment_id', NEW.id
                    )
                );
            EXCEPTION WHEN OTHERS THEN
                NULL;
            END;
        END IF;
    END IF;

    RETURN NEW;
END;
$function$;

-- Garantir RLS coerente em ticket_history: qualquer usuário com acesso ao chamado
-- pode inserir/ler entradas; administradores mantêm acesso total.
ALTER TABLE public.ticket_history ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT ON public.ticket_history TO authenticated;
GRANT ALL ON public.ticket_history TO service_role;

DROP POLICY IF EXISTS "hist insert" ON public.ticket_history;
DROP POLICY IF EXISTS "hist read" ON public.ticket_history;
DROP POLICY IF EXISTS "hist admin manage" ON public.ticket_history;

CREATE POLICY "hist read"
ON public.ticket_history
FOR SELECT
TO authenticated
USING (public.can_view_ticket(ticket_id));

CREATE POLICY "hist insert"
ON public.ticket_history
FOR INSERT
TO authenticated
WITH CHECK (
  public.can_view_ticket(ticket_id)
  AND (actor_id IS NULL OR actor_id = auth.uid() OR public.is_admin(auth.uid()))
);

CREATE POLICY "hist admin manage"
ON public.ticket_history
FOR ALL
TO authenticated
USING (public.is_admin(auth.uid()))
WITH CHECK (public.is_admin(auth.uid()));