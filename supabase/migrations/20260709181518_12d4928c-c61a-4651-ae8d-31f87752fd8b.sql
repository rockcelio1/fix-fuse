
-- ============================================================
-- Etapa 1: Auditoria de Segurança — estrutura aditiva
-- Não altera tabelas existentes. Admin-only.
-- ============================================================

-- 1) security_audit_schedules
CREATE TABLE IF NOT EXISTS public.security_audit_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  frequency TEXT NOT NULL DEFAULT 'monthly',
  day_rule TEXT NOT NULL DEFAULT 'first_business_day',
  time_of_day TIME NOT NULL DEFAULT '08:00',
  timezone TEXT NOT NULL DEFAULT 'America/Sao_Paulo',
  scope JSONB NOT NULL DEFAULT '{}'::jsonb,
  active BOOLEAN NOT NULL DEFAULT true,
  require_admin_approval BOOLEAN NOT NULL DEFAULT true,
  notify_admins BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.security_audit_schedules TO authenticated;
GRANT ALL ON public.security_audit_schedules TO service_role;
ALTER TABLE public.security_audit_schedules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "audit_schedules_admin_all"
  ON public.security_audit_schedules
  FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'administrador'))
  WITH CHECK (public.has_role(auth.uid(), 'administrador'));

-- 2) security_audit_runs
CREATE TABLE IF NOT EXISTS public.security_audit_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  schedule_id UUID REFERENCES public.security_audit_schedules(id) ON DELETE SET NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'running',
  summary TEXT,
  total_findings INT NOT NULL DEFAULT 0,
  p0_count INT NOT NULL DEFAULT 0,
  p1_count INT NOT NULL DEFAULT 0,
  p2_count INT NOT NULL DEFAULT 0,
  p3_count INT NOT NULL DEFAULT 0,
  report_url TEXT,
  triggered_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  mode TEXT NOT NULL DEFAULT 'read_only',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.security_audit_runs TO authenticated;
GRANT ALL ON public.security_audit_runs TO service_role;
ALTER TABLE public.security_audit_runs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "audit_runs_admin_all"
  ON public.security_audit_runs
  FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'administrador'))
  WITH CHECK (public.has_role(auth.uid(), 'administrador'));

-- 3) security_audit_findings
CREATE TABLE IF NOT EXISTS public.security_audit_findings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  audit_run_id UUID REFERENCES public.security_audit_runs(id) ON DELETE SET NULL,
  finding_code TEXT NOT NULL,
  title TEXT NOT NULL,
  priority TEXT NOT NULL CHECK (priority IN ('P0','P1','P2','P3')),
  category TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open','in_progress','fixed','validated','accepted','not_applicable','pending_external')),
  evidence TEXT,
  recommendation TEXT,
  owner UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  due_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_findings_priority ON public.security_audit_findings(priority);
CREATE INDEX IF NOT EXISTS idx_audit_findings_status ON public.security_audit_findings(status);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.security_audit_findings TO authenticated;
GRANT ALL ON public.security_audit_findings TO service_role;
ALTER TABLE public.security_audit_findings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "audit_findings_admin_all"
  ON public.security_audit_findings
  FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'administrador'))
  WITH CHECK (public.has_role(auth.uid(), 'administrador'));

-- 4) security_audit_remediation_logs
CREATE TABLE IF NOT EXISTS public.security_audit_remediation_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  finding_id UUID NOT NULL REFERENCES public.security_audit_findings(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  old_status TEXT,
  new_status TEXT,
  files_changed TEXT[],
  notes TEXT,
  executed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  executed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_remlogs_finding ON public.security_audit_remediation_logs(finding_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.security_audit_remediation_logs TO authenticated;
GRANT ALL ON public.security_audit_remediation_logs TO service_role;
ALTER TABLE public.security_audit_remediation_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "audit_remlogs_admin_all"
  ON public.security_audit_remediation_logs
  FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'administrador'))
  WITH CHECK (public.has_role(auth.uid(), 'administrador'));

-- 5) Trigger updated_at reutilizando função existente ou criando local
CREATE OR REPLACE FUNCTION public.audit_touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_schedules_updated ON public.security_audit_schedules;
CREATE TRIGGER trg_audit_schedules_updated
  BEFORE UPDATE ON public.security_audit_schedules
  FOR EACH ROW EXECUTE FUNCTION public.audit_touch_updated_at();

DROP TRIGGER IF EXISTS trg_audit_findings_updated ON public.security_audit_findings;
CREATE TRIGGER trg_audit_findings_updated
  BEFORE UPDATE ON public.security_audit_findings
  FOR EACH ROW EXECUTE FUNCTION public.audit_touch_updated_at();

