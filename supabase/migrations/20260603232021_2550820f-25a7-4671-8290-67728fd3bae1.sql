-- Restrict SELECT on auth_provider_settings to admins only
DROP POLICY IF EXISTS "auth_provider_settings read authenticated" ON public.auth_provider_settings;
CREATE POLICY "auth_provider_settings admin read"
  ON public.auth_provider_settings
  FOR SELECT
  TO authenticated
  USING (public.is_admin(auth.uid()));

-- Restrict SELECT on email_notifications_settings to admins only
DROP POLICY IF EXISTS "email_notifications_settings read authenticated" ON public.email_notifications_settings;
CREATE POLICY "email_notifications_settings admin read"
  ON public.email_notifications_settings
  FOR SELECT
  TO authenticated
  USING (public.is_admin(auth.uid()));

-- Restrict SELECT on sso_settings to admins only
DROP POLICY IF EXISTS "sso_settings read authenticated" ON public.sso_settings;
CREATE POLICY "sso_settings admin read"
  ON public.sso_settings
  FOR SELECT
  TO authenticated
  USING (public.is_admin(auth.uid()));

-- Restrict INSERT on ticket_subjects to admins or staff
DROP POLICY IF EXISTS "ticket_subjects insert authenticated" ON public.ticket_subjects;
CREATE POLICY "ticket_subjects staff insert"
  ON public.ticket_subjects
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin(auth.uid()) OR public.is_staff(auth.uid()));