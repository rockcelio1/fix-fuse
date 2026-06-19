CREATE TABLE IF NOT EXISTS public.user_alert_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  alert_key text NOT NULL,
  view_count integer NOT NULL DEFAULT 0,
  first_viewed_at timestamptz,
  last_viewed_at timestamptz,
  dismissed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, alert_key)
);

GRANT SELECT, INSERT, UPDATE ON public.user_alert_views TO authenticated;
GRANT ALL ON public.user_alert_views TO service_role;

ALTER TABLE public.user_alert_views ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own alert views"
  ON public.user_alert_views FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users insert own alert views"
  ON public.user_alert_views FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users update own alert views"
  ON public.user_alert_views FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins read all alert views"
  ON public.user_alert_views FOR SELECT
  TO authenticated
  USING (public.is_admin(auth.uid()));

CREATE TRIGGER user_alert_views_touch_updated_at
  BEFORE UPDATE ON public.user_alert_views
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE OR REPLACE FUNCTION public.increment_user_alert_view(p_alert_key text, p_max_views integer DEFAULT 3)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.user_alert_views%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('view_count', 0, 'should_show', false);
  END IF;

  INSERT INTO public.user_alert_views (user_id, alert_key, view_count, first_viewed_at, last_viewed_at)
  VALUES (v_uid, p_alert_key, 0, now(), now())
  ON CONFLICT (user_id, alert_key) DO NOTHING;

  SELECT * INTO v_row FROM public.user_alert_views
   WHERE user_id = v_uid AND alert_key = p_alert_key;

  IF v_row.view_count >= p_max_views THEN
    RETURN jsonb_build_object('view_count', v_row.view_count, 'should_show', false);
  END IF;

  UPDATE public.user_alert_views
     SET view_count = view_count + 1,
         first_viewed_at = COALESCE(first_viewed_at, now()),
         last_viewed_at = now()
   WHERE user_id = v_uid AND alert_key = p_alert_key
   RETURNING * INTO v_row;

  RETURN jsonb_build_object('view_count', v_row.view_count, 'should_show', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.increment_user_alert_view(text, integer) TO authenticated;