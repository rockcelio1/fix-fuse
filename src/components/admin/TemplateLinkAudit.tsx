import { useMemo } from "react";
import { CheckCircle2, XCircle, ExternalLink } from "lucide-react";
import { auditLinks } from "@/lib/notification-link-audit";

/**
 * Painel de auditoria: extrai todos os hrefs do HTML já renderizado do template
 * e testa contra as rotas reais do sistema. Não grava nada — é 100% simulação.
 */
export function TemplateLinkAudit({ html }: { html: string }) {
  const links = useMemo(() => auditLinks(html), [html]);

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
