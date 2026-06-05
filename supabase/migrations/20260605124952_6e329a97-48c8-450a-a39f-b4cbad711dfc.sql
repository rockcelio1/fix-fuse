
-- 1) credential_entries: restrict SELECT to admins or users with can_edit_credentials
DROP POLICY IF EXISTS "Auth users can view cofre entries" ON public.credential_entries;
CREATE POLICY "Authorized users can view cofre entries"
ON public.credential_entries
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.is_active = true
      AND (p.role = 'admin' OR p.can_edit_credentials = true)
  )
  OR public.is_admin(auth.uid())
);

-- 2) credential_versions: same restriction
DROP POLICY IF EXISTS "Auth users can view cofre history" ON public.credential_versions;
CREATE POLICY "Authorized users can view cofre history"
ON public.credential_versions
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.is_active = true
      AND (p.role = 'admin' OR p.can_edit_credentials = true)
  )
  OR public.is_admin(auth.uid())
);

-- 3) external_settings: align with is_admin() helper (user_roles based)
DROP POLICY IF EXISTS "Admins can manage external settings" ON public.external_settings;
CREATE POLICY "Admins can manage external settings"
ON public.external_settings
FOR ALL
TO authenticated
USING (public.is_admin(auth.uid()))
WITH CHECK (public.is_admin(auth.uid()));

-- 4) profiles: strengthen privilege-escalation prevention trigger
CREATE OR REPLACE FUNCTION public.prevent_profile_privilege_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF public.is_admin(auth.uid()) THEN
    RETURN NEW;
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role
     OR NEW.is_technical IS DISTINCT FROM OLD.is_technical
     OR NEW.status IS DISTINCT FROM OLD.status
     OR NEW.job_title IS DISTINCT FROM OLD.job_title
     OR NEW.can_edit_credentials IS DISTINCT FROM OLD.can_edit_credentials
     OR NEW.force_password_change IS DISTINCT FROM OLD.force_password_change
     OR NEW.is_active IS DISTINCT FROM OLD.is_active THEN
    RAISE EXCEPTION 'Não autorizado: alteração de campos privilegiados é restrita a administradores.';
  END IF;

  RETURN NEW;
END;
$function$;

-- 5) system_audit_logs: add INSERT policies (service_role + admin)
CREATE POLICY "Service role can insert audit logs"
ON public.system_audit_logs
FOR INSERT
TO service_role
WITH CHECK (true);

CREATE POLICY "Admins can insert audit logs"
ON public.system_audit_logs
FOR INSERT
TO authenticated
WITH CHECK (public.is_admin(auth.uid()));
