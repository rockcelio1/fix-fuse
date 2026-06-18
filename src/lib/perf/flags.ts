/**
 * Feature flags da otimização cirúrgica de performance.
 *
 * Todas têm default `true` (otimizações ligadas). Para rollback instantâneo
 * sem deploy, defina a variável correspondente como "false" em
 * `.env` / variáveis de ambiente do projeto e o comportamento anterior volta.
 *
 * Convenção: a flag é lida em runtime; nunca usar em condicional de hook.
 */

function readBool(value: unknown, fallback = true): boolean {
  if (value === undefined || value === null || value === "") return fallback;
  const v = String(value).trim().toLowerCase();
  if (v === "false" || v === "0" || v === "off" || v === "no") return false;
  return true;
}

const env = (import.meta as any).env ?? {};

export const perfFlags = {
  /** Liga o conjunto geral de otimizações. Se `false`, todas as demais são ignoradas. */
  enabled: readBool(env.VITE_ENABLE_PERFORMANCE_OPTIMIZATION),
  /** Atualização parcial de dados (patch do item alterado) em vez de refetch global. */
  partialRefresh: readBool(env.VITE_ENABLE_PARTIAL_DATA_REFRESH),
  /** Invalidação granular do cache (somente chaves afetadas). */
  granularInvalidation: readBool(env.VITE_ENABLE_GRANULAR_CACHE_INVALIDATION),
  /** Updates otimistas com rollback em caso de falha. */
  optimisticUpdates: readBool(env.VITE_ENABLE_OPTIMISTIC_UPDATES),
  /** Logs `[perf]` no console para diagnóstico. */
  perfLogs: readBool(env.VITE_ENABLE_PERFORMANCE_LOGS),
} as const;

export type PerfFlag = keyof typeof perfFlags;

export function isPerfEnabled(flag: PerfFlag): boolean {
  return perfFlags.enabled && perfFlags[flag];
}
