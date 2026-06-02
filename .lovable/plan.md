
# Plano de Refatoração do Projeto

Refatoração incremental, segura e reversível. Cada fase é independente, não quebra funcionalidades existentes e pode ser entregue como um commit isolado. Nenhuma mudança visual de UI ou de regra de negócio — apenas reorganização, padronização e limpeza técnica.

## Objetivos

- **Legibilidade**: arquivos menores, nomes claros, responsabilidades únicas.
- **Separação de camadas**: UI ↔ hooks ↔ serviços ↔ acesso a dados.
- **DRY**: eliminar lógica duplicada (notificações, chamadas Supabase, formatadores, guards de auth).
- **Boas práticas modernas**: tipagem estrita, React Query como fonte única de cache, edge functions padronizadas, tratamento de erro consistente.
- **Manutenibilidade**: estrutura previsível, fácil de evoluir por outro dev sênior.

---

## Fase 0 — Diagnóstico e baseline (sem mudanças de código)

- Mapear arquivos > 300 linhas em `src/routes/` e `src/components/` (candidatos a split).
- Listar duplicações de `supabase.from(...)` espalhadas em rotas (devem virar serviços).
- Identificar hooks com múltiplas responsabilidades (ex.: `use-notification-system` + `use-notification-processing`).
- Rodar `eslint` e capturar warnings atuais como baseline.
- Conferir rotas mortas e componentes não referenciados (`knip` ou busca manual).

**Entrega:** documento curto em `.lovable/refactor-baseline.md` com a lista priorizada.

---

## Fase 1 — Padronização de fundação

Mudanças horizontais, baixo risco, alto ganho de consistência.

1. **Camada de erros**
   - Criar `src/lib/errors.ts` com `AppError`, `toUserMessage(err)` e mapeamento de erros Supabase → mensagem amigável.
   - Substituir `console.error(...)` + `toast.error(err.message)` espalhados por `handleError(err, contexto)`.

2. **Camada de logger**
   - Criar `src/lib/logger.ts` (`logger.info/warn/error`) com tag de módulo. Remove `console.log` solto.

3. **Tipagem estrita**
   - Ativar `noUncheckedIndexedAccess` e `exactOptionalPropertyTypes` no `tsconfig.json` (corrigir incidências).
   - Eliminar `any` explícitos em hooks de notificação e edge functions compartilhadas.

4. **Aliases e imports**
   - Garantir uso de `@/` em 100% dos imports internos (proibir relativos `../../`).
   - Regra ESLint `no-restricted-imports` para reforçar.

---

## Fase 2 — Camada de dados (serviços)

Eliminar `supabase.from(...)` direto em componentes/rotas. Cada domínio ganha um service tipado.

```text
src/
  services/
    tickets.service.ts
    notifications.service.ts
    issue-reports.service.ts
    users.service.ts
    app-settings.service.ts
    audit-logs.service.ts
```

Cada service expõe funções puras (`listTickets`, `getTicketById`, `createTicket`...), recebendo apenas argumentos tipados e devolvendo `Result<T>` ou lançando `AppError`.

**Regra:** rotas/componentes nunca importam `supabase` diretamente — apenas serviços ou hooks.

---

## Fase 3 — Hooks de domínio sobre React Query

Padronizar todo acesso a dados com React Query usando os services da Fase 2.

```text
src/hooks/queries/
  use-tickets.ts        // useTicketsQuery, useTicketQuery, useCreateTicketMutation
  use-notifications.ts
  use-issue-reports.ts
  use-users.ts
  use-app-settings.ts
```

- Convenção de `queryKeys` centralizada em `src/lib/query-keys.ts`.
- Invalidations explícitas e localizadas (sem `queryClient.invalidateQueries()` global).
- Realtime: um único hook `useRealtimeTable(table, queryKey)` reaproveitável, substituindo as várias inscrições manuais espalhadas (NotificationBell, NotificationMonitor, useNotificationProcessing).

---

## Fase 4 — Consolidação do subsistema de notificações

Hoje a lógica está dividida em: `use-notification-system`, `use-notification-processing`, `NotificationBell`, `notification-monitor`, edge function `reprocess-notification-queue`, `emailService`. Há acoplamento e duplicação.

Reorganizar em:

```text
src/features/notifications/
  components/
    NotificationBell.tsx
    NotificationMonitor.tsx
    NotificationItem.tsx
  hooks/
    use-notification-stream.ts      // realtime + dedupe
    use-notification-sound.ts        // wrapper de audio-synth
    use-notification-processing.ts   // start/stop global
  services/
    notifications.service.ts
    notification-queue.service.ts
  types.ts
```

- Extrair regras de "tocar sirene para todos os alertas" para `use-notification-sound`.
- `NotificationBell` vira componente de apresentação puro consumindo hooks.
- Remover `Math.random()` em nomes de canal — usar `useId()` + cleanup correto.

