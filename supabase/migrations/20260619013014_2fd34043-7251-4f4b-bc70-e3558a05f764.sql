
CREATE TABLE public.storage_integration_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL DEFAULT 'onedrive',
  status text NOT NULL DEFAULT 'disconnected',
  account_label text,
  tenant_label text,
  drive_id text,
  root_folder_path text,
  root_folder_item_id text,
  fallback_mode text NOT NULL DEFAULT 'system_default',
  last_verified_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT storage_integration_settings_fallback_mode_chk
    CHECK (fallback_mode IN ('disabled','system_default'))
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.storage_integration_settings TO authenticated;
GRANT ALL ON public.storage_integration_settings TO service_role;
ALTER TABLE public.storage_integration_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admins manage storage settings"
  ON public.storage_integration_settings FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'administrador'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'administrador'::public.app_role));

CREATE TABLE public.storage_feature_routes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  feature_key text NOT NULL UNIQUE,
  feature_label text NOT NULL,
  provider text NOT NULL DEFAULT 'inherit',
  folder_template text,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT storage_feature_routes_provider_chk
    CHECK (provider IN ('inherit','system_default','onedrive','disabled'))
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.storage_feature_routes TO authenticated;
GRANT ALL ON public.storage_feature_routes TO service_role;
ALTER TABLE public.storage_feature_routes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admins manage feature routes"
  ON public.storage_feature_routes FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'administrador'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'administrador'::public.app_role));
CREATE POLICY "authenticated read feature routes"
  ON public.storage_feature_routes FOR SELECT TO authenticated
  USING (true);

CREATE TABLE public.storage_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type text NOT NULL,
  actor_user_id uuid,
  related_entity_type text,
  related_entity_id text,
  provider text,
  folder_path text,
  drive_item_id text,
  duration_ms integer,
  error_code text,
  message text,
  correlation_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.storage_audit_logs TO authenticated;
GRANT ALL ON public.storage_audit_logs TO service_role;
ALTER TABLE public.storage_audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admins read storage audit"
  ON public.storage_audit_logs FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'administrador'::public.app_role));
CREATE INDEX storage_audit_logs_created_at_idx
  ON public.storage_audit_logs (created_at DESC);

ALTER TABLE public.ticket_attachments
  ADD COLUMN IF NOT EXISTS storage_provider text NOT NULL DEFAULT 'system_default',
  ADD COLUMN IF NOT EXISTS onedrive_drive_id text,
  ADD COLUMN IF NOT EXISTS onedrive_item_id text,
  ADD COLUMN IF NOT EXISTS onedrive_web_url text,
  ADD COLUMN IF NOT EXISTS storage_provider_requested text,
  ADD COLUMN IF NOT EXISTS storage_provider_effective text,
  ADD COLUMN IF NOT EXISTS fallback_reason text,
  ADD COLUMN IF NOT EXISTS checksum_sha256 text;

CREATE OR REPLACE FUNCTION public.storage_touch_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

CREATE TRIGGER storage_integration_settings_touch
  BEFORE UPDATE ON public.storage_integration_settings
  FOR EACH ROW EXECUTE FUNCTION public.storage_touch_updated_at();

CREATE TRIGGER storage_feature_routes_touch
  BEFORE UPDATE ON public.storage_feature_routes
  FOR EACH ROW EXECUTE FUNCTION public.storage_touch_updated_at();

INSERT INTO public.storage_feature_routes (feature_key, feature_label, provider, folder_template)
VALUES
  ('ticket_attachment','Anexo de chamado','inherit','Chamados/{ano}/{numero_chamado}/Abertura'),
  ('ticket_comment_attachment','Anexo/print de comentário','inherit','Chamados/{ano}/{numero_chamado}/Comentarios')
ON CONFLICT (feature_key) DO NOTHING;
