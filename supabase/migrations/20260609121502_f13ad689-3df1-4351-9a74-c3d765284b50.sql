-- ============================================================
-- 1) SELECT explícito em public.external_settings
-- ============================================================
DROP POLICY IF EXISTS "Admins select external settings" ON public.external_settings;
CREATE POLICY "Admins select external settings"
ON public.external_settings
FOR SELECT
TO authenticated
USING (public.is_admin(auth.uid()));

-- ============================================================
-- 2) realtime.messages com escopo de tópico
--    Mantém Broadcast/Presence apenas para:
--      - administradores (qualquer tópico)
--      - usuários autenticados em tópicos pessoais "user:<auth.uid()>"
--    postgres_changes continua funcionando: é filtrado pelas RLS
--    das tabelas públicas, não por estas políticas.
-- ============================================================
DROP POLICY IF EXISTS realtime_authenticated_can_use_channels ON realtime.messages;
DROP POLICY IF EXISTS realtime_authenticated_can_publish     ON realtime.messages;
DROP POLICY IF EXISTS realtime_topic_scoped_select           ON realtime.messages;
DROP POLICY IF EXISTS realtime_topic_scoped_insert           ON realtime.messages;

CREATE POLICY realtime_topic_scoped_select
ON realtime.messages
FOR SELECT
TO authenticated
USING (
  public.is_admin(auth.uid())
  OR (realtime.topic() = 'user:' || auth.uid()::text)
);

CREATE POLICY realtime_topic_scoped_insert
ON realtime.messages
FOR INSERT
TO authenticated
WITH CHECK (
  public.is_admin(auth.uid())
  OR (realtime.topic() = 'user:' || auth.uid()::text)
);

-- ============================================================
-- 3) Auditoria de force_password_change
-- ============================================================
CREATE OR REPLACE FUNCTION public.audit_force_password_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_origin text;
  v_action text;
  v_desc text;
BEGIN
  -- Apenas quando a flag mudar de fato
  IF NEW.force_password_change IS NOT DISTINCT FROM OLD.force_password_change THEN
    RETURN NEW;
  END IF;

  IF auth.role() = 'service_role'
     OR current_setting('request.jwt.claim.role', true) = 'service_role' THEN
    v_origin := 'service_role';
  ELSIF v_actor IS NULL THEN
    v_origin := 'sistema';
  ELSIF v_actor = NEW.id THEN
    v_origin := 'usuario';
  ELSIF public.is_admin(v_actor) THEN
    v_origin := 'administrador';
  ELSE
    v_origin := 'outro';
  END IF;

  IF NEW.force_password_change THEN
    v_action := 'force_password_change_enabled';
    v_desc := 'Aviso "trocar senha no próximo logon" ATIVADO (origem: ' || v_origin || ').';
  ELSE
    v_action := 'force_password_change_disabled';
    v_desc := 'Aviso "trocar senha no próximo logon" DESATIVADO (origem: ' || v_origin || ').';
  END IF;

  INSERT INTO public.user_audit_logs (user_id, action, description)
  VALUES (NEW.id, v_action, v_desc);

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_force_password_change ON public.profiles;
CREATE TRIGGER trg_audit_force_password_change
AFTER UPDATE OF force_password_change ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.audit_force_password_change();
