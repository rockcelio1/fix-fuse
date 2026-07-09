/**
 * Auditoria centralizada de links dos templates de notificação.
 *
 * Compartilhada entre a pré-visualização (UI de admin) e o render que roda
 * antes do envio real, para garantir que:
 *  - todo href aponta para uma rota real do sistema;
 *  - variáveis de URL desconhecidas caem em fallbacks seguros;
 *  - o log de renderização inclui todos os links gerados para auditoria.
 */

// Rotas reais do sistema (sincronizadas com src/App.tsx).
export const KNOWN_ROUTE_PATTERNS: RegExp[] = [
  /^\/$/,
  /^\/chamados(\/.*)?$/,
  /^\/tickets\/[^/]+(\/avaliar)?$/,
  /^\/notificacoes$/,
  /^\/knowledge(\/.*)?$/,
  /^\/settings.*$/,
  /^\/configuracoes.*$/,
  /^\/admin\/.*$/,
  /^\/auth\/.*$/,
  /^\/dashboard$/,
  /^\/assets(\/.*)?$/,
  /^\/unsubscribe$/,
  /^\/login$/,
  /^\/register$/,
  /^\/forgot-password$/,
  /^\/reset-password$/,
  /^\/verify-email$/,
];

const APP_ORIGIN =
  typeof window !== "undefined" ? window.location.origin : "https://chamado.facom.com.br";

export interface AuditedLink {
  href: string;
  label: string;
  ok: boolean;
  reason: string;
}

export function classifyHref(href: string): { ok: boolean; reason: string } {
  if (!href || href === "#") return { ok: false, reason: "vazio" };
  if (href.startsWith("mailto:") || href.startsWith("tel:"))
    return { ok: true, reason: "e-mail/telefone" };
  if (/\{\{[^}]+\}\}/.test(href)) return { ok: false, reason: "variável não substituída" };
  try {
    const u = new URL(href, APP_ORIGIN);
    if (u.origin !== APP_ORIGIN && !u.host.endsWith("facom.com.br")) {
      return { ok: true, reason: "link externo" };
    }
    const path = u.pathname;
    const match = KNOWN_ROUTE_PATTERNS.some((r) => r.test(path));
    return match
      ? { ok: true, reason: "rota válida" }
      : { ok: false, reason: `rota desconhecida: ${path}` };
  } catch {
    return { ok: false, reason: "URL inválida" };
  }
}

/** Extrai e classifica todos os `<a href>` do HTML renderizado. */
export function auditLinks(html: string): AuditedLink[] {
  const out: AuditedLink[] = [];
  const re = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html || "")) !== null) {
    const href = m[1];
    const label = m[2].replace(/<[^>]+>/g, "").trim() || "(sem texto)";
    out.push({ href, label, ...classifyHref(href) });
  }
  return out;
}

/**
 * Fallback automático para variáveis de URL desconhecidas — evita gerar links
 * quebrados quando o backend esquece de popular a variável.
 */
export function urlFallbackFor(varName: string, ticketId?: string | number | null): string | null {
  const t = ticketId ? String(ticketId) : "";
  const map: Record<string, string> = {
    ticket_url: t ? `${APP_ORIGIN}/tickets/${t}` : `${APP_ORIGIN}/chamados`,
    evaluation_url: t ? `${APP_ORIGIN}/tickets/${t}/avaliar` : `${APP_ORIGIN}/chamados`,
    ticket_link: t ? `${APP_ORIGIN}/tickets/${t}` : `${APP_ORIGIN}/chamados`,
    dashboard_url: `${APP_ORIGIN}/dashboard`,
    notifications_url: `${APP_ORIGIN}/notificacoes`,
    knowledge_url: `${APP_ORIGIN}/knowledge`,
    system_url: APP_ORIGIN,
    support_url: `${APP_ORIGIN}/knowledge`,
  };
  if (map[varName]) return map[varName];
  // Qualquer variável terminada em _url cai para a home autenticada.
  if (/_url$/.test(varName)) return `${APP_ORIGIN}/chamados`;
  return null;
}
