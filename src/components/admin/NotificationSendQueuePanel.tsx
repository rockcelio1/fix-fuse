import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { Loader2, CheckCircle2, AlertTriangle, Clock, Ban, RotateCw, Eye, XCircle } from "lucide-react";
import {
  fetchRecentJobs, retryNotificationSend, cancelNotificationSend,
  type SendJob, type SendStatus,
} from "@/lib/notification-send-queue";
import { toast } from "sonner";

const STATUS_STYLES: Record<SendStatus, { label: string; cls: string; Icon: any }> = {
  queued:    { label: "Na fila",   cls: "bg-muted text-foreground",         Icon: Clock },
  sending:   { label: "Enviando",  cls: "bg-blue-100 text-blue-800",        Icon: Loader2 },
  sent:      { label: "Enviado",   cls: "bg-emerald-100 text-emerald-800",  Icon: CheckCircle2 },
  failed:    { label: "Falhou",    cls: "bg-destructive/10 text-destructive", Icon: AlertTriangle },
  cancelled: { label: "Cancelado", cls: "bg-muted text-muted-foreground",   Icon: XCircle },
};

/**
 * Painel persistente da fila de envio de notificações.
 * - Carrega jobs do Postgres (sobrevive a recarregar a página).
 * - Atualiza status em tempo real via Realtime.
 * - Permite reencaminhar (retry) e cancelar.
 * - Abre modal com detalhes completos do envio.
 */
