
DROP POLICY IF EXISTS "Authenticated insert render warnings" ON public.notification_template_render_warnings;
CREATE POLICY "Admins insert render warnings"
  ON public.notification_template_render_warnings
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "sla_audit_logs_insert_auth" ON public.sla_audit_logs;
CREATE POLICY "sla_audit_logs_insert_self_or_staff"
  ON public.sla_audit_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_staff(auth.uid())
    OR admin_user_id = auth.uid()
    OR user_id = auth.uid()
  );
