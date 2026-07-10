ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS check_full_name_format;

ALTER TABLE public.profiles
  ADD CONSTRAINT check_full_name_format
  CHECK (
    full_name IS NULL
    OR btrim(full_name) = ''
    OR (
      char_length(btrim(full_name)) BETWEEN 2 AND 255
      AND btrim(full_name) !~ '[\x00-\x1F\x7F]'
    )
  ) NOT VALID;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_name text;
BEGIN
  v_name := btrim(coalesce(NEW.raw_user_meta_data->>'full_name', ''));

  INSERT INTO public.profiles (id, email, full_name, email_confirmed)
  VALUES (
    NEW.id,
    NEW.email,
    CASE
      WHEN v_name IS NULL OR v_name = '' THEN ''
      WHEN char_length(v_name) > 255 THEN left(v_name, 255)
      ELSE v_name
    END,
    CASE WHEN NEW.email_confirmed_at IS NOT NULL THEN true ELSE false END
  )
  ON CONFLICT (id) DO UPDATE
  SET
    email = EXCLUDED.email,
    full_name = CASE
      WHEN public.profiles.full_name IS NULL OR btrim(public.profiles.full_name) = '' THEN EXCLUDED.full_name
      ELSE public.profiles.full_name
    END,
    email_confirmed = EXCLUDED.email_confirmed;

  RETURN NEW;
END;
$function$;