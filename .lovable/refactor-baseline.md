# Baseline da Refatoração

Levantamento factual capturado antes da Fase 1. Serve de referência para medir progresso ao longo das fases seguintes.

## 1. Arquivos grandes (> 300 linhas) — candidatos a split

Prioridade alta (>500 linhas):

| Arquivo | Linhas | Estratégia |
|---|---|---|
| `src/components/admin/UserManagement.tsx` | 2053 | Quebrar em `UserList`, `UserForm`, `UserRoleEditor`, `UserBulkActions` |
| `src/routes/tickets/$ticketId.tsx` | 1226 | Extrair `TicketHeader`, `TicketTimeline`, `TicketComments`, `TicketActions`, `TicketSidebar` |
| `src/routes/tickets/new.tsx` | 1003 | Extrair `NewTicketForm`, `CategoryPicker`, `AttachmentUploader` |
| `src/components/admin/SAMLSSOWizard.tsx` | 966 | Steps em arquivos próprios |
| `src/components/admin/MicrosoftIntegration.tsx` | 883 | Separar tabs (OAuth, Graph, Status) |
| `src/components/admin/UsersAdminSection.tsx` | 839 | Componentes por tab |
| `src/routes/admin.ai-logs.tsx` | 651 | Extrair `LogsTable`, `LogFilters`, `LogDetailDrawer` |
| `src/routes/admin.email-logs.tsx` | 588 | Idem |
| `src/components/NotificationBell.tsx` | 526 | Mover para `src/features/notifications` (Fase 4) |
| `src/routes/tickets/index.tsx` | 520 | Extrair `TicketsFilters`, `TicketsTable`, `TicketsToolbar` |
| `src/routes/admin.email-settings.tsx` | 517 | Sections em componentes |

Prioridade média (300–500 linhas): `dashboard.tsx`, `admin.notification-monitor.tsx`, `admin.issue-reports.tsx`, `ArticleEditor.tsx`, `IssueReportModal.tsx`, `login.tsx`, `knowledge/$articleId.tsx`, `settings.tsx`, `TicketAIConsultant.tsx`, `tickets/edit.$ticketId.tsx`, `notificacoes.tsx`, `assets/new.tsx`.

`src/components/ui/sidebar.tsx` (744) e `src/components/ui/chart.tsx` (331) são shadcn — **não tocar**.

## 2. Acesso direto ao Supabase em UI (violação de camada)

24 arquivos importam `supabase.from(...)` diretamente. Devem migrar para `src/services/*` na Fase 2:

- Rotas: `tickets/new`, `tickets/index`, `tickets/$ticketId`, `assets/new`, `admin.notification-monitor`, `admin.email-logs`, `admin.issue-reports`, `admin.consistency`, `admin.ai-logs`, `reset-password`, `notificacoes`, `login`, `auth.callback`, `knowledge/$articleId`.
- Componentes: `HelpTutorial`, `CreateArticleDialog`, `MicrosoftIntegration`, `UsersAdminSection`, `IssueReportModal`, `PrefilledProfileCard`, `UserManagement`, `TicketAIConsultant`, `TicketEvaluationForm`, `CommentSection`.

## 3. Hooks com responsabilidades sobrepostas

- `use-notification-system` + `use-notification-processing` + `NotificationBell` compartilham estado de notificação e som — consolidar em `src/features/notifications` (Fase 4).
- `use-current-user` lê papel + perfil + sessão — extrair `use-auth-session` e `use-user-role` separados.

## 4. Logs soltos (console.*)

Concentrados em: `use-notification-system` (5), `use-persistence` (3), `use-current-user` (3), `emailService` (2), `safe-lazy` (2). Substituir por `logger` (Fase 1).

## 5. Imports relativos profundos

Zero ocorrências de `../../` — projeto já usa alias `@/`. Apenas formalizar via regra ESLint.

## 6. Edge Functions — duplicação

- `createClient(SUPABASE_URL, SERVICE_ROLE_KEY)` repetido em ~10 functions.
- Headers CORS copiados manualmente em cada function.
- Validação de JWT inline em algumas em vez de usar `_shared/auth-guard.ts`.

## Métricas-alvo após refatoração

- 0 arquivos > 300 linhas em `routes/` e `components/` (exceto shadcn UI).
- 0 imports diretos de `@/integrations/supabase/client` fora de `src/services/**`.
- 0 `console.*` em `src/` fora de `lib/logger.ts`.
- 1 cliente admin Supabase compartilhado em `_shared/`.
