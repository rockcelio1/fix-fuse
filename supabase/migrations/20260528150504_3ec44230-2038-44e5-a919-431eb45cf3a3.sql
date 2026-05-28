-- Garantir que a função is_admin_user exista e funcione corretamente
CREATE OR REPLACE FUNCTION public.is_admin_user()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.user_roles 
    WHERE user_id = auth.uid() 
    AND role IN ('admin', 'administrador', 'coordenador')
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Ajustar RLS para email_send_logs
ALTER TABLE public.email_send_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins podem ver todos os logs de e-mail"
ON public.email_send_logs
FOR SELECT
TO authenticated
USING (public.is_admin_user());

CREATE POLICY "Sistema pode inserir logs de e-mail"
ON public.email_send_logs
FOR INSERT
TO service_role
WITH CHECK (true);

-- Ajustar RLS para knowledge_articles
ALTER TABLE public.knowledge_articles ENABLE ROW LEVEL SECURITY;

-- Se a política de visualização pública não existir, criamos
DO $$ 
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'knowledge_articles' AND policyname = 'Artigos publicados são visíveis por todos') THEN
    CREATE POLICY "Artigos publicados são visíveis por todos"
    ON public.knowledge_articles
    FOR SELECT
    TO authenticated
    USING (is_published = true OR public.is_admin_user());
  END IF;
END $$;

-- Política de edição para admins
CREATE POLICY "Admins podem inserir artigos"
ON public.knowledge_articles
FOR INSERT
TO authenticated
WITH CHECK (public.is_admin_user());

CREATE POLICY "Admins podem atualizar artigos"
ON public.knowledge_articles
FOR UPDATE
TO authenticated
USING (public.is_admin_user());

CREATE POLICY "Admins podem deletar artigos"
ON public.knowledge_articles
FOR DELETE
TO authenticated
USING (public.is_admin_user());

-- Ajustar RLS para knowledge_categories
ALTER TABLE public.knowledge_categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Categorias são visíveis por todos"
ON public.knowledge_categories
FOR SELECT
TO authenticated
USING (true);

CREATE POLICY "Admins podem gerenciar categorias"
ON public.knowledge_categories
FOR ALL
TO authenticated
USING (public.is_admin_user())
WITH CHECK (public.is_admin_user());

-- Conceder permissões para authenticated e service_role
GRANT ALL ON public.knowledge_articles TO authenticated;
GRANT ALL ON public.knowledge_articles TO service_role;
GRANT ALL ON public.knowledge_categories TO authenticated;
GRANT ALL ON public.knowledge_categories TO service_role;
GRANT ALL ON public.email_send_logs TO authenticated;
GRANT ALL ON public.email_send_logs TO service_role;
