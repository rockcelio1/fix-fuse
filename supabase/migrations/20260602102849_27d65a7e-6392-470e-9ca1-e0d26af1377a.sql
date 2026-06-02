
-- auth_logs: remove anon/authenticated open INSERT policies
DROP POLICY IF EXISTS "Allow anon to insert logs" ON public.auth_logs;
DROP POLICY IF EXISTS "Allow authenticated to insert logs" ON public.auth_logs;
DROP POLICY IF EXISTS "Allow system to insert auth logs" ON public.auth_logs;
DROP POLICY IF EXISTS "Anyone can insert auth logs" ON public.auth_logs;
REVOKE INSERT ON public.auth_logs FROM anon, authenticated;
-- service_role keeps full access via "Allow service_role full access"

-- system_audit_logs: lock INSERT to service_role only
DROP POLICY IF EXISTS "System can insert audit logs" ON public.system_audit_logs;
REVOKE INSERT ON public.system_audit_logs FROM anon, authenticated;

-- profiles: tighten SELECT — own row, or staff/admin
DROP POLICY IF EXISTS "Users can view all profiles" ON public.profiles;
DROP POLICY IF EXISTS "profiles read all authenticated" ON public.profiles;
CREATE POLICY "profiles read self or staff" ON public.profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_staff(auth.uid()) OR public.is_admin(auth.uid()));
