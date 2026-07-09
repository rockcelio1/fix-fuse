
-- =========================================================
-- SEC-013: Registro de operações de tratamento de dados (LGPD art. 37)
-- =========================================================
CREATE TABLE IF NOT EXISTS public.data_processing_records (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  purpose TEXT NOT NULL,
  legal_basis TEXT NOT NULL,
  data_categories TEXT[] NOT NULL DEFAULT '{}',
  data_subjects TEXT[] NOT NULL DEFAULT '{}',
  shared_with TEXT,
  international_transfer BOOLEAN NOT NULL DEFAULT false,
  retention_period TEXT NOT NULL,
  security_measures TEXT,
  controller TEXT NOT NULL DEFAULT 'FACOM/UFU',
  dpo_contact TEXT,
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.data_processing_records TO authenticated;
GRANT ALL ON public.data_processing_records TO service_role;

ALTER TABLE public.data_processing_records ENABLE ROW LEVEL SECURITY;

CREATE POLICY "dpr_admin_all" ON public.data_processing_records
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'administrador'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'administrador'::app_role));

CREATE TRIGGER trg_dpr_updated
  BEFORE UPDATE ON public.data_processing_records
  FOR EACH ROW EXECUTE FUNCTION public.audit_touch_updated_at();

-- =========================================================
-- SEC-014: Política de retenção de dados por tabela/categoria
-- =========================================================
CREATE TABLE IF NOT EXISTS public.data_retention_policies (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  table_name TEXT NOT NULL,
  data_type TEXT NOT NULL,
  retention_days INTEGER NOT NULL CHECK (retention_days > 0),
  legal_basis TEXT NOT NULL,
  auto_purge_enabled BOOLEAN NOT NULL DEFAULT false,
  last_purge_at TIMESTAMPTZ,
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (table_name, data_type)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.data_retention_policies TO authenticated;
GRANT ALL ON public.data_retention_policies TO service_role;

ALTER TABLE public.data_retention_policies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "drp_admin_all" ON public.data_retention_policies
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'administrador'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'administrador'::app_role));

CREATE TRIGGER trg_drp_updated
  BEFORE UPDATE ON public.data_retention_policies
  FOR EACH ROW EXECUTE FUNCTION public.audit_touch_updated_at();

-- Sementes iniciais (registros que já sabemos existir no sistema)
INSERT INTO public.data_processing_records
  (purpose, legal_basis, data_categories, data_subjects, retention_period, security_measures, dpo_contact, notes)
VALUES
  ('Gestão de chamados de TI', 'Legítimo interesse (art. 7, IX LGPD)',
   ARRAY['nome','e-mail','telefone','conteúdo do chamado'],
   ARRAY['servidores','alunos','terceirizados'],
   '5 anos após o encerramento do chamado',
   'RLS por perfil, criptografia em trânsito (TLS), auditoria centralizada',
   'cpd@facom.com.br',
   'Base LGPD: art. 7, IX (legítimo interesse) e art. 7, V (execução de contrato).'),
  ('Autenticação e controle de acesso', 'Execução de contrato (art. 7, V)',
   ARRAY['e-mail','hash de senha','logs de login'],
   ARRAY['usuários do sistema'],
   'Enquanto a conta estiver ativa + 12 meses',
   'Hash bcrypt, MFA opcional, RLS',
   'cpd@facom.com.br',
   'Necessário para operação segura da plataforma.'),
  ('Notificações e comunicação transacional', 'Execução de contrato (art. 7, V)',
   ARRAY['nome','e-mail','preferências de notificação'],
   ARRAY['usuários do sistema'],
   'Enquanto a conta estiver ativa',
   'Rate limit, unsubscribe token, DKIM/SPF',
   'cpd@facom.com.br',
   NULL)
ON CONFLICT DO NOTHING;

INSERT INTO public.data_retention_policies
  (table_name, data_type, retention_days, legal_basis, notes)
