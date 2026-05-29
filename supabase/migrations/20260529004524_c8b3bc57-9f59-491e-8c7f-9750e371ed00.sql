CREATE OR REPLACE FUNCTION public.enqueue_email(message jsonb, queue_name text DEFAULT 'transactional_emails'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
    v_log_id uuid;
    v_to text;
    v_subject text;
    v_context text;
    v_user_id uuid;
    v_ticket_id uuid;
    v_result jsonb;
    v_enriched_message jsonb;
BEGIN
    v_to := message->>'to';
    v_subject := message->>'subject';
    v_context := message->>'context';
    v_user_id := (message->>'related_user_id')::uuid;
    v_ticket_id := (message->>'related_ticket_id')::uuid;

    IF v_to IS NULL OR v_to = '' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Destinatário não informado');
    END IF;

    INSERT INTO public.email_send_log (
        recipient_email, subject, context, related_user_id, related_ticket_id, status, template_name
    ) VALUES (
        v_to, v_subject, v_context, v_user_id, v_ticket_id, 'queued', COALESCE(v_context, 'general')
    ) RETURNING id INTO v_log_id;

    -- Enrich: ensure message_id, idempotency_key, purpose, from, sender_domain, queued_at exist
    v_enriched_message := message 
      || jsonb_build_object(
        'message_id', v_log_id,
        'idempotency_key', COALESCE(message->>'idempotency_key', v_log_id::text),
        'purpose', COALESCE(message->>'purpose', 'transactional'),
        'from', COALESCE(message->>'from', 'FACOM Service Desk <noreply@facom.com.br>'),
        'sender_domain', COALESCE(message->>'sender_domain', 'notify.facom.com.br'),
        'queued_at', COALESCE(message->>'queued_at', now()::text),
        'label', COALESCE(message->>'label', COALESCE(v_context, 'general'))
      );

    BEGIN
        v_result := pgmq.send(queue_name, v_enriched_message);
        UPDATE public.email_send_log SET metadata = jsonb_build_object('pgmq_id', v_result) WHERE id = v_log_id;
        RETURN jsonb_build_object('success', true, 'status', 'queued', 'log_id', v_log_id, 'message', 'E-mail colocado na fila de envio.');
    EXCEPTION WHEN OTHERS THEN
        UPDATE public.email_send_log SET status = 'failed', error_message = SQLERRM WHERE id = v_log_id;
        RETURN jsonb_build_object('success', false, 'error', SQLERRM);
    END;
END;
$function$;