/**
 * Logger leve para uso em toda a aplicação.
 *
 * Substitui `console.*` solto por chamadas com tag de módulo, permitindo
 * filtragem futura, silenciamento em produção e integração com serviços
 * externos de observabilidade sem refatoração ampla.
 *
 * Uso:
 *   const log = createLogger("notifications");
 *   log.info("conectado", { channel });
 *   log.error("falha ao processar", err);
 */

type LogLevel = "debug" | "info" | "warn" | "error";

const isProd = typeof import.meta !== "undefined" && (import.meta as any).env?.PROD === true;

const LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

// Em produção silenciamos debug/info por padrão. Pode ser sobrescrito via
// localStorage.LOG_LEVEL = "debug" para depuração pontual em campo.
function currentMinLevel(): number {
  try {
    const override =
      typeof window !== "undefined" ? window.localStorage?.getItem("LOG_LEVEL") : null;
    if (override && override in LEVEL_PRIORITY) {
      return LEVEL_PRIORITY[override as LogLevel];
    }
  } catch {
    /* localStorage indisponível (SSR) — ignorar */
  }
  return isProd ? LEVEL_PRIORITY.warn : LEVEL_PRIORITY.debug;
}

function emit(level: LogLevel, tag: string, args: unknown[]) {
  if (LEVEL_PRIORITY[level] < currentMinLevel()) return;
  const prefix = `[${tag}]`;
  // eslint-disable-next-line no-console
  const sink = console[level === "debug" ? "log" : level];
  sink(prefix, ...args);
}

export interface Logger {
  debug(...args: unknown[]): void;
  info(...args: unknown[]): void;
  warn(...args: unknown[]): void;
  error(...args: unknown[]): void;
  child(subTag: string): Logger;
}

export function createLogger(tag: string): Logger {
  return {
    debug: (...args) => emit("debug", tag, args),
    info: (...args) => emit("info", tag, args),
    warn: (...args) => emit("warn", tag, args),
    error: (...args) => emit("error", tag, args),
    child: (subTag: string) => createLogger(`${tag}:${subTag}`),
  };
}

/** Logger raiz para uso pontual; prefira `createLogger("modulo")`. */
export const logger = createLogger("app");
