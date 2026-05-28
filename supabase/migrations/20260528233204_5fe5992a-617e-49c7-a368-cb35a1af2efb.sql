-- Add missing columns to email_send_log (singular)
ALTER TABLE public.email_send_log ADD COLUMN IF NOT EXISTS subject TEXT;
ALTER TABLE public.email_send_log ADD COLUMN IF NOT EXISTS context TEXT;
ALTER TABLE public.email_send_log ADD COLUMN IF NOT EXISTS related_user_id UUID;
ALTER TABLE public.email_send_log ADD COLUMN IF NOT EXISTS related_ticket_id UUID;
ALTER TABLE public.email_send_log ADD COLUMN IF NOT EXISTS sent_at TIMESTAMP WITH TIME ZONE;

-- Add index for message_id for faster updates from workers
CREATE INDEX IF NOT EXISTS idx_email_send_log_message_id ON public.email_send_log(message_id);

-- Update enqueue_email function to be more precise and use the unified log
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
    -- Extract info
    v_to := message->>'to';
    v_subject := message->>'subject';
    v_context := message->>'context';
    v_user_id := (message->>'related_user_id')::uuid;
    v_ticket_id := (message->>'related_ticket_id')::uuid;

    -- Basic validation
    IF v_to IS NULL OR v_to = '' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Destinatário não informado');
    END IF;

    -- Create log entry with 'queued' status
    INSERT INTO public.email_send_log (
        recipient_email,
        subject,
        context,
        related_user_id,
        related_ticket_id,
        status,
        template_name -- Using context as template_name for the worker
    ) VALUES (
        v_to,
        v_subject,
        v_context,
        v_user_id,
        v_ticket_id,
        'queued',
        COALESCE(v_context, 'general')
    ) RETURNING id INTO v_log_id;

    -- Enrich message with the log ID as message_id for the worker to update
    v_enriched_message := message || jsonb_build_object('message_id', v_log_id);

    -- Call pgmq to actually add to queue
    BEGIN
        v_result := pgmq.send(queue_name, v_enriched_message);
        
        -- Update log with the PGMQ result if needed, but keep status as 'queued'
        -- because 'sent' means actually delivered by the provider.
        UPDATE public.email_send_log 
        SET metadata = jsonb_build_object('pgmq_id', v_result)
        WHERE id = v_log_id;
        
        RETURN jsonb_build_object(
            'success', true, 
            'status', 'queued',
            'log_id', v_log_id, 
            'message', 'E-mail colocado na fila de envio.'
        );
    EXCEPTION WHEN OTHERS THEN
        -- Update log with failure
        UPDATE public.email_send_log 
        SET status = 'failed', error_message = SQLERRM 
        WHERE id = v_log_id;
        
        RETURN jsonb_build_object('success', false, 'error', SQLERRM);
    END;
END;
$function$;

-- Update permissions for email_send_log
GRANT SELECT, INSERT, UPDATE ON public.email_send_log TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.email_send_log TO service_role;
