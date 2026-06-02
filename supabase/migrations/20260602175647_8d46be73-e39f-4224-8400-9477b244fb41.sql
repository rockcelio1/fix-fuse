
CREATE TABLE IF NOT EXISTS public.role_menu_permissions (
  role public.app_role NOT NULL,
  menu_key text NOT NULL,
  allowed boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  PRIMARY KEY (role, menu_key)
);

GRANT SELECT ON public.role_menu_permissions TO authenticated;
GRANT ALL ON public.role_menu_permissions TO service_role;

ALTER TABLE public.role_menu_permissions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "rmp read authenticated"
  ON public.role_menu_permissions FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "rmp admin manage"
  ON public.role_menu_permissions FOR ALL
  TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

-- Seeds padrão: administrador vê tudo; demais perfis seguem regra atual (adminOnly bloqueado)
INSERT INTO public.role_menu_permissions (role, menu_key, allowed) VALUES
  ('administrador','dashboard',true),
  ('administrador','chamados',true),
  ('administrador','avaliacoes',true),
  ('administrador','email',true),
  ('administrador','saude_backup',true),
  ('administrador','consistencia',true),
  ('administrador','ativos',true),
  ('administrador','conhecimento',true),
  ('administrador','configuracoes',true),
  ('coordenador','dashboard',true),
  ('coordenador','chamados',true),
  ('coordenador','avaliacoes',true),
  ('coordenador','email',false),
  ('coordenador','saude_backup',false),
  ('coordenador','consistencia',false),
  ('coordenador','ativos',true),
  ('coordenador','conhecimento',true),
  ('coordenador','configuracoes',true),
  ('tecnico','dashboard',true),
  ('tecnico','chamados',true),
  ('tecnico','avaliacoes',true),
  ('tecnico','email',false),
  ('tecnico','saude_backup',false),
  ('tecnico','consistencia',false),
  ('tecnico','ativos',true),
  ('tecnico','conhecimento',true),
  ('tecnico','configuracoes',true),
  ('solicitante','dashboard',true),
  ('solicitante','chamados',true),
  ('solicitante','avaliacoes',true),
  ('solicitante','email',false),
  ('solicitante','saude_backup',false),
  ('solicitante','consistencia',false),
  ('solicitante','ativos',true),
  ('solicitante','conhecimento',true),
  ('solicitante','configuracoes',true)
ON CONFLICT (role, menu_key) DO NOTHING;
