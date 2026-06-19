CREATE TABLE public.ai_category_suggestion_logs (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  event text NOT NULL CHECK (event IN ('suggested','accepted','denied','applied','auto_fixed','mismatch_shown')),
  title_preview text,
  suggested_category_id uuid,
  suggested_category_name text,
  suggested_subcategory_id uuid,
  suggested_subcategory_name text,
  chosen_category_id uuid,
  chosen_subcategory_id uuid,
  confidence numeric,
  elapsed_ms integer,
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.ai_category_suggestion_logs TO authenticated;
GRANT ALL ON public.ai_category_suggestion_logs TO service_role;

ALTER TABLE public.ai_category_suggestion_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users insert own ai category logs"
ON public.ai_category_suggestion_logs FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "users view own ai category logs or admin"
ON public.ai_category_suggestion_logs FOR SELECT TO authenticated
USING (auth.uid() = user_id OR public.is_admin(auth.uid()));

CREATE INDEX idx_ai_cat_sugg_logs_user ON public.ai_category_suggestion_logs(user_id);
CREATE INDEX idx_ai_cat_sugg_logs_created ON public.ai_category_suggestion_logs(created_at);