-- 6) Seed inicial: agenda mensal + 23 achados da auditoria anterior
INSERT INTO public.security_audit_schedules (name, frequency, day_rule, time_of_day, timezone, scope, active, require_admin_approval, notify_admins)
SELECT 'Auditoria Geral de Segurança Mensal', 'monthly', 'first_business_day', '08:00', 'America/Sao_Paulo',
       '{"checks":["csv_injection","xss","csp","hmac","cors","rate_limit","upload_magic_bytes","onedrive_ssrf","rls_idor","logs","lgpd","backups","secrets","sca","performance","queues","http_errors","admin_creation"]}'::jsonb,
       true, true, true
WHERE NOT EXISTS (SELECT 1 FROM public.security_audit_schedules WHERE name = 'Auditoria Geral de Segurança Mensal');

-- Run inicial marcando a auditoria já executada
INSERT INTO public.security_audit_runs (id, started_at, finished_at, status, summary, total_findings, p0_count, p1_count, p2_count, p3_count, mode)
SELECT '00000000-0000-0000-0000-000000000001'::uuid, now() - interval '1 day', now() - interval '1 day', 'completed',
       'Auditoria inicial consolidada (ciclo 01→10). Modo read-only.',
       23, 1, 6, 10, 6, 'read_only'
WHERE NOT EXISTS (SELECT 1 FROM public.security_audit_runs WHERE id = '00000000-0000-0000-0000-000000000001'::uuid);

INSERT INTO public.security_audit_findings (audit_run_id, finding_code, title, priority, category, status, recommendation)
SELECT '00000000-0000-0000-0000-000000000001'::uuid, code, title, priority, category, status, recommendation
FROM (VALUES
  ('SEC-001','IDOR cross-tenant/department','P0','authorization','pending_external','Validar em staging com 2 tenants distintos; revisar RLS USING/WITH CHECK por department_id.'),
  ('SEC-002','CSV Injection em exportações','P1','injection','open','Criar helper escapeCsvCell e aplicar em todos os exports.'),
  ('SEC-003','XSS potencial em Knowledge Base','P1','xss','open','Garantir sanitizeRichHtml antes de dangerouslySetInnerHTML.'),
  ('SEC-004','CSP em Report-Only','P1','headers','open','Migrar para enforce após mapear origens legítimas.'),
  ('SEC-005','Endpoints públicos sem HMAC','P1','auth','open','HMAC-SHA256 + timestamp em auth-email-hook e send-email.'),
  ('SEC-006','CORS com wildcard','P1','cors','open','Substituir Access-Control-Allow-Origin: * por allowlist.'),
  ('SEC-007','Sem rate limit em edge functions','P1','abuse','open','Implementar rate limit por user/IP/rota.'),
  ('SEC-008','SSRF potencial em onedrive-*','P2','ssrf','open','Validar uploadUrl contra allowlist Microsoft.'),
  ('SEC-009','Upload sem magic bytes/AV','P2','upload','open','Validar assinatura binária e preparar quarentena.'),
  ('SEC-010','Mass assignment em tickets','P2','authorization','open','Criar RPCs específicas e restringir colunas por perfil.'),
  ('SEC-011','Headers HSTS/X-Frame-Options ausentes','P2','headers','pending_external','Configurar no hosting (Cloudflare/Nginx).'),
  ('SEC-012','Trilha de exportação massiva ausente','P2','lgpd','open','Registrar user/filtros/linhas/finalidade em cada export.'),
  ('SEC-013','Registro LGPD art. 37 ausente','P2','lgpd','open','Criar data_processing_records por finalidade.'),
  ('SEC-014','Retenção de dados não documentada','P2','lgpd','open','Tela administrativa por tabela/tipo.'),
  ('SEC-015','jsonError com stack em produção','P2','info_disclosure','open','Helper único: msg genérica ao usuário, log interno com correlation_id.'),
  ('SEC-016','Status page/alertas de fila ausentes','P2','observability','open','Criar security_alerts e monitoramento.'),
  ('SEC-017','Paginação server-side incompleta','P2','performance','open','Aplicar em listagens grandes.'),
  ('SEC-018','SCA/npm audit não integrado','P3','supply_chain','open','Dependabot + npm audit em CI.'),
  ('SEC-019','Logs não pseudonimizados','P3','lgpd','open','Mascarar e-mails/nomes onde não for necessário.'),
  ('SEC-020','Hardening Dockerfile self-host','P3','infra','pending_external','Revisar em deploy self-host.'),
  ('SEC-021','verify_jwt=false não documentado','P3','auth','open','Documentar decisão por função.'),
  ('SEC-022','Source maps em produção (verificar)','P3','info_disclosure','pending_external','Confirmar ausência no build publicado.'),
  ('SEC-023','Runbook de incidente ausente','P3','operations','open','Criar runbook e status page.')
) AS s(code,title,priority,category,status,recommendation)
WHERE NOT EXISTS (
  SELECT 1 FROM public.security_audit_findings WHERE finding_code = s.code
);
