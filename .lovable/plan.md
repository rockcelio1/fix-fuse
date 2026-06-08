## Objetivo

Adicionar um módulo "Administração → Saúde do Sistema → Banco de Dados" totalmente novo, que executa apenas operações seguras (backup → diagnóstico → ANALYZE / VACUUM comum → recomendações), bloqueando comandos destrutivos e nunca apagando dados. Nenhuma tabela, rota, RLS, fluxo de login, e-mail, chamados ou notificações já existentes é alterada.

## Princípios de segurança aplicados em todo o módulo

- Toda execução exige backup concluído e validado por checksum antes de qualquer escrita.
- Lista negra de comandos no edge function: `DROP`, `TRUNCATE`, `DELETE` sem `WHERE`, `ALTER ... DROP`, `REINDEX`, `VACUUM FULL`, `CLUSTER`, alterações em `auth.*`, `storage.*`, `pg_policies`, `pg_roles`. Qualquer SQL gerado passa por um whitelist (`ANALYZE`, `VACUUM` sem FULL, `CREATE INDEX [CONCURRENTLY]`).
- Toda ação é precedida de confirmação explícita no UI e registrada em `system_logs` + `database_maintenance_runs`.
- Operações que envolvem locks (CREATE INDEX, VACUUM) usam variantes não-bloqueantes (`CONCURRENTLY`, sem FULL).
- VACUUM FULL, REINDEX, remoção de índices: apenas geram "plano técnico" em texto para execução manual; nunca são executados pela rotina.

## Novas tabelas (migração única)

```text
database_maintenance_backups
  id, backup_type, file_name, file_path, file_size,
  checksum_sha256, status (pending|running|completed|failed),
  error_message, include_storage (bool), created_by, created_at, finished_at

database_maintenance_runs
  id, maintenance_type, status, started_at, finished_at, created_by,
  backup_id, database_size_before, database_size_after,
  reusable_space_before, reusable_space_after,
  tables_analyzed (jsonb), tables_vacuumed (jsonb),
  indexes_created (jsonb), warnings (jsonb),
  error_message, report_json

database_index_recommendations
  id, table_name, columns (text[]), index_type, reason,
  related_query, estimated_impact, risk_level,
  existing_similar_index, status (pending_review|approved|created|rejected|archived),
  created_at, reviewed_by, reviewed_at, created_index_name
```

Cada tabela com `GRANT` para `authenticated`/`service_role`, RLS habilitada e policy única: `is_admin(auth.uid())` para SELECT/INSERT/UPDATE. Sem DELETE para humanos (apenas service_role).

## Edge functions (novas, isoladas)

1. `db-maintenance-diagnose` — somente leitura. Consulta `pg_stat_user_tables`, `pg_stat_user_indexes`, `pg_stat_statements` (se disponível), `pg_locks`, `pg_stat_activity`, tamanhos via `pg_total_relation_size`, último `autovacuum`/`autoanalyze`. Retorna JSON consolidado.
2. `db-maintenance-backup` — chama o fluxo de export já existente (`export-system` / `backup-manager`), grava em bucket `backups`, calcula SHA256, atualiza `database_maintenance_backups`. Opção `include_storage` clona anexos para `backups/attachments/<timestamp>/` sem alterar originais.
3. `db-maintenance-run` — recebe `{ run_type, backup_id, targets[] }`. Valida backup `completed`. Roda apenas:
   - `ANALYZE <tabela>` por tabela alvo;
   - `VACUUM (ANALYZE) <tabela>` quando `n_dead_tup / n_live_tup > 0.2`;
   - Coleta métricas antes/depois e grava `database_maintenance_runs.report_json`.
4. `db-index-recommend` — analisa `pg_stat_statements` + colunas de filtros frequentes em tabelas-alvo (tickets, ticket_comments, notifications, etc.), checa índices existentes, grava sugestões em `database_index_recommendations` com `status='pending_review'`. Nada é criado.
5. `db-index-create` — recebe `recommendation_id`. Valida que não existe índice idêntico, monta `CREATE INDEX CONCURRENTLY IF NOT EXISTS ix_<auto> ON ...`, executa, atualiza status para `created`, registra duração.
6. `db-integrity-check` — conta linhas em tabelas críticas (`profiles`, `tickets`, `ticket_comments`, `notifications`, `system_issue_reports`, `user_audit_logs`, `email_send_logs`) antes e depois; falha o run se contagem cair.

Todas as functions:
- Exigem `is_admin(auth.uid())` via `requireAuth({ requireAdmin: true })`.
- Sanitizam SQL: nomes de tabela validados contra `information_schema.tables WHERE table_schema='public'`.
- Nunca recebem SQL livre do cliente.

## Agendamentos (pg_cron via supabase--insert, não migração)

