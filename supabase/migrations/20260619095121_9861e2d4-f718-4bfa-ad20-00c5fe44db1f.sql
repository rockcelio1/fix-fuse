CREATE TABLE public.notification_send_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id uuid,
  template_event_key text,
  template_name text,
  kind text NOT NULL CHECK (kind IN ('test','real')),
  recipient_email text NOT NULL,
  subject text,
  html text,
  rendered_variables jsonb NOT NULL DEFAULT '{}'::jsonb,
  context text,
  scenario_id text,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sending','sent','failed','cancelled')),
  error_message text,
  email_log_id uuid,
  retry_of uuid REFERENCES public.notification_send_jobs(id) ON DELETE SET NULL,
  retry_count int NOT NULL DEFAULT 0,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  finished_at timestamptz
);

GRANT SELECT, INSERT, UPDATE ON public.notification_send_jobs TO authenticated;
GRANT ALL ON public.notification_send_jobs TO service_role;

ALTER TABLE public.notification_send_jobs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins read send jobs" ON public.notification_send_jobs
  FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));
CREATE POLICY "Admins insert send jobs" ON public.notification_send_jobs
  FOR INSERT TO authenticated WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY "Admins update send jobs" ON public.notification_send_jobs
  FOR UPDATE TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

CREATE TRIGGER trg_nsj_updated BEFORE UPDATE ON public.notification_send_jobs
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX idx_nsj_created ON public.notification_send_jobs(created_at DESC);
CREATE INDEX idx_nsj_template ON public.notification_send_jobs(template_id, created_at DESC);
CREATE INDEX idx_nsj_status ON public.notification_send_jobs(status);

ALTER TABLE public.notification_send_jobs REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.notification_send_jobs;