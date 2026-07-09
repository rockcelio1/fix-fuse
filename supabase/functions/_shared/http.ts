/**
 * Respostas HTTP padronizadas para edge functions.
 *
 *   return jsonOk({ id: 1 });
 *   return jsonError("Não encontrado", 404);
 *
 * SEC-015: `jsonError` NUNCA devolve stack, `cause` ou `raw` ao cliente.
 * Se o caller passar esses campos em `extra`, eles são removidos aqui —
 * a informação técnica deve ir para logs do servidor com correlation_id.
 */

import { corsHeaders } from "./cors.ts";

const JSON_HEADERS = { ...corsHeaders, "Content-Type": "application/json" };

const SENSITIVE_KEYS = new Set([
  "stack",
  "cause",
  "raw",
  "body",
  "detail",
  "details",
  "trace",
  "traceback",
  "sql",
  "query",
  "hint",
]);

function scrubExtra(extra?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!extra) return undefined;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(extra)) {
    if (SENSITIVE_KEYS.has(k.toLowerCase())) continue;
    // Aceita apenas primitivos e objetos rasos serializáveis
    if (v === null || v === undefined) continue;
    const t = typeof v;
    if (t === "string" || t === "number" || t === "boolean") {
      out[k] = v;
    } else if (t === "object") {
      // Recursivo em 1 nível para não vazar `err.cause.stack`
      out[k] = scrubExtra(v as Record<string, unknown>);
    }
  }
  return out;
}

export function jsonOk<T>(data: T, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

export function jsonError(message: string, status = 400, extra?: Record<string, unknown>): Response {
  const scrubbed = scrubExtra(extra);
  return new Response(
    JSON.stringify({ error: message, ...(scrubbed ?? {}) }),
    { status, headers: JSON_HEADERS },
  );
}
