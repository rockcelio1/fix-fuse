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
