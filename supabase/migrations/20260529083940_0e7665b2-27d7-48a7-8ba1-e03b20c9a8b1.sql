CREATE OR REPLACE FUNCTION public.enqueue_email(message jsonb, queue_name text DEFAULT 'transactional_emails'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
    v_log_id uuid;
    v_to text; v_subject text; v_context text;
    v_from_email text; v_from_name text;
    v_user_id uuid; v_ticket_id uuid;
    v_result jsonb; v_enriched_message jsonb;
    v_sender_domain text := 'notify.chamado.facom.com.br';
BEGIN
    v_to := COALESCE(message->>'to', message->>'recipient_email', message->>'email_to');
    v_subject := message->>'subject';
    v_context := message->>'context';
    v_user_id := NULLIF(message->>'related_user_id','')::uuid;
    v_ticket_id := NULLIF(message->>'related_ticket_id','')::uuid;
    
    -- Technical sender MUST use the verified domain
    v_from_email := 'noreply@' || v_sender_domain;
    v_from_name := 'FACOM Service Desk';

    IF v_to IS NULL OR v_to = '' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Destinatário não informado');
    END IF;

    -- Update: Log from_email too
    INSERT INTO public.email_send_logs (
        recipient_email, from_email, email_to, subject, context, related_user_id, related_ticket_id, status, template_name, provider
    ) VALUES (
        v_to, v_from_email, v_to, v_subject, v_context, v_user_id, v_ticket_id, 'queued', COALESCE(v_context, 'general'), 'lovable_emails'
    ) RETURNING id INTO v_log_id;

    v_enriched_message := message
      || jsonb_build_object(
        'to', v_to,
        'recipient_email', v_to,
        'message_id', v_log_id,
        'idempotency_key', COALESCE(message->>'idempotency_key', v_log_id::text),
        'purpose', COALESCE(message->>'purpose', 'transactional'),
        'from', v_from_name || ' <' || v_from_email || '>',
        'sender_domain', v_sender_domain,
        'queued_at', COALESCE(message->>'queued_at', now()::text),
        'label', COALESCE(message->>'label', COALESCE(v_context, 'general'))
      );

    BEGIN
        SELECT pgmq.send(queue_name, v_enriched_message) INTO v_result;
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
