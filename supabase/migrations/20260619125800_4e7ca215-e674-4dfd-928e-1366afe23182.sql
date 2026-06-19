-- Shared AI-generated guides (one per topic, shared by all users)
CREATE TABLE IF NOT EXISTS public.help_ai_guides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topic text NOT NULL UNIQUE,
  title text NOT NULL,
  content text NOT NULL,
  generated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.help_ai_guides TO anon, authenticated;
GRANT INSERT, UPDATE ON public.help_ai_guides TO authenticated;
GRANT ALL ON public.help_ai_guides TO service_role;

ALTER TABLE public.help_ai_guides ENABLE ROW LEVEL SECURITY;

CREATE POLICY "help_ai_guides_read_all" ON public.help_ai_guides
  FOR SELECT USING (true);
CREATE POLICY "help_ai_guides_insert_auth" ON public.help_ai_guides
  FOR INSERT TO authenticated WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "help_ai_guides_update_admin" ON public.help_ai_guides
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'administrador'))
  WITH CHECK (public.has_role(auth.uid(), 'administrador'));

-- Feedback per guide
CREATE TABLE IF NOT EXISTS public.help_guide_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topic text NOT NULL,
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.help_guide_feedback TO authenticated;
GRANT ALL ON public.help_guide_feedback TO service_role;

ALTER TABLE public.help_guide_feedback ENABLE ROW LEVEL SECURITY;

CREATE POLICY "help_guide_feedback_insert_self" ON public.help_guide_feedback
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "help_guide_feedback_select_self_or_admin" ON public.help_guide_feedback
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'administrador'));