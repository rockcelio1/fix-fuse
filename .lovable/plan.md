## Objetivo

Padronizar rastreamento (correlationId), auditoria, checagem de permissões e feedback em tempo real para as rotinas de manutenção (VACUUM/ANALYZE) e exportação do sistema.

## Mudanças

### 1. Backend — correlationId padronizado
- **`db-maintenance-exec`**: gerar `correlationId` (UUID v4) por requisição, ecoar em todos os `console.log` estruturados e na resposta JSON (sucesso e erro).
- **`export-system`**: já gera correlationId (etapa anterior). Padronizar o formato dos logs: `{ fn, correlationId, level, msg, ...extra }`.
- Cliente passa a propagar `x-correlation-id` quando reenviar — útil para reexecuções via botão "Tentar novamente".

### 2. Auditoria de execuções
- Nova tabela `public.maintenance_audit_log` com:
  - `operation` (vacuum_table | create_index | export_full | export_database)
  - `correlation_id`, `initiated_by`, `params jsonb`, `result jsonb`, `status` (started | succeeded | failed | forbidden)
  - `error_message`, `started_at`, `finished_at`, `duration_ms`
- RLS: admins lêem tudo; ninguém escreve direto (apenas service_role via edge functions).
- `db-maintenance-exec` e `export-system` registram entrada (`started`) e atualizam ao final.
- Nova aba **"Auditoria"** no painel Saúde do Banco lista as últimas 200 execuções com filtros por operação/status e expansão para ver params/result.

### 3. Checagem automática de permissões
- Função SQL `public.db_maint_check_grants(p_tables text[])`:
  - Para cada tabela alvo verifica se `authenticated` possui SELECT/INSERT/UPDATE/DELETE.
  - Retorna `jsonb` com `missing_grants[]` e SQL exato sugerido.
- `db-maintenance-exec` chama essa função antes do VACUUM. Se faltar GRANT → resposta **403** com:
  - `error: "missing_grants"`, `correlationId`
  - `details`: lista de tabelas + privilégios faltantes
  - `fix_sql`: comando GRANT pronto para o admin executar via migração
- Mesma checagem para `create_index`.

### 4. Frontend — erro amigável + retry no VACUUM
- Em `runMaintenance` (admin.database-health.tsx):
  - Tratar respostas estruturadas: `missing_grants` (mostrar tabelas e SQL), `timeout`, `forbidden`, `network` (Failed to fetch).
  - Toast com título amigável + descrição da causa + botão **"Tentar novamente"**.
  - Adicionar timeout de 60s por tabela via `Promise.race` para evitar travamento.

### 5. Status em tempo real na tela Saúde & Backup
- Novo card "Execução atual" exibido quando há run com `status='running'`:
  - Indicador de início, tempo decorrido, tabela atual, progresso (X de N tabelas), barra de progresso.
  - Stream de logs (últimas 20 linhas vindas do `report_json.progress_log[]`).
- `db-maintenance-exec` faz `UPDATE` incremental no `database_maintenance_runs.report_json.progress_log` a cada tabela processada.
- Realtime subscribe em `database_maintenance_runs` filtrado por `id = currentRunId` para atualizar UI sem polling.
- Card persiste tempo de início, tempo de fim e duração total ao concluir.

## Detalhes técnicos

**Schema da nova tabela:**
```sql
CREATE TABLE public.maintenance_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  operation text NOT NULL,
  correlation_id text NOT NULL,
  initiated_by uuid REFERENCES auth.users(id),
  params jsonb DEFAULT '{}'::jsonb,
  result jsonb DEFAULT '{}'::jsonb,
  status text NOT NULL CHECK (status IN ('started','succeeded','failed','forbidden')),
  error_message text,
  started_at timestamptz DEFAULT now(),
  finished_at timestamptz,
  duration_ms integer
);
-- GRANT SELECT TO authenticated; ALL TO service_role; RLS admins-only-read.
```

**Formato de log JSON:** `{"fn":"db-maintenance-exec","correlationId":"...","level":"info","msg":"vacuum_started","table":"tickets"}`

**Resposta 403 padronizada:**
```json
{
  "error": "missing_grants",
  "correlationId": "...",
  "details": [{"table":"tickets","missing":["UPDATE"]}],
  "fix_sql": "GRANT UPDATE ON public.tickets TO authenticated;",
  "message": "Permissões do Data API insuficientes. Aplique o SQL sugerido via migração."
}
```

**Arquivos alterados:**
- Migração nova: tabela `maintenance_audit_log` + função `db_maint_check_grants`.
- `supabase/functions/db-maintenance-exec/index.ts`: correlationId, checagem de grants, auditoria, progress_log incremental.
- `supabase/functions/export-system/index.ts`: padronização de logs e registro em audit log.
- `src/routes/admin.database-health.tsx`: card de execução em tempo real, aba Auditoria, toasts amigáveis com retry, realtime subscribe.
