
-- Public RPC to process unsubscribe links
CREATE OR REPLACE FUNCTION public.unsubscribe_email_by_token(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text;
  v_used_at timestamptz;
BEGIN
  IF p_token IS NULL OR length(trim(p_token)) < 16 THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_token');
  END IF;

  SELECT email, used_at INTO v_email, v_used_at
  FROM public.email_unsubscribe_tokens
  WHERE token = p_token
  LIMIT 1;

  IF v_email IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'token_not_found');
  END IF;

  -- Mark token as used (idempotent)
  UPDATE public.email_unsubscribe_tokens
  SET used_at = COALESCE(used_at, now())
  WHERE token = p_token;

  -- Insert suppression if not already present
  INSERT INTO public.suppressed_emails (email, reason, created_at)
  VALUES (lower(v_email), 'user_unsubscribed', now())
  ON CONFLICT DO NOTHING;

  RETURN jsonb_build_object(
    'success', true,
    'email', v_email,
    'already_unsubscribed', v_used_at IS NOT NULL
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.unsubscribe_email_by_token(text) TO anon, authenticated, service_role;

-- Index for fast filtering by idempotency_key on the admin audit screen
CREATE INDEX IF NOT EXISTS idx_email_send_logs_idempotency
  ON public.email_send_logs ((metadata->>'idempotency_key'));

CREATE INDEX IF NOT EXISTS idx_email_send_logs_context
  ON public.email_send_logs (context);
