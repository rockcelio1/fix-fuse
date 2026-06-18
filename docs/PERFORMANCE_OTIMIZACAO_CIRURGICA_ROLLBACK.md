# Rollback — Otimização Cirúrgica de Performance

## Rollback rápido sem deploy (preferencial)
Defina no `.env` do projeto (ou nas variáveis de ambiente do Lovable Cloud):

```
VITE_ENABLE_PERFORMANCE_OPTIMIZATION=false
```

Isso desliga **todas** as otimizações condicionadas por flag em runtime.
Para granular:

```
VITE_ENABLE_PARTIAL_DATA_REFRESH=false
VITE_ENABLE_GRANULAR_CACHE_INVALIDATION=false
VITE_ENABLE_OPTIMISTIC_UPDATES=false
VITE_ENABLE_PERFORMANCE_LOGS=false
```

## Rollback por arquivo (Etapa 1)
Se algo da Etapa 1 precisar voltar:

### `src/routes/admin/audit.tsx`
Restaurar o `onClick` para:
```ts
onClick={async () => {
  await supabase.from("security_alerts").update({ resolved: true }).eq("id", alert.id);
  window.location.reload();
}}
```

### Arquivos novos
Podem ser deletados sem impacto, pois ainda não são consumidos em telas críticas:
- `src/lib/perf/flags.ts`
- `src/lib/perf/log.ts`
- `src/lib/query-keys.ts`

## Rollback via histórico Lovable
Use o botão "Revert" na mensagem correspondente do chat ou a aba **History** no topo do chat para voltar a um ponto anterior do projeto.

## Garantia
Como nada foi feito no banco, **não há rollback de dados a executar** para a Etapa 1.
