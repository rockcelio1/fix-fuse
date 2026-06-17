CREATE OR REPLACE FUNCTION public.ensure_email_unsubscribe_token(p_email text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  v_email text := lower(trim(coalesce(p_email, '')));
  v_token text;
BEGIN
  IF v_email = '' THEN
    RETURN NULL;
  END IF;

  INSERT INTO public.email_unsubscribe_tokens (email, token)
  VALUES (v_email, replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''))
  ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email
  RETURNING token INTO v_token;

  RETURN v_token;
END;
$$;