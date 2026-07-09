/**
 * CORS com allowlist explícita (SEC-006).
 *
 * `buildCorsHeaders(req)` valida o header `Origin` da requisição:
 *  - Se o Origin bater na allowlist (produção, staging, previews Lovable),
 *    devolve exatamente esse Origin em `Access-Control-Allow-Origin`.
 *  - Se não bater ou estiver ausente (chamadas server-to-server), devolve o
 *    domínio de produção como padrão seguro. Chamadas server-to-server não
 *    validam CORS no browser, portanto continuam funcionando.
 *
 * `corsHeaders` legado permanece exportado com wildcard para não quebrar
 * funções ainda não migradas. Novas funções DEVEM usar `buildCorsHeaders`.
 *
 * Importe assim em edge functions públicas:
 *   import { buildCorsHeaders, handlePreflight } from "../_shared/cors.ts";
 *   const cors = buildCorsHeaders(req);
 *   const pre = handlePreflight(req); if (pre) return pre;
 */

const ALLOWED_ORIGINS: string[] = [
  "https://chamado.facom.com.br",
  "https://fix-fuse.lovable.app",
];

// Padrões aceitos para previews do Lovable (mesmo project id).
const ALLOWED_PATTERNS: RegExp[] = [
  /^https:\/\/[a-z0-9-]+--70461f36-ead0-4243-9c7b-236d49c91ca4\.lovable\.app$/i,
  /^https:\/\/id-preview--70461f36-ead0-4243-9c7b-236d49c91ca4\.lovable\.app$/i,
];

const BASE_HEADERS = {
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-application-name, x-webhook-signature, x-webhook-timestamp",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  "Access-Control-Max-Age": "86400",
  "Vary": "Origin",
};

function isOriginAllowed(origin: string | null): boolean {
  if (!origin) return false;
  if (ALLOWED_ORIGINS.includes(origin)) return true;
  return ALLOWED_PATTERNS.some((rx) => rx.test(origin));
}

/** Constrói headers CORS validando a origem da requisição. */
export function buildCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("Origin");
  const allowed = isOriginAllowed(origin);
  return {
    ...BASE_HEADERS,
    "Access-Control-Allow-Origin": allowed ? (origin as string) : ALLOWED_ORIGINS[0],
  };
}

/** Preflight helper usando allowlist. */
export function handlePreflight(req: Request): Response | null {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: buildCorsHeaders(req) });
  }
  return null;
}

/**
 * @deprecated Use `buildCorsHeaders(req)`. Mantido apenas para compatibilidade
 * com funções ainda não migradas. Não usar em código novo.
 */
export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  ...BASE_HEADERS,
};