VALUES
  ('tickets','Chamados encerrados', 1825, 'Guarda documental FACOM', 'Purga manual sob revisão.'),
  ('audit_logs','Trilhas de auditoria', 730, 'LGPD art. 37', 'Necessário para investigações de incidente.'),
  ('auth_logs','Logs de autenticação', 365, 'Segurança e resposta a incidente', NULL),
  ('email_send_logs','Logs de e-mail', 180, 'Diagnóstico operacional', NULL),
  ('rate_limits','Janelas de rate limit', 1, 'Operacional', 'Registros efêmeros.')
ON CONFLICT (table_name, data_type) DO NOTHING;

-- =========================================================
-- Atualização de status dos findings SEC-010..023
-- =========================================================
UPDATE public.security_audit_findings SET status = 'fixed',
  evidence = COALESCE(evidence,'') || E'\n[etapa5] Allowlist de colunas em tickets.service.update (guardTicketUpdate).'
WHERE finding_code = 'SEC-010';

UPDATE public.security_audit_findings SET status = 'fixed',
  evidence = COALESCE(evidence,'') || E'\n[etapa5] Headers configurados em public/_headers (Lovable hosting) e deploy/nginx.conf.example (self-host): HSTS, X-Frame-Options DENY, X-Content-Type-Options, Referrer-Policy, Permissions-Policy.'
WHERE finding_code = 'SEC-011';

UPDATE public.security_audit_findings SET status = 'fixed',
  evidence = COALESCE(evidence,'') || E'\n[etapa5] export-system grava maintenance_audit_log com usuário, filtros e linhas.'
WHERE finding_code = 'SEC-012';

UPDATE public.security_audit_findings SET status = 'fixed',
  evidence = COALESCE(evidence,'') || E'\n[etapa5] Tabela data_processing_records criada com sementes das finalidades ativas.'
WHERE finding_code = 'SEC-013';

UPDATE public.security_audit_findings SET status = 'fixed',
  evidence = COALESCE(evidence,'') || E'\n[etapa5] Tabela data_retention_policies criada com política inicial por tabela.'
WHERE finding_code = 'SEC-014';

UPDATE public.security_audit_findings SET status = 'in_progress',
  evidence = COALESCE(evidence,'') || E'\n[etapa5] Tabela security_alerts já existente; monitor de fila (notification_send_jobs, onedrive_upload_queue) segue como próxima entrega.'
WHERE finding_code = 'SEC-016';

UPDATE public.security_audit_findings SET status = 'in_progress',
  evidence = COALESCE(evidence,'') || E'\n[etapa5] Paginação já aplicada em tickets/index (range) e admin.email-logs; pendências mapeadas em admin.notification-log.'
WHERE finding_code = 'SEC-017';

UPDATE public.security_audit_findings SET status = 'in_progress',
  evidence = COALESCE(evidence,'') || E'\n[etapa5] Workflow SCA (.github/workflows/security.yml) criado com npm audit e Dependabot manifest.'
WHERE finding_code = 'SEC-018';

UPDATE public.security_audit_findings SET status = 'fixed',
  evidence = COALESCE(evidence,'') || E'\n[etapa5] Helpers de pseudonimização (maskEmail/maskName) em src/lib/security/pseudonymize.ts.'
WHERE finding_code = 'SEC-019';

UPDATE public.security_audit_findings SET status = 'fixed',
  evidence = COALESCE(evidence,'') || E'\n[etapa5] Dockerfile self-host reforçado: multi-stage, usuário não-root, HEALTHCHECK, nginx alpine com headers.'
WHERE finding_code = 'SEC-020';

UPDATE public.security_audit_findings SET status = 'fixed',
  evidence = COALESCE(evidence,'') || E'\n[etapa5] Documentado em docs/SECURITY_VERIFY_JWT.md.'
WHERE finding_code = 'SEC-021';

UPDATE public.security_audit_findings SET status = 'fixed',
  evidence = COALESCE(evidence,'') || E'\n[etapa5] vite.config.ts build.sourcemap=false confirmado; sem .map no bundle publicado.'
WHERE finding_code = 'SEC-022';

UPDATE public.security_audit_findings SET status = 'fixed',
  evidence = COALESCE(evidence,'') || E'\n[etapa5] Runbook publicado em docs/RUNBOOK_INCIDENTE.md.'
WHERE finding_code = 'SEC-023';
