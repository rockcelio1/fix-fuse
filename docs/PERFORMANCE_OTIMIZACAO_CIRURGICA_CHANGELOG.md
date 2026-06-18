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
