import { useMemo } from "react";
import { CheckCircle2, XCircle, ExternalLink } from "lucide-react";

// Rotas reais do sistema (sincronizadas com src/App.tsx)
const KNOWN_ROUTE_PATTERNS: RegExp[] = [
  /^\/$/,
  /^\/chamados(\/.*)?$/,
  /^\/tickets\/[^/]+(\/avaliar)?$/,
  /^\/notificacoes$/,
  /^\/knowledge(\/.*)?$/,
  /^\/settings.*$/,
  /^\/admin\/.*$/,
  /^\/auth\/.*$/,
  /^\/dashboard$/,
  /^\/assets(\/.*)?$/,
  /^\/unsubscribe$/,
];

function classifyHref(href: string): { ok: boolean; reason: string } {
  if (!href || href === "#") return { ok: false, reason: "vazio" };
  if (href.startsWith("mailto:") || href.startsWith("tel:")) return { ok: true, reason: "e-mail/telefone" };
  if (/\{\{[^}]+\}\}/.test(href)) return { ok: false, reason: "variável não substituída" };
  try {
    const u = new URL(href, window.location.origin);
    if (u.origin !== window.location.origin && !u.host.endsWith("facom.com.br")) {
      return { ok: true, reason: "link externo" };
    }
    const path = u.pathname;
    const match = KNOWN_ROUTE_PATTERNS.some((r) => r.test(path));
    return match ? { ok: true, reason: "rota válida" } : { ok: false, reason: `rota desconhecida: ${path}` };
  } catch {
    return { ok: false, reason: "URL inválida" };
  }
}

/**
 * Painel de auditoria: extrai todos os hrefs do HTML já renderizado do template
 * e testa contra as rotas reais do sistema. Não grava nada — é 100% simulação.
 */
export function TemplateLinkAudit({ html }: { html: string }) {
  const links = useMemo(() => {
    const out: { href: string; label: string; ok: boolean; reason: string }[] = [];
    const re = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) !== null) {
      const href = m[1];
      const label = m[2].replace(/<[^>]+>/g, "").trim() || "(sem texto)";
      out.push({ href, label, ...classifyHref(href) });
    }
    return out;
  }, [html]);

  if (!links.length) {
    return <p className="text-sm text-muted-foreground">Nenhum link encontrado neste template.</p>;
  }

  const broken = links.filter((l) => !l.ok).length;

  return (
    <div className="space-y-2">
      <div className="text-xs text-muted-foreground">
        {links.length} link(s) detectado(s){broken > 0 && <> · <span className="text-destructive font-medium">{broken} com problema</span></>}
      </div>
      <ul className="divide-y rounded-md border">
        {links.map((l, i) => (
          <li key={i} className="flex items-start gap-2 p-2 text-xs">
            {l.ok ? <CheckCircle2 className="h-4 w-4 text-green-600 mt-0.5" /> : <XCircle className="h-4 w-4 text-destructive mt-0.5" />}
            <div className="flex-1 min-w-0">
              <div className="font-medium truncate">{l.label}</div>
              <a href={l.href} target="_blank" rel="noreferrer" className="text-primary underline break-all inline-flex items-center gap-1">
                {l.href} <ExternalLink className="h-3 w-3" />
              </a>
              <div className={l.ok ? "text-muted-foreground" : "text-destructive"}>{l.reason}</div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
