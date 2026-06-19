CREATE TABLE IF NOT EXISTS public.system_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  alert_key text NOT NULL UNIQUE,
  title text NOT NULL,
  description text,
  link text,
  enabled boolean NOT NULL DEFAULT true,
  max_views integer NOT NULL DEFAULT 3,
  display_seconds integer NOT NULL DEFAULT 10,
  show_on_login boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.system_alerts TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.system_alerts TO authenticated;
GRANT ALL ON public.system_alerts TO service_role;

ALTER TABLE public.system_alerts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "All authenticated read system alerts"
  ON public.system_alerts FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Admins insert system alerts"
  ON public.system_alerts FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin(auth.uid()));

CREATE POLICY "Admins update system alerts"
  ON public.system_alerts FOR UPDATE
  TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

CREATE POLICY "Admins delete system alerts"
  ON public.system_alerts FOR DELETE
  TO authenticated
  USING (public.is_admin(auth.uid()));

CREATE TRIGGER system_alerts_touch_updated_at
  BEFORE UPDATE ON public.system_alerts
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

INSERT INTO public.system_alerts (alert_key, title, description, link, enabled, max_views, display_seconds, show_on_login)
VALUES (
  'email_spam_warning',
  'Aviso: e-mails podem chegar no Lixo Eletrônico',
  'Os e-mails enviados pelo sistema podem chegar na pasta Spam ou Lixo Eletrônico do Outlook. O usuário é orientado a marcar como "Não é lixo eletrônico".',
  'https://outlook.cloud.microsoft/mail/junkemail',
  true, 3, 10, true
)
ON CONFLICT (alert_key) DO NOTHING;