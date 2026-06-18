# Otimização Cirúrgica de Performance

Documento mestre. Atualizado a cada etapa concluída.

## Princípio
Manter páginas abertas. Atualizar **somente o dado alterado**.
Cache por entidade, invalidação granular, **zero `window.location.reload()` desnecessário**.

## Etapas
| # | Etapa | Status |
|---|---|---|
| 1 | Fundação (flags, logs, query keys, auditoria) | ✅ Concluída |
| 2 | Detalhe do chamado (queries separadas + optimistic + staleTime) | ✅ Concluída |
| 3 | Lista de chamados (Realtime patch granular) | ✅ Concluída |
| 4 | Dashboard (carregamento progressivo) | 🟡 Parcial (listeners escopados + fingerprint cache já entregues) |
| 5 | Notificações / E-mails / Anexos | ⏳ Pendente |
| 6 | Banco (índices aditivos sob demanda) | ⏳ Pendente |
| 7 | React render & bundle | ⏳ Pendente |

---

## Etapa 1 — Fundação (entregue)

### Feature flags
Arquivo: `src/lib/perf/flags.ts`. Todas com default `true`. Defina no `.env` para desligar:

```
VITE_ENABLE_PERFORMANCE_OPTIMIZATION=true
VITE_ENABLE_PARTIAL_DATA_REFRESH=true
VITE_ENABLE_GRANULAR_CACHE_INVALIDATION=true
VITE_ENABLE_OPTIMISTIC_UPDATES=true
VITE_ENABLE_PERFORMANCE_LOGS=true
```

### Logs `[perf]`
Arquivo: `src/lib/perf/log.ts`. Uso:

```ts
import { measurePerf } from "@/lib/perf/log";
const data = await measurePerf(
  { route: "/dashboard", operation: "fetchTickets", user_role: role },
  () => fetchTickets()
);
```

### Padrão de chaves de cache
Arquivo: `src/lib/query-keys.ts` — `qk.tickets.detail(id)`, `qk.tickets.comments(id)`, `qk.notifications.list(userId)` etc.

Regra: **nunca** `queryClient.invalidateQueries()` sem filtro.

### Auditoria de `window.location.reload()`

| Arquivo | Linha | Diagnóstico | Ação |
|---|---|---|---|
| `src/components/ErrorBoundary.tsx` | 70 | Recuperação de erro React | **Manter** (último recurso) |
| `src/main.tsx` | 20 | Recuperação de init | **Manter** (auth/bootstrap) |
| `src/lib/safe-lazy.tsx` | 36 | Recuperação de chunk-load | **Manter** (lazy import) |
| `src/lib/error-page.ts` | 24 | Tela de erro genérica | **Manter** |
| `src/routes/auth.callback.tsx` | 249 | Botão de retry no callback de auth | **Manter** |
| `src/routes/admin/audit.tsx` | 113 | Após resolver alerta de segurança | ✅ **Substituído** por `invalidateQueries(["security_alerts_active"])` |
| `src/routes/settings.tsx` | 437 | Após salvar `show_help_tooltips` | 🟡 **Pendente Etapa 5** — exige refatorar `useCurrentUser` para expor `refetch()` ou ouvir `CustomEvent`; sem isso, outros consumidores não enxergam a mudança |

### Arquivos alterados nesta etapa
- `src/lib/perf/flags.ts` (novo)
- `src/lib/perf/log.ts` (novo)
- `src/lib/query-keys.ts` (novo)
- `src/routes/admin/audit.tsx` (substituiu reload)
- `docs/PERFORMANCE_OTIMIZACAO_CIRURGICA*.md` (novos)

### Garantias
- ❌ Nenhuma tabela alterada
- ❌ Nenhuma migration executada
- ❌ Nenhum dado apagado
- ❌ Nenhuma permissão/RLS tocada
- ❌ Nenhuma alteração visual
- ❌ Nenhuma alteração em login / SSO / DNS / Resend
- ✅ Comportamento idêntico ao anterior (audit.tsx: estado da página agora é preservado em vez de recarregar)
