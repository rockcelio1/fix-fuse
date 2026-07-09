/**
 * Guarda contra SSRF em edge functions (SEC-008).
 *
 * Restringe chamadas HTTP externas a hosts explicitamente permitidos.
 * Toda integração com OneDrive deve passar pelo Lovable Connector Gateway;
 * qualquer URL diferente indica bug ou tentativa de abuso e deve falhar
 * imediatamente antes do fetch.
 */

const ALLOWED_HOSTS = new Set<string>([
  "connector-gateway.lovable.dev",
  "graph.microsoft.com",
  "login.microsoftonline.com",
]);

export function assertAllowedOutboundUrl(target: string, opts: { allow?: string[] } = {}): URL {
  let url: URL;
  try {
    url = new URL(target);
  } catch {
    throw new Error(`[ssrf-guard] URL inválida: ${target.slice(0, 80)}`);
  }
  if (url.protocol !== "https:") {
    throw new Error(`[ssrf-guard] Protocolo bloqueado: ${url.protocol}`);
  }
  const allowed = new Set<string>([...ALLOWED_HOSTS, ...(opts.allow ?? [])]);
  if (!allowed.has(url.hostname)) {
    throw new Error(`[ssrf-guard] Host não permitido: ${url.hostname}`);
  }
  return url;
}

/** Wrapper de `fetch` que valida a URL antes de sair para a rede. */
export async function safeFetch(target: string, init?: RequestInit, opts?: { allow?: string[] }): Promise<Response> {
  const url = assertAllowedOutboundUrl(target, opts);
  return await fetch(url.toString(), init);
}
