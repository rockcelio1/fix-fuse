Vou executar em 3 blocos independentes, cada um em uma etapa separada para você validar antes do próximo. Este plano cobre o Bloco 1 em detalhe e resume os Blocos 2 e 3.

## Bloco 1 — Relatos de problema ponta a ponta (esta etapa)

### 1.1 Backend: notificação + e-mail no envio do relato
Edito `supabase/functions/submit-issue-report/index.ts`. Depois de inserir em `system_issue_reports`, faço em paralelo:

- Buscar destinatários: `profiles` cujo id esteja em `user_roles` com role `admin` **ou** role técnica (`tecnico`, `tecnico_ti` — o que existir no enum).
- Para cada destinatário:
  - `INSERT` em `in_app_notifications` (title = "Novo relato de problema", content com título+prioridade+relator, `type_id = 'issue_report'`, `related_id = report.id`).
  - `supabase.functions.invoke('send-email', { to, type: 'relato_problema', subject, related_user_id, ... })` com service-role (bypassa HMAC/rate-limit já implementados).
- Registro em `system_logs` do fan-out (quantos destinatários, falhas).

Idempotente: se o relato veio de `client_request_id` existente, não re-notifica.

### 1.2 Template de e-mail
Adiciono suporte ao tipo `relato_problema` em `supabase/functions/_shared/email-templates/transactional.tsx` (ou fallback já existente) com assunto "Novo relato de problema — {title}" e corpo mostrando relator, prioridade, rota, descrição e link para `/admin/relatos-de-problema/{id}`.

### 1.3 Dashboard: badge clicável
Em `src/routes/dashboard.tsx`, para admin/técnico, adiciono card/badge:
- Query `system_issue_reports` com `status in ('novo','em_analise')` → contagem.
- Card destacado "Relatos de problema abertos: N" clicável → navega para `/admin/relatos-de-problema`.
- Realtime: subscribe em `postgres_changes` da tabela para atualizar o contador ao vivo.

### 1.4 Sidebar: borda pulsante no item "Relato de erro"
Em `src/components/layout/AppSidebar.tsx`:
- Hook `useUnviewedIssueReports()` que conta relatos com `status='novo'` **e** cujo `id` não esteja em `user_alert_views` do usuário atual (ou usa `first_viewed_by_admin_at IS NULL` se a coluna existir; senão adiciono coluna `viewed_at`/mantenho leitura via `user_alert_views`).
- Se count > 0, aplico classe Tailwind `animate-pulse-ring` (defino em `src/index.css`: `@keyframes pulse-ring` com borda 3px `hsl(var(--destructive))`) ao `<Link>` do menu "Relatos de problema".
- Ao clicar, invalido a query e marco `viewed_at` para o usuário (upsert em `user_alert_views` com `alert_type='issue_report'`).

### 1.5 Detalhe técnico do fan-out
- Uso `service-role` client (já disponível na função) → chamada interna para `send-email` inclui header `Authorization: Bearer <SERVICE_ROLE>` que já é reconhecido como isServiceRole e pula HMAC + requireAuth + rate-limit.
- `notifyUser` do `_shared/notification-helper.ts` já consolida in-app + email por preferência — reuso-o para respeitar preferências.

### 1.6 Testes manuais que vou pedir para você validar
1. Abrir um relato como usuário comum → confirmar em `/admin/relatos-de-problema` que apareceu, badge do dashboard subiu, borda pulsando no menu.
2. Admin abre o menu → borda para de pulsar.
3. Caixa de e-mail dos admins/técnicos recebeu o e-mail.

## Bloco 2 — Formatação global de números (próxima etapa)
- Já existe `formatTicketNumber` em `src/lib/utils.ts` (mantém `0X` para 1–9, tira zeros dos demais).
- Vou varrer com `rg` todos os pontos que exibem número sequencial (`ticket_number`, `report_number`, `evaluation_number`, badges "#000123", exportações CSV/PDF, e-mails, notificações) e aplicar `formatTicketNumber` em cada um.
- Ajuste em templates de e-mail (`transactional.tsx`, `welcome.tsx` etc.) que hoje usam número cru.

## Bloco 3 — Timeline com cor padrão (última etapa)
- Padronizar tarja lateral dos eventos da timeline no ticket detail (`src/routes/tickets/$ticketId.tsx`) para usar `border-l-4 border-primary` (token do design system), substituindo cores fixas atuais.
- Mesmo tratamento em outros avisos do sistema onde a "tarja" aparece com cor divergente (dashboard, notificações).

---

### O que sai desta etapa (Bloco 1)
Arquivos alterados/criados:
- `supabase/functions/submit-issue-report/index.ts` (edit)
- `supabase/functions/_shared/email-templates/transactional.tsx` (edit — novo tipo)
- `src/routes/dashboard.tsx` (edit — card clicável + realtime)
- `src/components/layout/AppSidebar.tsx` (edit — borda pulsante)
- `src/hooks/use-unviewed-issue-reports.ts` (novo)
- `src/index.css` ou `src/styles.css` (edit — keyframes pulse-ring)
- Migration: coluna `first_viewed_at` em `system_issue_reports` se necessário (verifico antes; provável reuso de `user_alert_views`).

Confirma que sigo com o **Bloco 1** agora?