- Diário 03:00 — `db-maintenance-diagnose` + grava snapshot em `database_maintenance_runs` com `maintenance_type='daily_metrics'`.
- Semanal domingo 04:00 — `db-maintenance-run` em modo `analyze_only` para tabelas com `n_mod_since_analyze` alto.
- Mensal dia 1 04:30 — `db-index-recommend` + relatório executivo.

Nenhuma rotina agendada cria índices, faz VACUUM FULL nem remove nada.

## UI (rotas e componentes novos, sem mexer nos existentes)

Nova rota `src/routes/admin.database-health.tsx` com abas:

1. **Visão geral** — cards: tamanho total, nº de tabelas/índices, último backup, último ANALYZE/VACUUM, autovacuum, consultas lentas, linhas mortas, alertas.
2. **Diagnóstico** — botão "Executar diagnóstico" (read-only). Tabela por tabela: tamanho, linhas, dead tuples, última manutenção.
3. **Backups** — listar `database_maintenance_backups`, botão "Gerar backup agora" com checkbox "Incluir anexos".
4. **Manutenção segura** — wizard: seleciona backup → escolhe tabelas → confirma → executa → mostra antes/depois.
5. **Consultas lentas** — leitura mascarada de `pg_stat_statements` (regex remove literais string/número, oculta colunas com nomes `password|token|secret`).
6. **Índices** — lista de recomendações; cada linha tem "Criar índice" (confirmação) e "Rejeitar". Mostra também índices pouco usados apenas como aviso (sem botão de remover).
7. **Histórico** — `database_maintenance_runs` com relatório antes/depois exportável CSV/PDF (mesmo helper já usado em UserManagement).
8. **Agendamentos** — visualização das tarefas pg_cron + último resultado.

Item de menu adicionado apenas no painel admin, abaixo de "Saúde do Sistema". Nenhum menu existente é renomeado ou removido.

## Mensagens e confirmações

- Backup falhou: "Manutenção cancelada. Não foi possível gerar backup seguro do banco de dados."
- Confirmação destrutiva (mesmo para ANALYZE/VACUUM): modal "Esta ação irá executar manutenção controlada em N tabelas. Backup #<id> validado. Deseja continuar?"
- VACUUM FULL: apenas card informativo "Foi identificado possível ganho de espaço físico. VACUUM FULL exige janela de manutenção e pode bloquear tabelas. Deseja gerar plano técnico para execução manual?" → gera arquivo .md com passos, sem executar.
- Relatório final só mostra "Manutenção concluída com segurança. Nenhuma tabela foi removida e nenhum dado foi apagado." quando `db-integrity-check` antes/depois bate.

## Testes de regressão automáticos (script de QA do módulo)

Antes de marcar um `run` como `completed`, `db-maintenance-run` chama internamente:
- `SELECT count(*)` nas tabelas críticas (snapshot antes/depois);
- `auth.users` count;
- Smoke test de uma policy chave (`SELECT 1 FROM tickets LIMIT 1` com `set_config('request.jwt.claims', ...)`).
Se algo divergir → status `failed`, `error_message` populado, rollback documentado (instruções de restore do backup gravadas em `report_json`).

## Detalhes técnicos relevantes

- `pg_stat_statements`: a function verifica `SELECT 1 FROM pg_extension WHERE extname='pg_stat_statements'`. Se ausente, UI mostra banner "Extensão não habilitada — habilitar requer aprovação". Não habilita automaticamente.
- Mascaramento de queries: substitui literais `'...'` por `?`, números por `?`, e oculta linha inteira se contiver tokens (`secret|token|api_key|password|jwt`).
- Bucket `backups` já existe e é privado; downloads usam `createSignedUrl` (mesmo padrão recém-aplicado em "Arquivos Gerados").
- Edge functions usam `SUPABASE_SERVICE_ROLE_KEY` apenas server-side e jamais expõem SQL ao cliente.
- Nenhuma alteração em: `profiles`, `tickets`, `notifications`, `user_roles`, RLS existentes, `handle_new_user`, triggers de e-mail, `auth.*`, `storage.*`.

## Critérios de aceite verificáveis

1. Migração cria as 3 novas tabelas com GRANTs + RLS admin-only.
2. UI nova acessível apenas a `administrador`; demais perfis não veem o item de menu.
3. Tentar executar `db-maintenance-run` sem `backup_id` válido retorna 400.
4. Comando fora da whitelist é rejeitado no edge function (teste com payload manipulado).
5. Após ANALYZE em tabela `tickets`, `pg_stat_user_tables.last_analyze` é atualizado e contagem de linhas é idêntica.
6. Recomendação de índice gerada não cria nada até clique em "Criar índice".
7. `CREATE INDEX CONCURRENTLY` usado por padrão.
8. Smoke tests existentes (login, abrir chamado, notificação, e-mail) continuam passando.
