/**
 * Logger estruturado para edge functions.
 *
 *   const log = createLogger("send-email");
 *   log.info("queued", { id });
 *   log.error("falha", err);
 */

type Level = "debug" | "info" | "warn" | "error";

export interface EdgeLogger {
  debug: (msg: string, meta?: unknown) => void;
  info: (msg: string, meta?: unknown) => void;
  warn: (msg: string, meta?: unknown) => void;
  error: (msg: string, meta?: unknown) => void;
}

function emit(level: Level, tag: string, msg: string, meta?: unknown) {
  const line = `[${level.toUpperCase()}] [${tag}] ${msg}`;
  if (meta !== undefined) {
    if (level === "error") console.error(line, meta);
    else if (level === "warn") console.warn(line, meta);
    else console.log(line, meta);
  } else {
    if (level === "error") console.error(line);
    else if (level === "warn") console.warn(line);
    else console.log(line);
  }
}

export function createLogger(tag: string): EdgeLogger {
  return {
    debug: (m, meta) => emit("debug", tag, m, meta),
    info: (m, meta) => emit("info", tag, m, meta),
    warn: (m, meta) => emit("warn", tag, m, meta),
    error: (m, meta) => emit("error", tag, m, meta),
  };
}
