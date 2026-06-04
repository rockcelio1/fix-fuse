CREATE TABLE IF NOT EXISTS public.ai_prompt_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  system_prompt TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  actor_id UUID REFERENCES auth.users(id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_prompt_history TO authenticated;
GRANT ALL ON public.ai_prompt_history TO service_role;

ALTER TABLE public.ai_prompt_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage AI prompt history" ON public.ai_prompt_history
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = auth.uid()
      AND (profiles.role = 'admin' OR profiles.role = 'administrador' OR profiles.role = 'administrator' OR profiles.email = 'cpd@facom.com.br')
    )
  );

-- Função para limpar versões antigas mantendo apenas as 10 mais recentes
CREATE OR REPLACE FUNCTION public.cleanup_old_ai_prompts()
RETURNS TRIGGER AS $$
BEGIN
  DELETE FROM public.ai_prompt_history
  WHERE id NOT IN (
    SELECT id FROM public.ai_prompt_history
    ORDER BY created_at DESC
    LIMIT 10
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_cleanup_old_ai_prompts
AFTER INSERT ON public.ai_prompt_history
FOR EACH STATEMENT
EXECUTE FUNCTION public.cleanup_old_ai_prompts();
