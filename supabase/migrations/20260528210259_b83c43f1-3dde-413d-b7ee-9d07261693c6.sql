-- Ensure message_id exists in email_send_log
DO $$ BEGIN
  ALTER TABLE public.email_send_log ADD COLUMN IF NOT EXISTS message_id TEXT;
EXCEPTION WHEN OTHERS THEN NULL; END $$;

-- Migrate data from email_send_logs to email_send_log if there is any
-- Map 'error' to 'failed' and 'queued' to 'pending' to satisfy constraints
INSERT INTO public.email_send_log (
  recipient_email,
  template_name,
  status,
  error_message,
  metadata,
  created_at
)
SELECT 
  email_to,
  COALESCE(context, subject),
  CASE 
    WHEN status = 'error' THEN 'failed'
    WHEN status = 'queued' THEN 'pending'
    WHEN status NOT IN ('pending', 'sent', 'suppressed', 'failed', 'bounced', 'complained', 'dlq') THEN 'failed'
    ELSE status
  END,
  error_message,
  jsonb_build_object('subject', subject, 'sent_by', sent_by, 'provider', provider, 'original_status', status),
  created_at
FROM public.email_send_logs
ON CONFLICT DO NOTHING;

-- Drop the old table
DROP TABLE IF EXISTS public.email_send_logs CASCADE;

-- Create a view for backward compatibility
CREATE OR REPLACE VIEW public.email_send_logs AS
SELECT 
  id,
  recipient_email as email_to,
  metadata->>'subject' as subject,
  status,
  error_message,
  (metadata->>'sent_by')::uuid as sent_by,
  template_name as context,
  created_at,
  metadata->>'provider' as provider
FROM public.email_send_log;

-- Grant permissions on the view
GRANT SELECT ON public.email_send_logs TO authenticated;
GRANT SELECT ON public.email_send_logs TO service_role;

-- Update the enqueue_email function to use the singular table name
CREATE OR REPLACE FUNCTION public.enqueue_email(
  message jsonb,
  queue_name text default 'transactional_emails'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_msg_id bigint;
  v_to text;
  v_subject text;
  v_context text;
  v_message_id text;
BEGIN
  -- Extract info
  v_to := message->>'to';
  v_subject := message->>'subject';
  v_context := COALESCE(message->>'context', message->>'label', 'general');
  v_message_id := message->>'message_id';

  -- Validation
  IF v_to IS NULL OR v_subject IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Destinatário (to) e assunto (subject) são obrigatórios.');
  END IF;

  -- Enqueue into pgmq
  BEGIN
    SELECT pgmq.send(queue_name, message) INTO v_msg_id;
  EXCEPTION WHEN OTHERS THEN
    PERFORM pgmq.create(queue_name);
    SELECT pgmq.send(queue_name, message) INTO v_msg_id;
  END;

  -- Log the activity in the unified table
  INSERT INTO public.email_send_log (
    recipient_email,
    template_name,
    status,
    message_id,
    metadata
  ) VALUES (
    v_to,
    v_context,
    'pending',
    v_message_id,
    jsonb_build_object('subject', v_subject, 'queue', queue_name, 'pgmq_id', v_msg_id)
  );

  RETURN jsonb_build_object(
    'success', true, 
    'message_id', v_msg_id, 
    'queue', queue_name
  );
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION public.enqueue_email(jsonb, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_email(jsonb, text) TO service_role;
