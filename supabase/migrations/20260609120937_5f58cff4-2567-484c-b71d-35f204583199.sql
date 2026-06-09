CREATE OR REPLACE FUNCTION public.prevent_profile_privilege_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_self boolean := (auth.uid() = OLD.id);
  v_only_clearing_force boolean;
BEGIN
  IF auth.role() = 'service_role'
     OR current_setting('request.jwt.claim.role', true) = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF public.is_admin(auth.uid()) THEN
    RETURN NEW;
  END IF;

  v_only_clearing_force :=
        v_self
    AND OLD.force_password_change IS TRUE
    AND NEW.force_password_change IS FALSE
    AND NEW.role IS NOT DISTINCT FROM OLD.role
    AND NEW.is_technical IS NOT DISTINCT FROM OLD.is_technical
    AND NEW.status IS NOT DISTINCT FROM OLD.status
    AND NEW.can_edit_credentials IS NOT DISTINCT FROM OLD.can_edit_credentials
    AND NEW.is_active IS NOT DISTINCT FROM OLD.is_active;

  IF v_only_clearing_force THEN
    RETURN NEW;
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role
     OR NEW.is_technical IS DISTINCT FROM OLD.is_technical
     OR NEW.status IS DISTINCT FROM OLD.status
     OR NEW.can_edit_credentials IS DISTINCT FROM OLD.can_edit_credentials
     OR NEW.force_password_change IS DISTINCT FROM OLD.force_password_change
     OR NEW.is_active IS DISTINCT FROM OLD.is_active THEN
    RAISE EXCEPTION 'Não autorizado: alteração de campos privilegiados é restrita a administradores.';
  END IF;

  RETURN NEW;
END;
$function$;

-- Limpa a flag para usuários que já trocaram a senha (bypass via replica role)
SET LOCAL session_replication_role = 'replica';
UPDATE public.profiles p
   SET force_password_change = false,
       updated_at = now()
 WHERE p.force_password_change = true
   AND EXISTS (
     SELECT 1 FROM public.user_audit_logs l
     WHERE l.user_id = p.id
       AND l.action = 'password_changed'
   );
SET LOCAL session_replication_role = 'origin';
