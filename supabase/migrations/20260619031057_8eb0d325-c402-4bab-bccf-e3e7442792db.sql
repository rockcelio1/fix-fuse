
-- Módulo SLA — migração aditiva

CREATE TABLE IF NOT EXISTS public.sla_urgency_levels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL UNIQUE,
  name text NOT NULL,
  description text,
  color text NOT NULL,
  sla_hours numeric NOT NULL CHECK (sla_hours > 0),
  legend text,
  display_order int NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.sla_urgency_levels TO anon, authenticated;
GRANT ALL ON public.sla_urgency_levels TO service_role;
ALTER TABLE public.sla_urgency_levels ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sla_urgency_levels_read_all" ON public.sla_urgency_levels FOR SELECT USING (true);
CREATE POLICY "sla_urgency_levels_admin_write" ON public.sla_urgency_levels FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'administrador'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'administrador'::app_role));

CREATE TABLE IF NOT EXISTS public.sla_business_hours (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  day_of_week int NOT NULL UNIQUE CHECK (day_of_week BETWEEN 0 AND 6),
  start_time time,
  end_time time,
  is_active boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.sla_business_hours TO anon, authenticated;
GRANT ALL ON public.sla_business_hours TO service_role;
ALTER TABLE public.sla_business_hours ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sla_business_hours_read_all" ON public.sla_business_hours FOR SELECT USING (true);
CREATE POLICY "sla_business_hours_admin_write" ON public.sla_business_hours FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'administrador'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'administrador'::app_role));

CREATE TABLE IF NOT EXISTS public.sla_holidays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  holiday_date date NOT NULL UNIQUE,
  description text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.sla_holidays TO authenticated;
GRANT ALL ON public.sla_holidays TO service_role;
ALTER TABLE public.sla_holidays ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sla_holidays_read_all" ON public.sla_holidays FOR SELECT TO authenticated USING (true);
CREATE POLICY "sla_holidays_admin_write" ON public.sla_holidays FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'administrador'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'administrador'::app_role));

CREATE TABLE IF NOT EXISTS public.sla_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ai_classification_enabled boolean NOT NULL DEFAULT true,
  ai_min_confidence numeric NOT NULL DEFAULT 0.70 CHECK (ai_min_confidence BETWEEN 0 AND 1),
  allow_user_override_ai boolean NOT NULL DEFAULT true,
  high_priority_popup_enabled boolean NOT NULL DEFAULT true,
  recalculate_on_urgency_change boolean NOT NULL DEFAULT true,
  notify_requester_on_admin_change boolean NOT NULL DEFAULT true,
  near_due_threshold_percent numeric NOT NULL DEFAULT 0.20,
  singleton boolean NOT NULL DEFAULT true UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.sla_settings TO authenticated;
GRANT ALL ON public.sla_settings TO service_role;
ALTER TABLE public.sla_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sla_settings_read_all" ON public.sla_settings FOR SELECT TO authenticated USING (true);
CREATE POLICY "sla_settings_admin_write" ON public.sla_settings FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'administrador'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'administrador'::app_role));

CREATE TABLE IF NOT EXISTS public.sla_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid,
  user_id uuid,
  admin_user_id uuid,
  event text NOT NULL,
  old_urgency text,
  new_urgency text,
  old_due_at timestamptz,
  new_due_at timestamptz,
  source text,
  ai_confidence numeric,
  reason text,
  metadata jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.sla_audit_logs TO authenticated;
GRANT ALL ON public.sla_audit_logs TO service_role;
ALTER TABLE public.sla_audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sla_audit_logs_admin_read" ON public.sla_audit_logs FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'administrador'::app_role));
CREATE POLICY "sla_audit_logs_insert_auth" ON public.sla_audit_logs FOR INSERT TO authenticated WITH CHECK (true);
CREATE INDEX IF NOT EXISTS idx_sla_audit_logs_ticket ON public.sla_audit_logs(ticket_id);
CREATE INDEX IF NOT EXISTS idx_sla_audit_logs_event ON public.sla_audit_logs(event);
CREATE INDEX IF NOT EXISTS idx_sla_audit_logs_created ON public.sla_audit_logs(created_at DESC);