export function NotificationSendQueuePanel({ filterTemplateId }: { filterTemplateId?: string }) {
  const [jobs, setJobs] = useState<SendJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<SendJob | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const data = await fetchRecentJobs({ templateId: filterTemplateId, limit: 100 });
    setJobs(data);
    setLoading(false);
  };

  useEffect(() => {
    load();
    const channel = supabase
      .channel(`notification_send_jobs_${filterTemplateId ?? "all"}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notification_send_jobs" },
        (payload) => {
          const row = (payload.new || payload.old) as SendJob | undefined;
          if (!row) return;
          if (filterTemplateId && row.template_id !== filterTemplateId) return;
          setJobs((prev) => {
            if (payload.eventType === "DELETE") return prev.filter((j) => j.id !== row.id);
            const next = prev.filter((j) => j.id !== row.id);
            return [payload.new as SendJob, ...next].slice(0, 100);
          });
        },
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterTemplateId]);

  const pending = useMemo(
    () => jobs.filter((j) => j.status === "queued" || j.status === "sending").length,
    [jobs],
  );

  const handleRetry = async (job: SendJob) => {
    setActingId(job.id);
    const r = await retryNotificationSend(job.id);
    setActingId(null);
    if (r) toast.success("Envio reencaminhado");
    else toast.error("Falha ao reencaminhar");
  };

  const handleCancel = async (job: SendJob) => {
    setActingId(job.id);
    const ok = await cancelNotificationSend(job.id);
    setActingId(null);
    if (ok) toast.success("Envio cancelado");
    else toast.error("Não foi possível cancelar (já enviado?)");
  };

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <CardTitle className="text-base">Fila de envio de notificações</CardTitle>
              <CardDescription>
                {loading
                  ? "Carregando…"
                  : pending > 0
                  ? `${pending} em andamento`
                  : "Sem envios em andamento"}
                {" "}— persistido no banco, atualizado em tempo real.
              </CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={load} disabled={loading}>
              {loading ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : null}
              Atualizar
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {jobs.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum envio registrado ainda.</p>
          ) : (
            <ul className="divide-y border rounded-md">
              {jobs.map((j) => {
                const s = STATUS_STYLES[j.status];
                const Icon = s.Icon;
                const canCancel = j.status === "queued" || j.status === "failed";
                const canRetry = j.status === "failed" || j.status === "cancelled";
                const busy = actingId === j.id;
                return (
                  <li key={j.id} className="p-2.5 text-sm flex items-start gap-3 flex-wrap">
                    <Badge className={`${s.cls} gap-1`} variant="secondary">
                      <Icon className={`h-3 w-3 ${j.status === "sending" ? "animate-spin" : ""}`} />
                      {s.label}
                    </Badge>
                    <Badge variant="outline" className="text-[10px]">
                      {j.kind === "test" ? "Teste" : "Real"}
                    </Badge>
                    {j.retry_count > 0 && (
                      <Badge variant="outline" className="text-[10px]">retry #{j.retry_count}</Badge>
                    )}
                    <div className="flex-1 min-w-[200px]">
                      <div className="font-medium truncate">
                        {j.template_name || "—"}
                        {j.template_event_key && (
                          <code className="ml-2 text-[10px] text-muted-foreground">{j.template_event_key}</code>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground truncate">
                        → {j.recipient_email} · {j.subject}
                      </div>
                      {j.error_message && (
                        <div className="text-xs text-destructive mt-1 line-clamp-2">{j.error_message}</div>
                      )}
                    </div>
                    <div className="flex items-center gap-1 flex-wrap">
                      <span className="text-[11px] text-muted-foreground whitespace-nowrap">
                        {new Date(j.created_at).toLocaleTimeString("pt-BR")}
                      </span>
                      <Button size="sm" variant="ghost" onClick={() => setSelected(j)} title="Ver detalhes">
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                      {canRetry && (
                        <Button size="sm" variant="ghost" disabled={busy} onClick={() => handleRetry(j)} title="Reencaminhar">
                          <RotateCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
                        </Button>
                      )}
                      {canCancel && (
                        <Button size="sm" variant="ghost" disabled={busy} onClick={() => handleCancel(j)} title="Cancelar">
                          <Ban className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Detalhe do envio</DialogTitle>
            <DialogDescription>Dados completos do disparo, variáveis renderizadas e erro (se houver).</DialogDescription>
          </DialogHeader>
          {selected && (
            <div className="space-y-3 text-sm max-h-[70vh] overflow-auto">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Status"><Badge className={STATUS_STYLES[selected.status].cls}>{STATUS_STYLES[selected.status].label}</Badge></Field>
                <Field label="Tipo">{selected.kind === "test" ? "Teste" : "Real"}</Field>
                <Field label="Template">{selected.template_name || "—"}</Field>
                <Field label="Event key"><code className="text-xs">{selected.template_event_key || "—"}</code></Field>
                <Field label="Destinatário">{selected.recipient_email}</Field>
                <Field label="Contexto"><code className="text-xs">{selected.context || "—"}</code></Field>
                <Field label="Criado">{new Date(selected.created_at).toLocaleString("pt-BR")}</Field>
                <Field label="Finalizado">{selected.finished_at ? new Date(selected.finished_at).toLocaleString("pt-BR") : "—"}</Field>
                <Field label="Cenário">{selected.scenario_id || "—"}</Field>
                <Field label="Retry">{selected.retry_count > 0 ? `#${selected.retry_count}` : "—"}{selected.retry_of && <span className="text-xs text-muted-foreground"> (de {selected.retry_of.slice(0,8)}…)</span>}</Field>
                <Field label="email_send_logs.id">{selected.email_log_id || "—"}</Field>
              </div>

              <div>
                <div className="text-xs font-semibold text-muted-foreground mb-1">Assunto</div>
                <div className="border rounded p-2 bg-muted/30 text-sm">{selected.subject || "—"}</div>
              </div>

              <div>
                <div className="text-xs font-semibold text-muted-foreground mb-1">
                  Variáveis usadas no render ({Object.keys(selected.rendered_variables || {}).length})
                </div>
                <pre className="border rounded p-2 bg-muted/30 text-[11px] overflow-auto max-h-48">
{JSON.stringify(selected.rendered_variables || {}, null, 2)}
                </pre>
              </div>

              {selected.error_message && (
                <div>
                  <div className="text-xs font-semibold text-destructive mb-1">Erro completo</div>
                  <pre className="border border-destructive/40 bg-destructive/10 text-destructive rounded p-2 text-[11px] whitespace-pre-wrap">
{selected.error_message}
                  </pre>
                </div>
              )}

              <details>
                <summary className="cursor-pointer text-xs text-muted-foreground">HTML renderizado</summary>
                <iframe sandbox="" srcDoc={selected.html || ""} className="w-full min-h-[300px] border rounded mt-2 bg-white" title="HTML do envio" />
              </details>
            </div>
          )}
          <DialogFooter className="flex flex-wrap gap-2">
            {selected && (selected.status === "failed" || selected.status === "cancelled") && (
              <Button onClick={() => selected && handleRetry(selected)}>
                <RotateCw className="h-4 w-4 mr-1" /> Reencaminhar
              </Button>
            )}
            {selected && (selected.status === "queued" || selected.status === "failed") && (
              <Button variant="outline" onClick={() => selected && handleCancel(selected)}>
                <Ban className="h-4 w-4 mr-1" /> Cancelar
              </Button>
            )}
            <Button variant="ghost" onClick={() => setSelected(null)}>Fechar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="break-all">{children}</div>
    </div>
  );
}
