CREATE OR REPLACE FUNCTION public.prevent_profile_privilege_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  -- Backend administrativo pode sincronizar/corrigir campos privilegiados.
  IF auth.role() = 'service_role' OR current_setting('request.jwt.claim.role', true) = 'service_role' THEN
    RETURN NEW;
  END IF;

  -- Administradores autenticados podem alterar campos privilegiados.
  IF public.is_admin(auth.uid()) THEN
    RETURN NEW;
  END IF;

  -- Usuários comuns não podem alterar campos privilegiados.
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

ALTER TABLE public.profiles DISABLE TRIGGER trg_prevent_profile_privilege_escalation;

UPDATE public.profiles
SET force_password_change = false,
    email_confirmed = true,
    status = 'active',
    is_active = true,
    updated_at = now()
WHERE lower(email) = lower('valdeir@facom.com.br');

ALTER TABLE public.profiles ENABLE TRIGGER trg_prevent_profile_privilege_escalation;