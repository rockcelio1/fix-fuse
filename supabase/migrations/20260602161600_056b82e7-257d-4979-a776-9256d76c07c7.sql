-- 1) Permitir que administradores insiram registros de auditoria.
--    Sem esta policy, qualquer ação em massa que registra log estava
--    falhando silenciosamente (RLS bloqueando o INSERT), o que fazia
--    operações em massa parecerem "não funcionar".
CREATE POLICY "Admins can insert audit logs"
ON public.user_audit_logs
FOR INSERT
TO authenticated
WITH CHECK (
  public.is_admin(auth.uid())
  OR (created_by = auth.uid())
  OR (user_id = auth.uid())
);

-- 2) Habilitar atualizações em tempo real completas para várias tabelas
--    importantes do sistema. REPLICA IDENTITY FULL garante que UPDATE/DELETE
--    enviem o registro completo via Realtime, evitando telas desatualizadas.
ALTER TABLE public.profiles REPLICA IDENTITY FULL;
ALTER TABLE public.user_roles REPLICA IDENTITY FULL;
ALTER TABLE public.user_menu_permissions REPLICA IDENTITY FULL;
ALTER TABLE public.tickets REPLICA IDENTITY FULL;
ALTER TABLE public.user_audit_logs REPLICA IDENTITY FULL;

-- 3) Adicionar tabelas relevantes à publicação de Realtime para que as
--    alterações sejam refletidas instantaneamente na interface.
DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.user_audit_logs;
  EXCEPTION WHEN duplicate_object THEN NULL; END;

  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.assets;
  EXCEPTION WHEN duplicate_object THEN NULL; END;

  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.knowledge_articles;
  EXCEPTION WHEN duplicate_object THEN NULL; END;

  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.participants;
  EXCEPTION WHEN duplicate_object THEN NULL; END;
END $$;