CREATE OR REPLACE FUNCTION public.enforce_pending_evaluation_block()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_flag text;
  v_enabled boolean := true;
  v_pending int;
  v_is_staff boolean := false;
BEGIN
  SELECT (value)::text INTO v_flag
  FROM public.app_settings
  WHERE key = 'VITE_REQUIRE_RATING_BEFORE_NEW_TICKET'
  LIMIT 1;

  IF v_flag IS NOT NULL THEN
    v_enabled := v_flag IN ('true','"true"');
  END IF;

  IF NOT v_enabled THEN
    RETURN NEW;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = COALESCE(NEW.user_id, auth.uid())
      AND role IN ('administrador','coordenador','tecnico')
  ) INTO v_is_staff;

  IF v_is_staff THEN
    RETURN NEW;
  END IF;

  v_pending := public.pending_evaluations_count(COALESCE(NEW.user_id, auth.uid()));

  IF v_pending > 0 THEN
    RAISE EXCEPTION 'pending_evaluations_block: você possui % chamado(s) aguardando avaliação. Avalie-os antes de abrir um novo chamado.', v_pending
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$function$;