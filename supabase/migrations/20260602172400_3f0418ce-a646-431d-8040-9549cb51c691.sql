
-- Enum status
DO $$ BEGIN
  CREATE TYPE public.issue_report_status AS ENUM ('novo','em_analise','aguardando_informacao','corrigido','rejeitado','arquivado');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.issue_report_priority AS ENUM ('baixa','media','alta','critica');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Main table
CREATE TABLE IF NOT EXISTS public.system_issue_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reporter_name text,
  reporter_email text,
  reporter_role text,
  report_type text NOT NULL,
  title text NOT NULL,
  description text NOT NULL,
  priority public.issue_report_priority NOT NULL DEFAULT 'media',
  status public.issue_report_status NOT NULL DEFAULT 'novo',
  current_route text,
  current_url text,
  screen_name text,
  browser text,
  device text,
  operating_system text,
  screen_resolution text,
  app_version text,
  assigned_admin_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  resolution_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  deleted_at timestamptz,
  deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.system_issue_reports TO authenticated;
GRANT ALL ON public.system_issue_reports TO service_role;

ALTER TABLE public.system_issue_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "issue_reports_select_own_or_admin" ON public.system_issue_reports
  FOR SELECT TO authenticated
  USING (
    reporter_user_id = auth.uid()
    OR assigned_admin_id = auth.uid()
    OR public.is_admin(auth.uid())
    OR public.has_role(auth.uid(), 'coordenador')
  );

CREATE POLICY "issue_reports_insert_self" ON public.system_issue_reports
  FOR INSERT TO authenticated
  WITH CHECK (reporter_user_id = auth.uid());

CREATE POLICY "issue_reports_update_admin" ON public.system_issue_reports
  FOR UPDATE TO authenticated
  USING (public.is_admin(auth.uid()) OR assigned_admin_id = auth.uid())
  WITH CHECK (public.is_admin(auth.uid()) OR assigned_admin_id = auth.uid());

CREATE POLICY "issue_reports_delete_admin" ON public.system_issue_reports
  FOR DELETE TO authenticated
  USING (public.is_admin(auth.uid()));

CREATE INDEX IF NOT EXISTS idx_issue_reports_reporter ON public.system_issue_reports(reporter_user_id);
CREATE INDEX IF NOT EXISTS idx_issue_reports_status ON public.system_issue_reports(status);
CREATE INDEX IF NOT EXISTS idx_issue_reports_created ON public.system_issue_reports(created_at DESC);

CREATE TRIGGER trg_issue_reports_updated
  BEFORE UPDATE ON public.system_issue_reports
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Attachments
CREATE TABLE IF NOT EXISTS public.system_issue_report_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid NOT NULL REFERENCES public.system_issue_reports(id) ON DELETE CASCADE,
  file_name text NOT NULL,
  file_path text NOT NULL,
  file_url text,
  mime_type text,
  file_size bigint,
  uploaded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, DELETE ON public.system_issue_report_attachments TO authenticated;
GRANT ALL ON public.system_issue_report_attachments TO service_role;

ALTER TABLE public.system_issue_report_attachments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "issue_attachments_select" ON public.system_issue_report_attachments
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.system_issue_reports r
      WHERE r.id = report_id
        AND (r.reporter_user_id = auth.uid() OR r.assigned_admin_id = auth.uid()
             OR public.is_admin(auth.uid()) OR public.has_role(auth.uid(),'coordenador'))
    )
  );

CREATE POLICY "issue_attachments_insert" ON public.system_issue_report_attachments
  FOR INSERT TO authenticated
  WITH CHECK (
    uploaded_by = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.system_issue_reports r
      WHERE r.id = report_id AND r.reporter_user_id = auth.uid()
    )
  );

CREATE POLICY "issue_attachments_delete_admin" ON public.system_issue_report_attachments
  FOR DELETE TO authenticated
  USING (public.is_admin(auth.uid()));

CREATE INDEX IF NOT EXISTS idx_issue_attachments_report ON public.system_issue_report_attachments(report_id);

-- History
CREATE TABLE IF NOT EXISTS public.system_issue_report_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid NOT NULL REFERENCES public.system_issue_reports(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  old_value text,
  new_value text,
  description text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.system_issue_report_history TO authenticated;
GRANT ALL ON public.system_issue_report_history TO service_role;

ALTER TABLE public.system_issue_report_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "issue_history_select" ON public.system_issue_report_history
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.system_issue_reports r
      WHERE r.id = report_id
        AND (r.reporter_user_id = auth.uid() OR r.assigned_admin_id = auth.uid()
             OR public.is_admin(auth.uid()) OR public.has_role(auth.uid(),'coordenador'))
    )
  );

CREATE POLICY "issue_history_insert" ON public.system_issue_report_history
  FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid());

CREATE INDEX IF NOT EXISTS idx_issue_history_report ON public.system_issue_report_history(report_id);

-- Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.system_issue_reports;
