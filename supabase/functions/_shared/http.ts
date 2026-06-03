/**
 * Respostas HTTP padronizadas para edge functions.
 *
 *   return jsonOk({ id: 1 });
 *   return jsonError("Não encontrado", 404);
 */

import { corsHeaders } from "./cors.ts";

const JSON_HEADERS = { ...corsHeaders, "Content-Type": "application/json" };

export function jsonOk<T>(data: T, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

export function jsonError(message: string, status = 400, extra?: Record<string, unknown>): Response {
  return new Response(
    JSON.stringify({ error: message, ...(extra ?? {}) }),
    { status, headers: JSON_HEADERS },
  );
}
