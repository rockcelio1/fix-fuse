
CREATE TABLE IF NOT EXISTS public.notification_template_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id uuid,
  template_event_key text,
  action text NOT NULL CHECK (action IN ('created','updated','deleted','restored','test_sent')),
  changed_fields text[] DEFAULT ARRAY[]::text[],
  diff jsonb DEFAULT '{}'::jsonb,
  actor_user_id uuid,
  actor_email text,
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.notification_template_audit_logs TO authenticated;
GRANT ALL ON public.notification_template_audit_logs TO service_role;
ALTER TABLE public.notification_template_audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read template audit"
  ON public.notification_template_audit_logs FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));
CREATE POLICY "Admins insert template audit"
  ON public.notification_template_audit_logs FOR INSERT TO authenticated
  WITH CHECK (public.is_admin(auth.uid()));
CREATE INDEX IF NOT EXISTS idx_ntal_template ON public.notification_template_audit_logs(template_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.notification_template_render_warnings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id uuid,
  template_event_key text,
  missing_variables text[] DEFAULT ARRAY[]::text[],
  context text,
  related_ticket_id uuid,
  related_user_id uuid,
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.notification_template_render_warnings TO authenticated;
GRANT ALL ON public.notification_template_render_warnings TO service_role;
ALTER TABLE public.notification_template_render_warnings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read render warnings"
  ON public.notification_template_render_warnings FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));
CREATE POLICY "Authenticated insert render warnings"
  ON public.notification_template_render_warnings FOR INSERT TO authenticated
  WITH CHECK (true);
CREATE INDEX IF NOT EXISTS idx_ntrw_template ON public.notification_template_render_warnings(template_id, created_at DESC);
