-- ============= Tabela: user_menu_permissions =============
CREATE TABLE IF NOT EXISTS public.user_menu_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  menu_key text NOT NULL,
  allowed boolean NOT NULL DEFAULT true,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, menu_key)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_menu_permissions TO authenticated;
GRANT ALL ON public.user_menu_permissions TO service_role;

ALTER TABLE public.user_menu_permissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "ump self or admin read" ON public.user_menu_permissions;
CREATE POLICY "ump self or admin read"
  ON public.user_menu_permissions
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "ump admin manage" ON public.user_menu_permissions;
CREATE POLICY "ump admin manage"
  ON public.user_menu_permissions
  FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

CREATE INDEX IF NOT EXISTS idx_ump_user ON public.user_menu_permissions(user_id);

-- ============= Tabela: feature_releases (etiqueta NOVO 12h) =============
CREATE TABLE IF NOT EXISTS public.feature_releases (
  key text PRIMARY KEY,
  released_at timestamptz NOT NULL DEFAULT now(),
  label text,
  ttl_hours integer NOT NULL DEFAULT 12,
  created_by uuid
);

GRANT SELECT ON public.feature_releases TO anon, authenticated;
GRANT ALL ON public.feature_releases TO service_role;

ALTER TABLE public.feature_releases ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "fr read all" ON public.feature_releases;
CREATE POLICY "fr read all"
  ON public.feature_releases
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "fr admin manage" ON public.feature_releases;
CREATE POLICY "fr admin manage"
  ON public.feature_releases
  FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

-- ============= Seed dos lançamentos atuais =============
INSERT INTO public.feature_releases (key, released_at, label, ttl_hours) VALUES
  ('settings.branding', now(), 'Identidade Visual', 12),
  ('settings.users',    now(), 'Menu Usuários',     12)
ON CONFLICT (key) DO NOTHING;

-- ============= Realtime: incluir tabelas na publicação =============
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'public.user_menu_permissions',
    'public.feature_releases',
    'public.profiles',
    'public.user_roles',
    'public.notifications',
    'public.in_app_notifications'
  ] LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE %s', t);
    EXCEPTION
      WHEN duplicate_object THEN NULL;
      WHEN undefined_table THEN NULL;
    END;
  END LOOP;
END $$;