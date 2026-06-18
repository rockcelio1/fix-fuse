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
