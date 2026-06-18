CREATE TABLE public.report_exports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  period_days integer NOT NULL,
  data_types text[] NOT NULL DEFAULT '{}',
  filters jsonb NOT NULL DEFAULT '{}'::jsonb,
  summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.report_exports TO authenticated;
GRANT ALL ON public.report_exports TO service_role;

ALTER TABLE public.report_exports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own report exports"
  ON public.report_exports
  FOR ALL
  TO authenticated
  USING (
    auth.uid() = user_id
    OR public.has_role(auth.uid(), 'administrador')
    OR public.has_role(auth.uid(), 'coordenador')
  )
  WITH CHECK (
    auth.uid() = user_id
    OR public.has_role(auth.uid(), 'administrador')
    OR public.has_role(auth.uid(), 'coordenador')
  );

CREATE INDEX idx_report_exports_user_created ON public.report_exports(user_id, created_at DESC);