---

## Fase 5 — Refatoração de rotas pesadas

Quebrar rotas grandes em subcomponentes coesos, mantendo a rota apenas como composição + data fetching.

Alvos prováveis (confirmar na Fase 0):
- `src/routes/dashboard.tsx` → `DashboardCards`, `DashboardCharts`, `DashboardRecentTickets`.
- `src/routes/tickets/$ticketId.tsx` → `TicketHeader`, `TicketTimeline`, `TicketComments`, `TicketActions`.
- `src/routes/settings.tsx` → seções em componentes próprios já parcialmente extraídos; concluir.
- `src/routes/admin.notification-monitor.tsx` → `QueueTable`, `QueueHealthBadge`, `MonitorToolbar`.

**Regra de tamanho:** alvo de ≤ 250 linhas por arquivo de rota/componente.

---

## Fase 6 — Edge Functions

1. **Guards unificados**: já existe `_shared/auth-guard.ts`. Garantir que 100% das functions sensíveis usem `requireAuth`. Hoje algumas validam JWT inline.
2. **Cliente Supabase compartilhado**: `_shared/supabase-admin.ts` com factory única (service role) — remover `createClient(...)` duplicado em cada function.
3. **Respostas padronizadas**: `_shared/http.ts` com `jsonOk(data)`, `jsonError(status, msg)`, headers CORS centralizados.
4. **Templates de e-mail**: consolidar duplicação entre `send-email`, `process-email-queue` e `auth-email-hook` (helpers em `_shared/email-helper.ts` já é um começo — concluir migração).
5. **Logging estruturado**: helper `_shared/logger.ts` (`logEvent({fn, level, message, meta})`) gravando em `system_logs`.

---

## Fase 7 — UI e Design System

- Auditar componentes que usam classes Tailwind com cores diretas (`text-white`, `bg-black`) e migrar para tokens semânticos do `styles.css`.
- Extrair variantes recorrentes de `Card` e `Badge` para variants do shadcn (`cva`) em vez de classes ad-hoc.
- Padronizar estados: `LoadingState`, `EmptyState`, `ErrorState` em `src/components/ui/states/` para reuso em listagens.

---

## Fase 8 — Qualidade automatizada

- **ESLint**: regras adicionais — `@typescript-eslint/no-explicit-any`, `react-hooks/exhaustive-deps` (error), `no-restricted-imports` para bloquear `@/integrations/supabase/client` fora de `src/services/**`.
- **Prettier**: já configurado; garantir formatação completa do repo.
- **Vitest**: cobertura inicial mínima dos services (`tickets.service`, `notifications.service`) e dos helpers de `_shared`.
- **Husky + lint-staged** opcional: lint+format em pre-commit.

---

## Fase 9 — Limpeza final

- Remover código morto identificado na Fase 0.
- Apagar comentários obsoletos e `TODO` resolvidos.
- Revisar `.lovable/plan.md` antigo e arquivar/atualizar.
- Atualizar `README` com a nova estrutura de pastas.

---

## Cronograma sugerido (ordem de execução)

```text
Fase 0 → Fase 1 → Fase 2 → Fase 3 → Fase 4 → Fase 5 → Fase 6 → Fase 7 → Fase 8 → Fase 9
```

Cada fase = 1 PR/commit. Validação manual da regressão entre fases (login, abrir chamado, comentar, notificações, monitor, dashboard).

## Estrutura final esperada

```text
src/
  components/         // UI genérica (shadcn + wrappers)
  features/           // domínios (notifications, tickets, ...)
    <feature>/components | hooks | services | types.ts
  hooks/              // hooks transversais (use-current-user, use-mobile...)
  hooks/queries/      // React Query por domínio
  services/           // acesso a dados (Supabase) por domínio
  lib/                // utilitários puros (errors, logger, query-keys, utils)
  routes/             // composição fina + data fetching
  integrations/       // clientes gerados (não editar)
supabase/functions/
  _shared/            // auth, http, logger, supabase-admin, email
  <function>/index.ts // fino, delega para _shared
```

## Critérios de pronto

- Nenhuma rota com `supabase.from(...)` direto.
- Nenhum arquivo > 300 linhas em `routes/` ou `components/` (exceto gerados).
- ESLint sem warnings; `tsc --noEmit` limpo com flags estritas.
- Subsistema de notificações vive em `src/features/notifications` com hooks coesos.
- Edge functions compartilham guard, cliente e respostas.

---

**Pergunta para destravar a execução:** começo pela **Fase 0 + Fase 1** (diagnóstico + fundação) em um único ciclo, ou prefere que eu execute uma fase específica primeiro (ex.: Fase 4 — consolidação de notificações, que é onde há mais dor agora)?
