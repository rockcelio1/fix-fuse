
CREATE INDEX IF NOT EXISTS idx_system_alerts_enabled_login
  ON public.system_alerts (enabled, show_on_login) WHERE enabled = true AND show_on_login = true;

CREATE INDEX IF NOT EXISTS idx_user_alert_views_alert_key_last_viewed
  ON public.user_alert_views (alert_key, last_viewed_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_alert_views_user_dismissed
  ON public.user_alert_views (user_id, dismissed_at);

CREATE INDEX IF NOT EXISTS idx_user_alert_audit_user_alert_created
  ON public.user_alert_audit_log (user_id, alert_key, created_at DESC);
