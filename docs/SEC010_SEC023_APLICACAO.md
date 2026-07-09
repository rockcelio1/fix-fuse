# SEC-010..SEC-023 — Como o sistema aplica cada controle

Este documento resume onde cada controle de segurança está implementado, seus
pontos de auditoria e logs gerados. Referência para operadores e auditoria.

## SEC-010 — Mass Assignment em Chamados
- **Onde**: `src/services/tickets.service.ts` — função `guardTicketUpdate`.
- **Como**: allowlist explícita de colunas permitidas em `update`.
- **Auditoria**: alterações registradas em `ticket_history` e `system_audit_logs`.

## SEC-011 — Cabeçalhos de resposta em produção
- **Onde**: `public/_headers` (hosting Lovable) e `deploy/nginx.conf.example`
  (self-host).
- **Aplica**: HSTS, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`,
  `Content-Security-Policy` restritiva.

## SEC-012 — Trilha de exportação de dados
- **Onde**: `supabase/functions/export-system/index.ts`.
- **Log**: cada exportação registra origem, usuário e filtros em
  `maintenance_audit_log` e `export_jobs`.

## SEC-013 — Registro de operações de tratamento (LGPD Art. 37)
- **Tabela**: `public.data_processing_records` (RLS: apenas administradores).
- **UI CRUD**: `/admin/lgpd/registros`.
- **Relatório**: `/admin/lgpd/relatorio` (imprimível, exporta CSV).

## SEC-014 — Retenção e expurgo de dados
- **Tabela**: `public.data_retention_policies`.
- **UI CRUD**: `/admin/lgpd/retencao`.
- **Funções SQL**:
  - `apply_retention_policy(_policy_id)` — expurgo manual (admin) ou pela UI (botão ▶).
  - `run_all_auto_retention_policies()` — expurgo em lote, ideal para `pg_cron` diário.
- **Allowlist de tabelas**: `auth_logs`, `system_logs`, `notification_logs`,
  `ai_chat_logs`, `email_send_logs`, `security_audit_remediation_logs`,
  `sla_audit_logs`, `system_audit_logs`, `storage_audit_logs`,
  `notification_delivery_queue`, entre outras.
- **Log**: cada execução grava em `maintenance_audit_log` com `deleted` e
  `retention_days`, além de atualizar `last_purge_at`.
- **Agendamento sugerido** (executar via cron/pg_cron a 03:00 diariamente):
  ```sql
  select cron.schedule(
    'lgpd-retention-daily',
    '0 3 * * *',
    $$ select public.run_all_auto_retention_policies(); $$
  );
  ```

## SEC-015 — Vazamento de stack em respostas
- **Onde**: `supabase/functions/_shared/http.ts` — helper `scrubExtra`.
- **Efeito**: remove `stack`, `cause`, `sql`, `query` de respostas HTTP,
  mantendo-os apenas em logs internos.

## SEC-016 — Alertas de segurança
- **Onde**: `security_alerts`, `system_alerts` e painel de auditoria.
- **UI**: `/configuracoes/auditoria-seguranca` — cartões clicáveis, filtros
  por prioridade/status/categoria e exportação CSV.

## SEC-017 — Paginação de listagens sensíveis
- **Onde**: `src/services/tickets.service.ts`, `notifications.service.ts` —
  limites default aplicados e `range()` nas queries de listagem.

## SEC-018 — Verificação de dependências
- **Onde**: `.github/workflows/security.yml` executa `npm audit` a cada push.
- **Dependabot**: `.github/dependabot.yml`.

## SEC-019 — Pseudonimização em logs
- **Onde**: `src/lib/security/pseudonymize.ts` — helpers `maskEmail`, `maskName`,
  `maskPhone`.
- **Aplicação**: `console.*` de auditoria e Edge Functions.

## SEC-020 — Hardening de deploy self-host
- **Onde**: `deploy/Dockerfile` (multi-stage, non-root, `HEALTHCHECK`).
- **Nginx**: `deploy/nginx.conf.example` com CSP, HSTS e limites de body.

## SEC-021 — Mapa de `verify_jwt` por Edge Function
- **Onde**: `docs/SECURITY_VERIFY_JWT.md` e `supabase/config.toml`.

## SEC-022 — Guarda de administrador em endpoints sensíveis
- **Onde**: `supabase/functions/_shared/auth-guard.ts` — `requireAuth({ requireAdmin: true })`.

## SEC-023 — Runbook de resposta a incidentes
- **Onde**: `docs/RUNBOOK_INCIDENTE.md`.

---

## Painel de Auditoria — recursos
- Cartões (Total, Corrigidos, P0, P1) e badges de status **clicáveis**: filtram a aba Achados.
- Aba **Achados**: busca, filtros por prioridade/status/categoria, botão **Corrigir**
  (mostra recomendação, evidência, permite marcar como *Em correção* ou *Corrigido*).
- **Exportar CSV** aplica os filtros ativos.
- Toda mudança de status vira registro em `security_audit_remediation_logs`
  (aba **Logs** do painel).
