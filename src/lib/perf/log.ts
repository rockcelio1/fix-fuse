import { perfFlags } from "./flags";

/**
 * Evento de performance — registrado no console quando a flag estiver ligada.
 * Não envia dados sensíveis. Persistência em tabela `performance_event` fica
 * para etapa posterior se o administrador desejar.
 */
export interface PerfEvent {
  route: string;
  operation: string;
  duration_ms: number;
  user_role?: string;
  success: boolean;
  error_code?: string;
  correlation_id?: string;
  extra?: Record<string, unknown>;
}

export function logPerf(event: PerfEvent): void {
  if (!perfFlags.enabled || !perfFlags.perfLogs) return;
  const tag = event.success ? "[perf]" : "[perf!]";
  // console.info para sucesso, console.warn para falha → fácil filtrar no devtools
  const fn = event.success ? console.info : console.warn;
  fn(
    `${tag} ${event.route} · ${event.operation} · ${event.duration_ms.toFixed(0)}ms` +
      (event.user_role ? ` · role=${event.user_role}` : "") +
      (event.error_code ? ` · err=${event.error_code}` : ""),
    event.extra ?? "",
  );
}

/**
 * Helper para medir uma operação assíncrona automaticamente.
 *
 * Exemplo:
 *   const data = await measurePerf({ route: "/dashboard", operation: "fetchTickets" }, () => fetchTickets());
 */
export async function measurePerf<T>(
  base: Omit<PerfEvent, "duration_ms" | "success">,
  fn: () => Promise<T>,
): Promise<T> {
  const start = performance.now();
  try {
    const result = await fn();
    logPerf({ ...base, duration_ms: performance.now() - start, success: true });
    return result;
  } catch (err: any) {
    logPerf({
      ...base,
      duration_ms: performance.now() - start,
      success: false,
      error_code: err?.code || err?.name || "unknown",
    });
    throw err;
  }
}
