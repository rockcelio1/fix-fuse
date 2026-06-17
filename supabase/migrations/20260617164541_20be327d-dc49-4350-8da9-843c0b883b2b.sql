
-- 1) Corrigir search_path em SECURITY DEFINER (is_admin(uuid), is_staff(uuid))
CREATE OR REPLACE FUNCTION public.is_admin(_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = 'administrador'
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.is_staff(_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role IN ('administrador', 'coordenador', 'tecnico')
  );
END;
$$;

-- 2) Corrigir policy quebrada de system_message_settings
DROP POLICY IF EXISTS "Admins can manage message settings" ON public.system_message_settings;
CREATE POLICY "Admins can select message settings"
  ON public.system_message_settings FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));
CREATE POLICY "Admins can insert message settings"
  ON public.system_message_settings FOR INSERT TO authenticated
  WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY "Admins can update message settings"
  ON public.system_message_settings FOR UPDATE TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY "Admins can delete message settings"
  ON public.system_message_settings FOR DELETE TO authenticated
  USING (public.is_admin(auth.uid()));

-- 3) Corrigir as outras policies que usam profiles.role inline (modelo canônico = user_roles via is_admin)
DROP POLICY IF EXISTS "Allow admins to update notification settings" ON public.system_notification_settings;
CREATE POLICY "Admins manage notification settings"
  ON public.system_notification_settings FOR ALL TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "Allow admins to update welcome settings" ON public.welcome_message_settings;
CREATE POLICY "Admins manage welcome settings"
  ON public.welcome_message_settings FOR ALL TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "Admins can view all alerts" ON public.security_alerts;
CREATE POLICY "Admins can view all alerts"
  ON public.security_alerts FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));

-- 4) Remover policy duplicada/inconsistente em auth_provider_settings (canonical via is_admin já existe)
DROP POLICY IF EXISTS "Admin full access for auth_provider_settings" ON public.auth_provider_settings;
CREATE POLICY "Admins manage auth provider settings"
  ON public.auth_provider_settings FOR ALL TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
