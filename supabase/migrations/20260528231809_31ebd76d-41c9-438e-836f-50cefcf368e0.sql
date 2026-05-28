CREATE OR REPLACE FUNCTION public.enqueue_email(
    message jsonb,
    queue_name text DEFAULT 'transactional_emails'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_log_id uuid;
    v_to text;
    v_subject text;
    v_context text;
    v_user_id uuid;
    v_ticket_id uuid;
    v_result jsonb;
BEGIN
    -- Extract info
    v_to := message->>'to';
    v_subject := message->>'subject';
    v_context := message->>'context';
    v_user_id := (message->>'related_user_id')::uuid;
    v_ticket_id := (message->>'related_ticket_id')::uuid;

    -- Create log entry
    INSERT INTO public.email_send_logs (
        email_to,
        subject,
        context,
        related_user_id,
        related_ticket_id,
        status,
        provider
    ) VALUES (
        v_to,
        v_subject,
        v_context,
        v_user_id,
        v_ticket_id,
        'pending',
        'lovable_emails'
    ) RETURNING id INTO v_log_id;

    -- Call pgmq to actually send
    BEGIN
        v_result := pgmq.send(queue_name, message);
        
        -- Update log with success
        UPDATE public.email_send_logs 
        SET status = 'sent', sent_at = now() 
        WHERE id = v_log_id;
        
        RETURN jsonb_build_object('success', true, 'log_id', v_log_id, 'pgmq_result', v_result);
    EXCEPTION WHEN OTHERS THEN
        -- Update log with failure
        UPDATE public.email_send_logs 
        SET status = 'failed', error_message = SQLERRM 
        WHERE id = v_log_id;
        
        RETURN jsonb_build_object('success', false, 'error', SQLERRM);
    END;
END;
$$;
