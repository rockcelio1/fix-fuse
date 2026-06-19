
-- 1) Audit log for alert interactions
CREATE TABLE IF NOT EXISTS public.user_alert_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  alert_key text NOT NULL,
  action text NOT NULL, -- shown | dismissed | clicked | auto_closed
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.user_alert_audit_log TO authenticated;
GRANT ALL ON public.user_alert_audit_log TO service_role;

ALTER TABLE public.user_alert_audit_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users insert own alert audit"
  ON public.user_alert_audit_log FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users read own alert audit"
  ON public.user_alert_audit_log FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Admins read all alert audit"
  ON public.user_alert_audit_log FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));

CREATE INDEX IF NOT EXISTS idx_user_alert_audit_log_alert_key_created_at
  ON public.user_alert_audit_log (alert_key, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_alert_audit_log_user_id_created_at
  ON public.user_alert_audit_log (user_id, created_at DESC);

-- 2) Update increment function: use system_alerts config + audit + skip dismissed
CREATE OR REPLACE FUNCTION public.increment_user_alert_view(p_alert_key text, p_max_views integer DEFAULT 3)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.user_alert_views%ROWTYPE;
  v_alert public.system_alerts%ROWTYPE;
  v_effective_max integer := p_max_views;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('view_count', 0, 'should_show', false);
  END IF;

  SELECT * INTO v_alert FROM public.system_alerts WHERE alert_key = p_alert_key;
  IF FOUND THEN
    IF NOT v_alert.enabled OR NOT v_alert.show_on_login THEN
      RETURN jsonb_build_object('view_count', 0, 'should_show', false);
    END IF;
    v_effective_max := v_alert.max_views;
  END IF;

  INSERT INTO public.user_alert_views (user_id, alert_key, view_count, first_viewed_at, last_viewed_at)
  VALUES (v_uid, p_alert_key, 0, now(), now())
  ON CONFLICT (user_id, alert_key) DO NOTHING;

  SELECT * INTO v_row FROM public.user_alert_views
   WHERE user_id = v_uid AND alert_key = p_alert_key;

  IF v_row.dismissed_at IS NOT NULL THEN
    RETURN jsonb_build_object('view_count', v_row.view_count, 'should_show', false, 'dismissed', true);
  END IF;

  IF v_row.view_count >= v_effective_max THEN
    RETURN jsonb_build_object('view_count', v_row.view_count, 'should_show', false);
  END IF;

  UPDATE public.user_alert_views
     SET view_count = view_count + 1,
         first_viewed_at = COALESCE(first_viewed_at, now()),
         last_viewed_at = now()
   WHERE user_id = v_uid AND alert_key = p_alert_key
   RETURNING * INTO v_row;

  INSERT INTO public.user_alert_audit_log (user_id, alert_key, action, metadata)
  VALUES (v_uid, p_alert_key, 'shown', jsonb_build_object('view_count', v_row.view_count, 'max_views', v_effective_max));

  RETURN jsonb_build_object('view_count', v_row.view_count, 'should_show', true, 'max_views', v_effective_max);
END;
$$;

-- 3) Dismiss function (mark as seen)
CREATE OR REPLACE FUNCTION public.dismiss_user_alert(p_alert_key text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', false);
  END IF;

  INSERT INTO public.user_alert_views (user_id, alert_key, view_count, first_viewed_at, last_viewed_at, dismissed_at)
  VALUES (v_uid, p_alert_key, 1, now(), now(), now())
  ON CONFLICT (user_id, alert_key) DO UPDATE
    SET dismissed_at = now(), last_viewed_at = now();

  INSERT INTO public.user_alert_audit_log (user_id, alert_key, action)
  VALUES (v_uid, p_alert_key, 'dismissed');

  RETURN jsonb_build_object('success', true);
END;
$$;

-- 4) List active login alerts for current user (only those that should be shown)
CREATE OR REPLACE FUNCTION public.list_active_login_alerts()
RETURNS TABLE(
  alert_key text,
  title text,
  description text,
  link text,
  max_views integer,
  display_seconds integer,
  view_count integer
)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT sa.alert_key, sa.title, sa.description, sa.link,
         sa.max_views, sa.display_seconds,
         COALESCE(uav.view_count, 0)
    FROM public.system_alerts sa
    LEFT JOIN public.user_alert_views uav
      ON uav.alert_key = sa.alert_key AND uav.user_id = auth.uid()
   WHERE sa.enabled = true
     AND sa.show_on_login = true
     AND COALESCE(uav.dismissed_at IS NULL, true)
     AND COALESCE(uav.view_count, 0) < sa.max_views
   ORDER BY sa.title;
$$;

GRANT EXECUTE ON FUNCTION public.dismiss_user_alert(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_active_login_alerts() TO authenticated;
