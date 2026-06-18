# Otimização Cirúrgica de Performance

Este escopo é grande e toca telas em produção. Vou executar em etapas pequenas, mensuráveis e reversíveis, **somente no Preview**, sem publicar e sem alterar visual, regras de negócio, login, SSO, DNS, e-mails, permissões ou banco de forma destrutiva.

## Princípio
Manter as páginas abertas. Atualizar **somente o dado alterado**, com cache por entidade e invalidação granular. Nada de `window.location.reload()` ou `invalidateQueries()` global.

## Etapas propostas (uma por vez, com validação entre cada)

### Etapa 1 — Fundação (baixo risco)
- Instalar feature flags em `.env` (todas default `true`, podem ser desligadas para rollback instantâneo):
  - `VITE_ENABLE_PERFORMANCE_OPTIMIZATION`
  - `VITE_ENABLE_PARTIAL_DATA_REFRESH`
  - `VITE_ENABLE_GRANULAR_CACHE_INVALIDATION`
  - `VITE_ENABLE_OPTIMISTIC_UPDATES`
  - `VITE_ENABLE_PERFORMANCE_LOGS`
- Criar `src/lib/perf/flags.ts` (leitura tipada das flags).
- Criar `src/lib/perf/log.ts` — `logPerf({route, operation, duration_ms, success, ...})` com prefixo `[perf]`, gated por flag.
- Criar `src/lib/query-keys.ts` — padrão de chaves: `tickets:list:{filters}`, `tickets:detail:{id}`, `tickets:comments:{id}`, `notifications:{userId}`, `dashboard:summary:{filters}`, etc.
- Auditar e remover usos desnecessários de `window.location.reload()` / `location.reload()` / `navigate(0)` (mantendo apenas onde houver razão de segurança/auth comprovada).
- Documentação inicial: `docs/PERFORMANCE_OTIMIZACAO_CIRURGICA.md` (diagnóstico + lista de gargalos), `..._ROLLBACK.md`, `..._CHANGELOG.md`, `..._TESTES.md`.

### Etapa 2 — Detalhe do chamado (alto impacto, escopo isolado)
- Separar fetch em 3 queries independentes: `ticket:detail`, `ticket:comments`, `ticket:attachments` (histórico em lazy load).
- Ao adicionar comentário: **update otimista** + invalidar apenas `tickets:comments:{id}` e `tickets:detail:{id}` (contador/status). Sem refetch do chamado inteiro.
- Ao fechar/avaliar: atualização parcial do card/badge/status; sem reload.

### Etapa 3 — Lista de chamados
- Manter paginação/filtros server-side já existentes.
- Realtime granular: ao receber update de um ticket, fazer **patch do item** na lista (não refetch da página inteira). Preservar rolagem e página atual.

### Etapa 4 — Dashboard (continuar do trabalho anterior)
- Já feito: listeners escopados por perfil + fingerprint cache + logs.
- Adicionar: carregamento progressivo (cards primeiro, gráficos depois) com skeletons; debounce em filtros se houver.

### Etapa 5 — Notificações / E-mails / Anexos
- Notificações: garantir 1 canal Realtime por usuário, com cleanup; debounce para rajadas.
- E-mail: confirmar que envio é assíncrono (fila) e a UI não bloqueia esperando Resend; atualização parcial do log.
- Anexos: `loading="lazy"` em imagens; URL assinada sob demanda; não recarregar lista após upload (append local).

### Etapa 6 — Banco (apenas se necessário, aditivo)
- Rodar diagnóstico (`pg_stat_statements`) **antes** de propor índice.
- Criar índices **somente** para queries comprovadamente lentas, via migration aditiva. Sem `VACUUM FULL`, sem migration destrutiva.

### Etapa 7 — React render & bundle
- `React.memo`/`useMemo`/`useCallback` **medidos**, não cegos, em componentes hot.
- Code splitting por rota nas telas administrativas pesadas (lazy import).

## Detalhes técnicos relevantes
- TanStack Query já está no projeto — vou aproveitar `staleTime`/`gcTime` por chave; `refetchOnWindowFocus` desativado onde não fizer sentido; `setQueryData` para updates otimistas; `cancelQueries` antes de mutação otimista para evitar race.
- Realtime do Supabase: aplicar `payload.new`/`payload.old` direto no cache (`setQueryData`) em vez de refetch.
- Logs `[perf]` só no console (não enviam para backend nesta etapa — evita custo e PII). Tabela `performance_event` fica como possível Etapa 8 se você quiser persistência.

## Segurança e rollback
- Tudo gated por feature flag → desligar a flag restaura comportamento anterior sem deploy.
- Zero `DROP`, zero `DELETE`, zero alteração de RLS/permissões/login/SSO/DNS/Resend.
- Cada etapa = commit isolado, testável e revertível pelo histórico do Lovable.

## Entrega ao final de cada etapa
Diagnóstico + arquivos alterados + checklist de regressão (login, SSO, novo chamado, comentário, anexo, e-mail, F5, mobile) + tempos antes/depois quando mensuráveis.

## Confirme antes de começar
1. Posso seguir **etapa por etapa** (recomendado) ou você prefere que eu execute várias de uma vez?
2. Alguma tela em que **não posso tocar agora** (ex.: em uso por usuário no momento)?
3. Confirma que posso criar a pasta `docs/` e os arquivos `.md` de documentação?

Assim que aprovar, começo pela **Etapa 1 (Fundação)** — é a de menor risco e habilita todo o restante.
