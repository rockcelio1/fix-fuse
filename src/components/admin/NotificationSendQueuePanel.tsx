import { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, CheckCircle2, AlertTriangle, Clock, Trash2 } from "lucide-react";
import { useNotificationSendQueue, clearFinishedJobs, type SendStatus } from "@/lib/notification-send-queue";

const STATUS_STYLES: Record<SendStatus, { label: string; cls: string; Icon: any }> = {
  queued: { label: "Na fila", cls: "bg-muted text-foreground", Icon: Clock },
  sending: { label: "Enviando", cls: "bg-blue-100 text-blue-800", Icon: Loader2 },
  sent: { label: "Enviado", cls: "bg-emerald-100 text-emerald-800", Icon: CheckCircle2 },
  failed: { label: "Falhou", cls: "bg-destructive/10 text-destructive", Icon: AlertTriangle },
};

/**
 * Painel reutilizável que exibe a fila de envio de notificações.
 * Mostra status em tempo real e permite limpar itens já finalizados.
 */
export function NotificationSendQueuePanel({ filterTemplateId }: { filterTemplateId?: string }) {
  const all = useNotificationSendQueue();
  const jobs = useMemo(
    () => (filterTemplateId ? all.filter((j) => j.templateId === filterTemplateId) : all).slice().reverse(),
    [all, filterTemplateId],
  );
  const pending = jobs.filter((j) => j.status === "queued" || j.status === "sending").length;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <CardTitle className="text-base">Fila de envio de notificações</CardTitle>
            <CardDescription>
              {pending > 0 ? `${pending} em andamento` : "Sem envios em andamento"} — os disparos rodam em segundo plano.
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={clearFinishedJobs} disabled={jobs.length === 0}>
            <Trash2 className="h-3.5 w-3.5 mr-1" /> Limpar finalizados
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {jobs.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum envio ainda. Use "Enviar teste" para começar.</p>
        ) : (
          <ul className="divide-y border rounded-md">
            {jobs.map((j) => {
              const s = STATUS_STYLES[j.status];
              const Icon = s.Icon;
              return (
                <li key={j.id} className="p-2.5 text-sm flex items-start gap-3 flex-wrap">
                  <Badge className={`${s.cls} gap-1`} variant="secondary">
                    <Icon className={`h-3 w-3 ${j.status === "sending" ? "animate-spin" : ""}`} />
                    {s.label}
                  </Badge>
                  <Badge variant="outline" className="text-[10px]">{j.kind === "test" ? "Teste" : "Real"}</Badge>
                  <div className="flex-1 min-w-[200px]">
                    <div className="font-medium truncate">{j.templateName}</div>
                    <div className="text-xs text-muted-foreground truncate">
                      → {j.recipient} · {j.subject}
                    </div>
                    {j.error && <div className="text-xs text-destructive mt-1">{j.error}</div>}
                  </div>
                  <div className="text-[11px] text-muted-foreground whitespace-nowrap">
                    {new Date(j.enqueuedAt).toLocaleTimeString("pt-BR")}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
