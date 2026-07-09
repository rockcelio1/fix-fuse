import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Loader2, ShieldCheck, CheckCircle2, XCircle } from "lucide-react";
import { auditLinks, type AuditedLink } from "@/lib/notification-link-audit";
import { renderTemplateSafe } from "@/lib/notification-template-render";

interface BulkTemplateAuditProps {
  /** Valores de amostra usados para renderizar todos os templates. */
  sampleValues: Record<string, string>;
}

interface Row {
  templateId: string;
  eventKey: string;
  displayName: string;
  links: AuditedLink[];
  broken: number;
  error?: string;
}

/**
 * Audita TODOS os templates de notificação com dados simulados — não envia
 * e-mail nem grava dados. Renderiza cada template, valida rotas e lista
 * qualquer link quebrado por evento para correção imediata.
 */
export function BulkTemplateAudit({ sampleValues }: BulkTemplateAuditProps) {
  const [open, setOpen] = useState(false);
  const [running, setRunning] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);

  const run = async () => {
    setRunning(true);
    setRows([]);
    const { data } = await supabase
      .from("system_notification_templates" as any)
      .select("id,event_key,display_name,subject,body_html")
      .order("display_name");
    const list = ((data as any[]) || []) as Array<{
      id: string; event_key: string; display_name: string; subject: string; body_html: string;
    }>;
    const results: Row[] = [];
    for (const t of list) {
      try {
        // Nota: renderTemplateSafe grava um warning só quando há problema — isto é
        // esperado para auditoria em produção e não envia e-mail.
        const r = await renderTemplateSafe({
          templateId: t.id,
          templateEventKey: t.event_key,
          subject: t.subject,
          body: t.body_html,
          values: sampleValues,
          context: "admin_bulk_audit",
        });
        const links = auditLinks(r.body);
        results.push({
          templateId: t.id,
          eventKey: t.event_key,
          displayName: t.display_name,
          links,
          broken: links.filter((l) => !l.ok).length,
        });
      } catch (e: any) {
        results.push({
          templateId: t.id,
          eventKey: t.event_key,
          displayName: t.display_name,
          links: [],
          broken: 0,
          error: e?.message || String(e),
        });
      }
    }
    setRows(results);
    setRunning(false);
  };

  const totalBroken = rows.reduce((a, r) => a + r.broken, 0);

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => { setOpen(true); run(); }}>
        <ShieldCheck className="h-4 w-4 mr-1" />
        Auditar todos os templates
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Auditoria completa de templates (simulação)</DialogTitle>
            <DialogDescription>
              Renderização em memória com dados de exemplo — nenhum e-mail é enviado
              e nenhum dado do chamado é gravado.
            </DialogDescription>
          </DialogHeader>
          {running && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Renderizando todos os templates…
            </div>
          )}
          {!running && rows.length > 0 && (
            <div className="space-y-3">
              <div className="text-sm">
                {rows.length} template(s) auditado(s) ·{" "}
                {totalBroken === 0 ? (
                  <span className="text-green-700 font-medium">nenhum link quebrado</span>
                ) : (
                  <span className="text-destructive font-medium">{totalBroken} link(s) com problema</span>
                )}
              </div>
              <ul className="divide-y rounded-md border">
                {rows.map((r) => (
                  <li key={r.templateId} className="p-3 text-sm">
                    <div className="flex items-center gap-2">
                      {r.broken === 0 && !r.error ? (
                        <CheckCircle2 className="h-4 w-4 text-green-600" />
                      ) : (
                        <XCircle className="h-4 w-4 text-destructive" />
                      )}
                      <span className="font-medium">{r.displayName}</span>
                      <code className="text-[11px] text-muted-foreground">{r.eventKey}</code>
                    </div>
                    {r.error && <div className="text-destructive text-xs mt-1">Erro: {r.error}</div>}
                    {r.links.filter((l) => !l.ok).map((l, i) => (
                      <div key={i} className="ml-6 mt-1 text-xs text-destructive">
                        ✗ <code className="break-all">{l.href}</code> — {l.reason}
                      </div>
                    ))}
                    {r.links.length === 0 && !r.error && (
                      <div className="ml-6 text-xs text-muted-foreground">Sem links neste template.</div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
