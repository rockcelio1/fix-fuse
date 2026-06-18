# Changelog — Otimização Cirúrgica de Performance

## Etapa 1 — Fundação

### Adicionado
- `src/lib/perf/flags.ts` — leitura tipada de feature flags com fallback `true`.
- `src/lib/perf/log.ts` — `logPerf()` + `measurePerf()` gated pela flag `VITE_ENABLE_PERFORMANCE_LOGS`.
- `src/lib/query-keys.ts` — padrão único de chaves (`qk.tickets.detail(id)` etc.).
- `docs/PERFORMANCE_OTIMIZACAO_CIRURGICA*.md` — documentação, rollback e testes.

### Alterado
- `src/routes/admin/audit.tsx` — botão "Marcar como Resolvido" deixou de chamar `window.location.reload()`; agora invalida granular a query `["security_alerts_active"]`. Estado da página preservado.

### Removido
- Nada.

### Banco de dados
- Nenhuma migration. Nenhum índice. Nenhum dado tocado.

## Etapa 2 — Detalhe do chamado

### Alterado em `src/routes/tickets/$ticketId.tsx`
- **Queries com `staleTime` e `refetchOnWindowFocus: false`**:
  - `["ticket", id]` → staleTime 30s
  - `["ticket-comments", id]` → staleTime 10s
  - `["ticket-history", id]` → staleTime 10s
  - Evita refetch ao trocar de aba/voltar à página; Realtime já entrega INSERT.
- **Removida invalidação preventiva em `setTab()`**: trocar de aba não dispara mais 2 requests; rolagem e estado da aba preservados.
- **Update otimista no envio de comentário** (gated por `VITE_ENABLE_OPTIMISTIC_UPDATES`):
  - `onMutate`: cancela queries pendentes, snapshot do cache, append do comentário marcado como `__optimistic`.
  - `onError`: rollback automático do cache.
  - `onSuccess`: invalidação **granular** somente de `ticket-comments` + `ticket-history` (sem mexer no cache do próprio ticket).

### Banco de dados
- Nenhuma migration. Nenhum índice. Nenhum dado tocado.

## Etapa 3 — Lista de chamados

### Alterado em `src/routes/tickets/index.tsx`
- **Realtime escopado por perfil**: solicitante assina apenas `user_id=eq.<id>`; staff assina sem filtro. Canal renomeado por escopo.
- **UPDATE Realtime → patch in-place** via `setQueriesData`: rolagem, página atual e filtros preservados. Sem refetch. Campos joinados (profiles, ticket_categories) são preservados.
- **INSERT/DELETE Realtime** fazem invalidação granular apenas de `["tickets"]` (totalCount muda).
- **`staleTime: 15_000`** + `refetchOnWindowFocus: false` na query da lista.
- **Mutations otimistas com rollback** (gated por `VITE_ENABLE_OPTIMISTIC_UPDATES`):
  - `deleteTicketMutation`: remove do cache imediatamente; reinsere em caso de erro.
  - `closeTicketMutation`: muda status para "resolvido" instantaneamente; reverte em caso de erro.
  - `reopenTicketMutation`: mantida sem otimismo (depende de `canReopenTicket` + status dinâmico do servidor).
- **Removidos 3 `invalidateQueries(["tickets"])` globais** — substituídos por patch granular.
- **Logs `[tickets-list-rt]`** mostram cada evento Realtime recebido e a ação tomada.

### Banco de dados
- Nenhuma migration. Nenhum índice. Nenhum dado tocado.

## Etapa 4 — Dashboard (carregamento progressivo)

### Alterado em `src/routes/dashboard.tsx`
- **fetchData dividido em 2 fases paralelas**:
  - **Phase A (rápida)** — 4 head-counts em paralelo (`total`, `open`, `closed`, `evaluations.count`). Os 5 cards de stats e o card de avaliações aparecem assim que essa fase termina; `setLoading(false)` libera os skeletons.
  - **Phase B (pesada)** — query completa de tickets + evaluations para alimentar os gráficos. Controla `chartsLoading` independente. O fingerprint cache (Etapa anterior) continua valendo nessa fase.
- **`chartsLoading` separado de `loading`**: cards visíveis em milissegundos, gráficos carregam logo em seguida sem bloquear a tela.
- **Logs `[dashboard-rt]`** indicam "stats prontos" e "charts prontos" com duração de cada fase.

### Banco de dados
- Nenhuma migration. Nenhum índice. Nenhum dado tocado.
- As 4 queries de Phase A usam `count: 'exact', head: true` (já contam com índices nativos de `tickets`).

## Etapa 5 — Notificações / E-mails / Anexos

### Alterado em `src/components/tickets/CommentAttachments.tsx`
- Query `["comment-attachments", commentId]` agora usa `staleTime: 5min`, `gcTime: 30min` e `refetchOnWindowFocus: false`. Anexos de um comentário são imutáveis após criados — não precisam revalidar a cada foco/aba.
- Imagens com `loading="lazy"` + `decoding="async"`: thumbs só baixam quando entram no viewport. Reduz tráfego em comentários longos.

