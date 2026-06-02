# Notificações obrigatórias para o administrador (cpd@facom.com.br)

Implementação cirúrgica, em fases, sem mexer em DNS, e-mail, SSO, login, Assistente, backup, exportação ou layout geral. Cada fase é independente e pode ser revertida sem afetar as anteriores.

## Arquitetura proposta

```text
[Abertura chamado]──┐
[Comentário]────────┼─► Trigger DB ──► notifications (event_key único) ──► Realtime ──► Sino + Toast + Som
[Issue report]──────┘                                  │
                                                       └─► notification_delivery_queue ──► Monitor (cron 1min)
                                                                                              │
                                                                                              └─► Corrige órfãos
```

## Fase 1 — Banco de dados (migration única, aditiva)

**Garante admin obrigatório:**
- Localiza `auth.users` com email `cpd@facom.com.br`; se existir, garante role `administrador` em `user_roles` (sem duplicar, sem sobrescrever profile).

**Tabela `notifications` (estende a existente `in_app_notifications` se já houver, sem renomear):**
- Adiciona colunas se ausentes: `recipient_email`, `recipient_role`, `event_key UNIQUE`, `priority`, `report_id`, `metadata jsonb`.
- Índice em `event_key`, `user_id, read`, `created_at desc`.

**Nova `notification_delivery_queue`:**
- Campos: id, notification_type, recipient_email, ticket_id, report_id, payload jsonb, status (pending/processing/delivered/failed/retrying), attempts, max_attempts (default 5), next_retry_at, last_error, created_at, updated_at.
- RLS: apenas admin lê; service_role escreve. Grants completos.

**Triggers (SECURITY DEFINER, idempotentes via `event_key`):**
- `notify_admin_on_ticket_insert` em `tickets` AFTER INSERT.
- `notify_admin_on_ticket_comment` em `ticket_comments` AFTER INSERT (apenas quando autor ≠ admin e chamado sem técnico ou comentário do solicitante).
- `notify_admin_on_issue_report` em `system_issue_reports` AFTER INSERT.
- Cada trigger insere em `notifications` com `ON CONFLICT (event_key) DO NOTHING` e enfileira fallback em `notification_delivery_queue`.

**Realtime:** `ALTER PUBLICATION supabase_realtime ADD TABLE` para `notifications`, `tickets`, `system_issue_reports`, `notification_delivery_queue` (somente se ainda não estiverem).

**Função de monitor `repair_admin_notifications()`:**
- Encontra tickets/reports das últimas 24h sem `event_key` correspondente em `notifications` e cria.
- Retorna jsonb com contagem corrigida.

**Cron (pg_cron) a cada 1 minuto** chamando `repair_admin_notifications()`.

## Fase 2 — Frontend: realtime + fallback polling

**Novo hook `useAdminNotificationStream` (apenas se usuário for admin):**
- Subscreve canal realtime em `notifications` filtrando `recipient_email = cpd@facom.com.br`.
- Mantém estado: `realtimeConnected`, `lastSyncAt`, `lastNotificationAt`.
- Polling de segurança: 60s quando realtime OK, 15s quando desconectado.
- Em nova notificação: invalida queries (`tickets`, `issue-reports`, `notifications`), toca som, mostra toast persistente com ações **Ver / Marcar visto / Fechar**.

**Reuso do `NotificationBell` existente** — apenas adicionar badge animado e contador reativo via o mesmo hook. Não substituir o componente.

**Toast persistente:** usa `sonner` com `duration: Infinity` + botão de ação. Sem bloquear UI.

## Fase 3 — Som de alerta

- Adiciona `public/sounds/new-notification.mp3` (reaproveita `alert.mp3` já existente como fonte se aceitável, ou novo arquivo curto).
- Gate de autoplay: ao primeiro clique do admin pós-login, libera `AudioContext` e salva `localStorage.adminSoundUnlocked=true`. Banner discreto "Clique para ativar alertas sonoros" se bloqueado.
- Configuração em **Configurações → Notificações** já existente: adiciona seção "Alertas administrativos" com ativar/volume/testar (sem mexer na política de sirene crítica já travada para não-admin).

## Fase 4 — Dashboard e Fila de Distribuição

**Dashboard admin (`src/routes/dashboard.tsx`):** adiciona 3 cards reativos:
- Chamados sem técnico (`assigned_to IS NULL AND status != 'fechado'`)
- Relatos novos (status `novo`)
- Falhas de entrega (queue com status `failed`)

**Nova rota `src/routes/admin.distribution-queue.tsx`:** lista chamados sem técnico, colunas pedidas, ações Atribuir/Assumir/Alterar prioridade. Adicionada ao menu admin.

**Nova rota `src/routes/admin.notification-monitor.tsx`:** painel com status realtime, última sync, pendências na fila, botões Verificar agora / Reprocessar / Reconectar / Testar som e visual.

## Fase 5 — Logs

Reusa `system_logs` existente. Cada trigger e cada evento de entrega registra: `admin_notification_created`, `admin_notification_failed`, `orphan_notification_repaired`, `realtime_connected/disconnected`, `sound_alert_played/blocked`.

## Fase 6 — Testes de regressão (checklist manual antes de finalizar)

Login, SSO, Novo Chamado, Comentário, Relatar problema, Assistente, Dashboard, Backup, Exportação, menus, responsividade. Se qualquer item quebrar → reverter via histórico do Lovable.

## Arquivos a serem alterados/criados

**Novos:**
- `supabase/migrations/<ts>_admin_notifications_realtime.sql`
- `src/hooks/use-admin-notification-stream.ts`
- `src/routes/admin.distribution-queue.tsx`
- `src/routes/admin.notification-monitor.tsx`
- `public/sounds/new-notification.mp3` (ou reuso de `alert.mp3`)

**Editados (mínimo):**
- `src/App.tsx` (montar hook quando admin)
- `src/components/NotificationBell.tsx` (badge animado + contador do hook)
- `src/routes/dashboard.tsx` (3 cards)
- `src/routes/settings.tsx` (seção alertas admin)
- Menu admin (adicionar 2 rotas)

**Não tocados:** Lovable Emails, DNS, SSO, login, register, reset-password, Assistente, base de conhecimento, ativos, abertura de chamado, edição, tema, responsividade.

## Critério de pronto

Todos os 16 critérios de aceite verificáveis no painel de monitoramento + checklist de regressão sem quebras.

---

**Pergunta para destravar a execução:** confirma que posso implementar nesta ordem (Fase 1 → 6, com a migration enviada para aprovação primeiro)? Ou prefere que eu inicie por uma fase específica (ex.: só Fase 1 + 2 agora, deixar fila/monitor/painel para um segundo ciclo)?
