
CREATE OR REPLACE FUNCTION public.clear_own_force_password_change()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado';
  END IF;

  UPDATE public.profiles
     SET force_password_change = false,
         updated_at = now()
   WHERE id = v_uid;
END;
$$;

REVOKE ALL ON FUNCTION public.clear_own_force_password_change() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.clear_own_force_password_change() TO authenticated;
