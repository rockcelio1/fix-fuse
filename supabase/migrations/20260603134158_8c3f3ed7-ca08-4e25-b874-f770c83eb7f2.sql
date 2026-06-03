
-- 1. Fix issue_history_insert: ensure user owns/can access the report
DROP POLICY IF EXISTS "issue_history_insert" ON public.system_issue_report_history;
CREATE POLICY "issue_history_insert"
ON public.system_issue_report_history
FOR INSERT
TO authenticated
WITH CHECK (
  created_by = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.system_issue_reports r
    WHERE r.id = system_issue_report_history.report_id
      AND (
        r.reporter_user_id = auth.uid()
        OR r.assigned_admin_id = auth.uid()
        OR public.is_admin(auth.uid())
        OR public.has_role(auth.uid(), 'coordenador'::app_role)
      )
  )
);

-- 2. Fix audit_logs insert: remove the actor_id IS NULL bypass
DROP POLICY IF EXISTS "audit insert self" ON public.audit_logs;
CREATE POLICY "audit insert self"
ON public.audit_logs
FOR INSERT
TO authenticated
WITH CHECK (actor_id = auth.uid());

-- 3. Migrate profiles.role-based policies to canonical helpers

-- system_logs
DROP POLICY IF EXISTS "Admins can view system logs" ON public.system_logs;
CREATE POLICY "Admins can view system logs"
ON public.system_logs
FOR SELECT
TO authenticated
USING (public.is_admin(auth.uid()));

-- auth_logs
DROP POLICY IF EXISTS "Admins can view all auth logs" ON public.auth_logs;
CREATE POLICY "Admins can view all auth logs"
ON public.auth_logs
FOR SELECT
TO authenticated
USING (public.is_admin(auth.uid()));

-- dns_check_logs
DROP POLICY IF EXISTS "Admins can insert dns logs" ON public.dns_check_logs;
CREATE POLICY "Admins can insert dns logs"
ON public.dns_check_logs
FOR INSERT
TO authenticated
WITH CHECK (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "Admins can view dns logs" ON public.dns_check_logs;
CREATE POLICY "Admins can view dns logs"
ON public.dns_check_logs
FOR SELECT
TO authenticated
USING (public.is_admin(auth.uid()));

-- email_send_logs
DROP POLICY IF EXISTS "Admins can view all email logs" ON public.email_send_logs;
CREATE POLICY "Admins can view all email logs"
ON public.email_send_logs
FOR SELECT
TO authenticated
USING (
  public.is_admin(auth.uid())
  OR public.has_role(auth.uid(), 'coordenador'::app_role)
);

-- 4. Drop redundant service_role "always true" policies (service_role bypasses RLS)
DROP POLICY IF EXISTS "Allow service_role full access" ON public.auth_logs;
DROP POLICY IF EXISTS "Service role can do everything on email_send_logs" ON public.email_send_logs;
