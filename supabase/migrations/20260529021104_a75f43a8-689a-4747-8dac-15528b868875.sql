CREATE OR REPLACE FUNCTION public.enqueue_email(message jsonb, queue_name text DEFAULT 'transactional_emails')
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
    v_log_id uuid;
    v_to text; v_subject text; v_context text;
    v_user_id uuid; v_ticket_id uuid;
    v_result jsonb; v_enriched_message jsonb;
BEGIN
    v_to := message->>'to';
    v_subject := message->>'subject';
    v_context := message->>'context';
    v_user_id := (message->>'related_user_id')::uuid;
    v_ticket_id := (message->>'related_ticket_id')::uuid;

    IF v_to IS NULL OR v_to = '' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Destinatário não informado');
    END IF;

    INSERT INTO public.email_send_logs (
        email_to, subject, context, related_user_id, related_ticket_id, status, template_name, provider
    ) VALUES (
        v_to, v_subject, v_context, v_user_id, v_ticket_id, 'queued', COALESCE(v_context, 'general'), 'lovable_emails'
    ) RETURNING id INTO v_log_id;

    v_enriched_message := message
      || jsonb_build_object(
        'message_id', v_log_id,
        'idempotency_key', COALESCE(message->>'idempotency_key', v_log_id::text),
        'purpose', COALESCE(message->>'purpose', 'transactional'),
        'from', COALESCE(message->>'from', 'FACOM Service Desk <noreply@notify.chamado.facom.com.br>'),
        'sender_domain', COALESCE(message->>'sender_domain', 'notify.chamado.facom.com.br'),
        'queued_at', COALESCE(message->>'queued_at', now()::text),
        'label', COALESCE(message->>'label', COALESCE(v_context, 'general'))
      );

    BEGIN
        -- Tentar enviar para a fila PGMQ
        -- Note: pgmq.send retorna um bigint (id da mensagem na fila)
        SELECT pgmq.send(queue_name, v_enriched_message) INTO v_result;
        
        -- Atualizar log com o ID da fila se necessário (o campo metadata pode guardar isso)
        -- Usando || para garantir que metadata seja um jsonb
        UPDATE public.email_send_logs 
        SET metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object('pgmq_id', v_result) 
        WHERE id = v_log_id;
        
        RETURN jsonb_build_object('success', true, 'status', 'queued', 'log_id', v_log_id);
    EXCEPTION WHEN OTHERS THEN
        UPDATE public.email_send_logs 
        SET status = 'failed', error_message = SQLERRM 
        WHERE id = v_log_id;
        
        RETURN jsonb_build_object('success', false, 'error', SQLERRM);
    END;
END;
$function$;