ALTER TABLE public.tickets
  ADD COLUMN IF NOT EXISTS urgency text,
  ADD COLUMN IF NOT EXISTS urgency_label text,
  ADD COLUMN IF NOT EXISTS urgency_color text,
  ADD COLUMN IF NOT EXISTS sla_hours numeric,
  ADD COLUMN IF NOT EXISTS sla_due_at timestamptz,
  ADD COLUMN IF NOT EXISTS sla_started_at timestamptz,
  ADD COLUMN IF NOT EXISTS sla_status text,
  ADD COLUMN IF NOT EXISTS sla_calculated_using_business_hours boolean,
  ADD COLUMN IF NOT EXISTS urgency_selected_by uuid,
  ADD COLUMN IF NOT EXISTS urgency_selected_source text,
  ADD COLUMN IF NOT EXISTS urgency_ai_confidence numeric,
  ADD COLUMN IF NOT EXISTS urgency_ai_reason text,
  ADD COLUMN IF NOT EXISTS urgency_user_confirmed_high_priority boolean,
  ADD COLUMN IF NOT EXISTS urgency_admin_reviewed boolean,
  ADD COLUMN IF NOT EXISTS urgency_admin_changed_by uuid,
  ADD COLUMN IF NOT EXISTS urgency_admin_changed_at timestamptz,
  ADD COLUMN IF NOT EXISTS urgency_admin_change_reason text;

CREATE INDEX IF NOT EXISTS idx_tickets_urgency ON public.tickets(urgency);
CREATE INDEX IF NOT EXISTS idx_tickets_sla_due_at ON public.tickets(sla_due_at);

CREATE OR REPLACE FUNCTION public.sla_set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;

DROP TRIGGER IF EXISTS trg_sla_urgency_levels_updated ON public.sla_urgency_levels;
CREATE TRIGGER trg_sla_urgency_levels_updated BEFORE UPDATE ON public.sla_urgency_levels
  FOR EACH ROW EXECUTE FUNCTION public.sla_set_updated_at();
DROP TRIGGER IF EXISTS trg_sla_business_hours_updated ON public.sla_business_hours;
CREATE TRIGGER trg_sla_business_hours_updated BEFORE UPDATE ON public.sla_business_hours
  FOR EACH ROW EXECUTE FUNCTION public.sla_set_updated_at();
DROP TRIGGER IF EXISTS trg_sla_settings_updated ON public.sla_settings;
CREATE TRIGGER trg_sla_settings_updated BEFORE UPDATE ON public.sla_settings
  FOR EACH ROW EXECUTE FUNCTION public.sla_set_updated_at();

INSERT INTO public.sla_urgency_levels (key, name, description, color, sla_hours, legend, display_order) VALUES
  ('baixa',   'Baixa',   'Solicitação simples ou sem impacto imediato.',                 '#22c55e', 32, 'Solicitação simples ou sem impacto imediato.', 1),
  ('media',   'Média',   'Impacto parcial com possibilidade de continuidade.',           '#eab308', 16, 'Impacto parcial, mas com possibilidade de continuidade.', 2),
  ('alta',    'Alta',    'Usuário ou setor impedido de trabalhar.',                      '#f97316',  8, 'Usuário ou setor impedido de trabalhar.', 3),
  ('critica', 'Crítica', 'Parada geral, risco operacional ou vários usuários afetados.', '#ef4444',  2, 'Parada geral, risco operacional ou vários usuários afetados.', 4)
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.sla_business_hours (day_of_week, start_time, end_time, is_active) VALUES
  (0, NULL, NULL, false),
  (1, '07:15', '17:00', true),
  (2, '07:15', '17:00', true),
  (3, '07:15', '17:00', true),
  (4, '07:15', '17:00', true),
  (5, '07:15', '16:00', true),
  (6, NULL, NULL, false)
ON CONFLICT (day_of_week) DO NOTHING;

INSERT INTO public.sla_settings (singleton) VALUES (true) ON CONFLICT (singleton) DO NOTHING;

INSERT INTO public.system_feature_releases (feature_key, label, description, route, expires_after_days, active) VALUES
  ('sla_module',       'NOVO', 'Módulo de SLA: urgência obrigatória, IA, cores e expediente.', '/tickets/new', 7, true),
  ('sla_admin_config', 'NOVO', 'Configurações administrativas de SLA.',                         '/admin/sla',  7, true)
ON CONFLICT (feature_key) DO NOTHING;