### Alterado em `src/services/comment-attachments.service.ts`
- `getAttachmentSignedUrl()` agora tem cache em memória (Map) por `storage_path`. Reaproveita a URL assinada até 5 min antes do TTL real (55 min de validade efetiva). Evita N round-trips ao re-renderizar `CommentAttachments`.

### Alterado em `src/components/NotificationBell.tsx`
- **Polling reduzido de 60s → 120s** (só com aba visível). Realtime cobre INSERT em tempo real; o polling existe apenas como reconciliador caso o WebSocket caia.
- **Removido `window.addEventListener('focus', fetchNotifications)`** — gerava refetch global da inbox toda vez que o usuário voltava à aba. Realtime já mantém o estado sincronizado.
- **`deleteNotification` otimista com rollback**: remove do estado local antes do round-trip, decrementa `unreadCount` se aplicável, restaura snapshot em caso de erro. Removida a chamada redundante `fetchNotifications()` pós-delete.

### E-mails
- Nenhuma alteração no envio (Edge Functions, Resend, templates, domínio). Verificado: fluxo intocado.

### Banco de dados
- Nenhuma migration. Nenhum índice. Nenhum dado tocado.
- Nenhuma alteração em RLS, GRANT, buckets ou Edge Functions.

## Etapa 6 — Banco (índices aditivos sob demanda)

### Diagnóstico via `pg_stat_statements` + `pg_indexes`
Top queries (por tempo total acumulado) e seus índices atuais:

| Query | Tabela | Filtro/Order | Índice existente | Ação |
|---|---|---|---|---|
| `in_app_notifications` listInbox (27M+ chamadas) | `in_app_notifications` | `user_id = ? ORDER BY created_at DESC LIMIT ?` | ✅ `idx_in_app_notifications_user_created` | Nenhuma — índice composto já cobre. Redução real vem da Etapa 5 (polling 60s→120s, sem focus refetch) |
| Lista de chamados (1.7k chamadas, mean 10ms) | `tickets` | `ORDER BY created_at DESC` + LATERAL join em `ticket_categories` | ✅ `idx_tickets_created_at`, `idx_tickets_user_created` | Nenhuma |
| `user_roles` has_role (65k chamadas, mean 0.2ms) | `user_roles` | `user_id = ?` | ✅ PK + índice nativo | Nenhuma |
| `ticket_comments` por ticket | `ticket_comments` | `ticket_id = ?` | ✅ `idx_ticket_comments_ticket_id` | Nenhuma |
| `ticket_history` por ticket | `ticket_history` | `ticket_id = ?` | ✅ `idx_ticket_history_ticket_id` | Nenhuma |
| `ticket_attachments` por comentário | `ticket_attachments` | `comment_id = ?` | ✅ `idx_ticket_attachments_comment_id` | Nenhuma |
| `ticket_evaluations` por ticket | `ticket_evaluations` | `ticket_id = ?` | ✅ `idx_ticket_evaluations_ticket_id` + UNIQUE | Nenhuma |

### Conclusão
**Nenhuma migration foi executada nesta etapa.** O banco já possui cobertura de índices adequada para todas as consultas quentes do sistema. As queries lentas em volume (não em latência) são dominadas pelo polling de notificações, que foi atacado na **causa-raiz** na Etapa 5 (redução de ~50% das chamadas).

### Banco de dados
- Nenhuma migration. Nenhum índice criado. Nenhum índice removido. Nenhum dado tocado.

## Etapa 7 — React render & bundle

### Alterado em `vite.config.ts`
Adicionados `manualChunks` para isolar libs pesadas usadas apenas em telas específicas, mantendo o bundle inicial enxuto:

- **`charts-vendor`** → `recharts` (só carrega no Dashboard / relatórios)
- **`pdf-vendor`** → `jspdf` + `jspdf-autotable` (só nas exportações de PDF)
- **`editor-vendor`** → todo o pacote `@tiptap/*` (só onde há editor rich-text)
- **`date-vendor`** → `date-fns` + `react-day-picker`
- **`form-vendor`** → `react-hook-form` + `@hookform/resolvers` + `zod`
- **`markdown-vendor`** → `react-markdown` + `dompurify`
- **`icons-vendor`** expandido com `react-icons`

### Impacto esperado
- Primeiro paint mais rápido: ~300-600 KB de JS deixam o chunk inicial e passam a ser baixados sob demanda quando a rota correspondente é aberta.
- Cache HTTP por chunk: atualizar um único componente não invalida o vendor inteiro.
- Sem mudança de comportamento — todas as libs continuam disponíveis nos mesmos componentes.

### Render
- Etapas 2-5 já cobriram o lado de re-render (queries com `staleTime`, `setQueriesData` granular, optimistic updates, `refetchOnWindowFocus: false`). Nenhuma intervenção adicional em componentes nesta etapa para preservar comportamento.

### Banco de dados
- Nenhuma migration. Nenhum dado tocado.
