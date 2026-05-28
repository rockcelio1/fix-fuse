-- Ensure pgmq extension exists
CREATE EXTENSION IF NOT EXISTS pgmq;

-- Create email_send_logs if it doesn't exist (it should, but let's be safe)
CREATE TABLE IF NOT EXISTS public.email_send_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email_to TEXT NOT NULL,
  subject TEXT NOT NULL,
  status TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'lovable_emails',
  context TEXT,
  error_message TEXT,
  sent_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Ensure RLS and Grants for email_send_logs
ALTER TABLE public.email_send_logs ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Admins can view all email logs' AND tablename = 'email_send_logs') THEN
    CREATE POLICY "Admins can view all email logs" ON public.email_send_logs
    FOR SELECT USING (
      EXISTS (
        SELECT 1 FROM public.user_roles 
        WHERE user_id = auth.uid() 
        AND role IN ('administrador', 'admin', 'administrator')
      )
    );
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Service role can manage email logs' AND tablename = 'email_send_logs') THEN
    CREATE POLICY "Service role can manage email logs" ON public.email_send_logs
    FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');
  END IF;
END $$;

GRANT ALL ON public.email_send_logs TO service_role;
GRANT SELECT ON public.email_send_logs TO authenticated;

-- Create the enqueue_email function with the signature requested by the user/system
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
BEGIN
  -- Extract basic info for logging
  v_to := message->>'to';
  v_subject := message->>'subject';
  v_context := COALESCE(message->>'context', message->>'label', 'general');

  -- Validation
  IF v_to IS NULL OR v_subject IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Destinatário (to) e assunto (subject) são obrigatórios.');
  END IF;

  -- Enqueue into pgmq
  BEGIN
    SELECT pgmq.send(queue_name, message) INTO v_msg_id;
  EXCEPTION WHEN OTHERS THEN
    -- Try to create queue if it doesn't exist
    PERFORM pgmq.create(queue_name);
    SELECT pgmq.send(queue_name, message) INTO v_msg_id;
  END;

  -- Log the activity
  INSERT INTO public.email_send_logs (
    email_to,
    subject,
    status,
    context,
    provider
  ) VALUES (
    v_to,
    v_subject,
    'queued',
    v_context,
    'lovable_emails'
  );

  RETURN jsonb_build_object(
    'success', true, 
    'message_id', v_msg_id, 
    'queue', queue_name
  );
EXCEPTION WHEN OTHERS THEN
  -- Log error if possible
  INSERT INTO public.email_send_logs (
    email_to,
    subject,
    status,
    error_message,
    context,
    provider
  ) VALUES (
    COALESCE(v_to, 'unknown'),
    COALESCE(v_subject, 'unknown'),
    'error',
    SQLERRM,
    v_context,
    'lovable_emails'
  );

  RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;

-- Grant execution to authenticated and service_role
-- (Since edge functions call it via service_role, and system components might use authenticated)
GRANT EXECUTE ON FUNCTION public.enqueue_email(jsonb, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_email(jsonb, text) TO service_role;

-- Ensure an alias function for the other signature exists if needed
CREATE OR REPLACE FUNCTION public.enqueue_email(
  queue_name text,
  payload jsonb
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result jsonb;
BEGIN
  SELECT public.enqueue_email(payload, queue_name) INTO v_result;
  RETURN (v_result->>'message_id')::bigint;
END;
$$;

GRANT EXECUTE ON FUNCTION public.enqueue_email(text, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.enqueue_email(text, jsonb) TO authenticated;
