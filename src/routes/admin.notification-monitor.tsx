import { useEffect, useState, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  Loader2,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Clock,
  Wifi,
  WifiOff,
  Bell,
  RotateCw,
  Activity,
  Play,
  Square,
  PauseCircle,
} from "lucide-react";
import { toast } from "sonner";
import { useNotificationProcessing } from "@/hooks/use-notification-processing";

type Delivery = {
  id: string;
  notification_type: string;
  recipient_email: string;
  status: string;
  attempts: number;
  max_attempts: number;
  last_error: string | null;
  next_retry_at: string | null;
  created_at: string;
  updated_at: string;
  event_key: string | null;
};

type Notification = {
  id: string;
  title: string;
  body: string | null;
  recipient_email: string | null;
  recipient_role: string | null;
  priority: string | null;
  type: string | null;
  is_read: boolean;
  created_at: string;
  event_key: string | null;
};

const ADMIN_NOTIFICATION_EMAIL = "cpd@facom.com.br";

const TYPE_LABELS: Record<string, string> = {
  ticket_created: "Novo chamado aberto",
  system_issue_report_created: "Relato de problema enviado",
  ticket_updated: "Chamado atualizado",
  ticket_comment_added: "Nova resposta no chamado",
  ticket_assigned: "Chamado atribuído",
  ticket_resolved: "Chamado resolvido",
  ticket_reopened: "Chamado reaberto",
  ticket_priority_changed: "Prioridade alterada",
  ticket_sla_warning: "Aviso de SLA",
  ticket_sla_breached: "SLA violado",
  notification_delivery_failed: "Falha de entrega",
  system_alert: "Alerta do sistema",
};
const labelType = (t: string) => TYPE_LABELS[t] ?? t;

const STATUS_BADGE: Record<string, { cls: string; icon: any; label: string }> = {
  pending: { cls: "bg-yellow-500/10 text-yellow-600", icon: Clock, label: "Pendente" },
  sent: { cls: "bg-green-500/10 text-green-600", icon: CheckCircle2, label: "Enviado" },
  delivered: { cls: "bg-green-500/10 text-green-600", icon: CheckCircle2, label: "Entregue" },
  failed: { cls: "bg-destructive/10 text-destructive", icon: AlertCircle, label: "Falhou" },
  retrying: { cls: "bg-orange-500/10 text-orange-600", icon: RotateCw, label: "Retentando" },
  archived: { cls: "bg-muted text-muted-foreground", icon: Clock, label: "Arquivado" },
};

export default function NotificationMonitorPage() {
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [archived, setArchived] = useState<Delivery[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [realtime, setRealtime] = useState<"connecting" | "connected" | "disconnected">("connecting");
  const [reprocessing, setReprocessing] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [stats, setStats] = useState({ pending: 0, failed: 0, retrying: 0, sent24h: 0, total24h: 0 });
  const [oldestPendingAt, setOldestPendingAt] = useState<string | null>(null);
  const { paused, pausedAt, pausedBy, start, stop } = useNotificationProcessing();

  const queueHealth: "idle" | "processing" | "stuck" = (() => {
    if (stats.pending === 0 && stats.retrying === 0) return "idle";
    if (oldestPendingAt) {
      const ageMs = Date.now() - new Date(oldestPendingAt).getTime();
      if (ageMs > 5 * 60 * 1000) return "stuck";
    }
    return "processing";
  })();

  const load = useCallback(async () => {
    try {
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      
      const [dq, dqArchived, nf, sPending, sFailed, sRetry, sSent, sTotal] = await Promise.all([
        supabase
          .from("notification_delivery_queue")
          .select("*")
          .eq("recipient_email", ADMIN_NOTIFICATION_EMAIL)
          .neq("status", "archived")
          .order("created_at", { ascending: false })
          .limit(200),
        supabase
          .from("notification_delivery_queue")
          .select("*")
          .eq("status", "archived")
          .order("updated_at", { ascending: false })
          .limit(200),
        supabase
          .from("notifications")
          .select("id,title,body,recipient_email,recipient_role,priority,type,is_read,created_at,event_key")
          .eq("recipient_email", ADMIN_NOTIFICATION_EMAIL)
          .order("created_at", { ascending: false })
          .limit(200),
        supabase
          .from("notification_delivery_queue").select("*", { count: "exact", head: true })
          .eq("recipient_email", ADMIN_NOTIFICATION_EMAIL).eq("status", "pending"),
        supabase
          .from("notification_delivery_queue").select("*", { count: "exact", head: true })
          .eq("recipient_email", ADMIN_NOTIFICATION_EMAIL).eq("status", "failed"),
        supabase
          .from("notification_delivery_queue").select("*", { count: "exact", head: true })
          .eq("recipient_email", ADMIN_NOTIFICATION_EMAIL).eq("status", "retrying"),
        supabase
          .from("notification_delivery_queue").select("*", { count: "exact", head: true })
          .eq("recipient_email", ADMIN_NOTIFICATION_EMAIL)
          .in("status", ["sent", "delivered"]).gte("created_at", since),
        supabase
          .from("notification_delivery_queue").select("*", { count: "exact", head: true })
          .eq("recipient_email", ADMIN_NOTIFICATION_EMAIL)
          .neq("status", "archived").gte("created_at", since),
      ]);
      const deliveriesData = (dq.data || []) as Delivery[];
      setDeliveries(deliveriesData);
      setArchived((dqArchived.data || []) as Delivery[]);
      setNotifications((nf.data || []) as Notification[]);
      const oldestPending = deliveriesData
        .filter((d) => d.status === "pending" || d.status === "retrying")
        .reduce<string | null>((acc, d) => {
          if (!acc) return d.created_at;
          return new Date(d.created_at) < new Date(acc) ? d.created_at : acc;
        }, null);
      setOldestPendingAt(oldestPending);
      setStats({
        pending: sPending.count || 0,
        failed: sFailed.count || 0,
        retrying: sRetry.count || 0,
        sent24h: sSent.count || 0,
        total24h: sTotal.count || 0,
      });
    } catch (e: any) {
      toast.error("Erro ao carregar monitor", { description: e.message });
      throw e;
    } finally {
      setLoading(false);
    }
  }, []);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await load();
      toast.success("Dados atualizados.");
    } catch {
      toast.error("Não foi possível atualizar os dados.");
    } finally {
      setRefreshing(false);
    }
  }, [load]);

  useEffect(() => {
    load().catch(() => {});
    const ch = supabase
      .channel(`notification-monitor-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "notification_delivery_queue" }, () => load().catch(() => {}))
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications" }, () => load().catch(() => {}))
      .subscribe((status) => {
        if (status === "SUBSCRIBED") setRealtime("connected");
        else if (status === "CHANNEL_ERROR" || status === "CLOSED" || status === "TIMED_OUT") setRealtime("disconnected");
      });
    const poll = setInterval(() => load().catch(() => {}), realtime === "connected" ? 60000 : 15000);
    return () => {
      try { supabase.removeChannel(ch); } catch {}
      clearInterval(poll);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  const retryItem = async (id: string) => {
    try {
      const { error } = await supabase
        .from("notification_delivery_queue")
        .update({ status: "pending", next_retry_at: new Date().toISOString(), last_error: null })
        .eq("id", id);
      if (error) throw error;
      toast.success("Item reagendado");
      load();
    } catch (e: any) {
      toast.error("Falha", { description: e.message });
    }
  };

  const reprocessAll = async () => {
    setReprocessing(true);
    try {
      const { data, error } = await supabase.functions.invoke("reprocess-notification-queue", {
        body: { force: true },
      });
      if (error) throw error;
      toast.success("Reprocessamento disparado", {
        description: `${data?.processed || 0} itens processados`,
      });
      load();
    } catch (e: any) {
      toast.error("Falha ao reprocessar", { description: e.message });
    } finally {
      setReprocessing(false);
    }
  };

  const successRate =
    stats.total24h > 0 ? Math.round((stats.sent24h / stats.total24h) * 100) : 100;

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-black tracking-tight flex items-center gap-3">
            <Activity className="h-7 w-7 text-primary" />
            Monitor de Notificações
          </h1>
          <p className="text-muted-foreground mt-1">Saúde, entregas e falhas em tempo real.</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Badge variant={realtime === "connected" ? "default" : "destructive"} className="gap-1">
            {realtime === "connected" ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
            {realtime === "connected" ? "Realtime ativo" : realtime === "connecting" ? "Conectando..." : "Polling (15s)"}
          </Badge>
          <Badge
            className={
              paused
                ? "bg-destructive/10 text-destructive gap-1"
                : queueHealth === "stuck"
                ? "bg-destructive/10 text-destructive gap-1"
                : queueHealth === "processing"
                ? "bg-orange-500/10 text-orange-600 gap-1"
                : "bg-green-500/10 text-green-600 gap-1"
            }
          >
            {paused ? <PauseCircle className="h-3 w-3" /> : queueHealth === "stuck" ? <AlertCircle className="h-3 w-3" /> : queueHealth === "processing" ? <RotateCw className="h-3 w-3 animate-spin" /> : <CheckCircle2 className="h-3 w-3" />}
            {paused
              ? "Fila pausada"
              : queueHealth === "stuck"
              ? `Fila travada (${stats.pending + stats.retrying})`
              : queueHealth === "processing"
              ? `Processando (${stats.pending + stats.retrying})`
              : "Fila ociosa"}
          </Badge>
          {paused ? (
            <Button
              variant="default"
              className="bg-green-600 hover:bg-green-700 text-white"
              disabled={toggling}
              onClick={async () => {
                setToggling(true);
                try {
                  await start();
                  toast.success("Processamento de notificações RETOMADO");
                } catch (e: any) {
                  toast.error("Falha ao iniciar", { description: e.message });
                } finally {
                  setToggling(false);
                }
              }}
            >
              <Play className="h-4 w-4 mr-2" />
              Start (Retomar)
            </Button>
          ) : (
            <Button
              variant="destructive"
              disabled={toggling}
              onClick={async () => {
                if (!confirm("Parar o processamento de notificações? Nenhum alerta sonoro, visual ou de fila será disparado até pressionar Start novamente.")) return;
                setToggling(true);
                try {
                  await stop();
                  toast.success("Processamento de notificações PARADO");
                } catch (e: any) {
                  toast.error("Falha ao parar", { description: e.message });
                } finally {
                  setToggling(false);
                }
              }}
            >
              <Square className="h-4 w-4 mr-2" />
              Stop (Parar)
            </Button>
          )}
          <Button variant="outline" onClick={handleRefresh} disabled={refreshing}>
            {refreshing ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <RefreshCw className="h-4 w-4 mr-2" />}
            {refreshing ? "Atualizando..." : "Atualizar"}
          </Button>
          <Button onClick={reprocessAll} disabled={reprocessing || paused}>
            {reprocessing ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <RotateCw className="h-4 w-4 mr-2" />}
            Reprocessar fila
          </Button>
        </div>
      </div>

      {paused && (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 p-4 flex items-start gap-3">
          <PauseCircle className="h-6 w-6 text-destructive shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-bold text-destructive uppercase text-sm">
              Processamento de notificações está PARADO
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Enquanto pausado: a fila não é processada, alertas sonoros e re-alertas estão silenciados e nenhuma notificação será disparada para destinatários.
              {pausedAt && (
                <> Pausado em {format(new Date(pausedAt), "dd/MM/yyyy HH:mm:ss", { locale: ptBR })}{pausedBy ? ` por ${pausedBy}` : ""}.</>
              )}
              {" "}Pressione <strong>Start</strong> para retomar.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <StatCard label="Pendentes" value={stats.pending} icon={Clock} color="text-yellow-600" />
        <StatCard label="Retentando" value={stats.retrying} icon={RotateCw} color="text-orange-600" />
        <StatCard label="Falhas" value={stats.failed} icon={AlertCircle} color="text-destructive" />
        <StatCard label="Enviados 24h" value={stats.sent24h} icon={CheckCircle2} color="text-green-600" />
        <StatCard label="Taxa sucesso" value={`${successRate}%`} icon={Activity} color="text-primary" />
      </div>

      <Tabs defaultValue="queue">
        <TabsList>
          <TabsTrigger value="queue">Fila de entrega ({deliveries.length})</TabsTrigger>
          <TabsTrigger value="notifications">Notificações ({notifications.length})</TabsTrigger>
          <TabsTrigger value="archived">Histórico arquivado ({archived.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="queue">
          <Card>
            <CardHeader>
              <CardTitle>Notification Delivery Queue</CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="h-6 w-6 animate-spin" />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Tipo</TableHead>
                        <TableHead>Destinatário</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Tentativas</TableHead>
                        <TableHead>Última tentativa</TableHead>
                        <TableHead>Erro</TableHead>
                        <TableHead>Ações</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {deliveries.map((d) => {
                        const s = STATUS_BADGE[d.status] || STATUS_BADGE.pending;
                        const Icon = s.icon;
                        return (
                          <TableRow key={d.id}>
                            <TableCell className="text-sm">{labelType(d.notification_type)}</TableCell>
                            <TableCell className="text-sm">{d.recipient_email}</TableCell>
                            <TableCell>
                              <Badge className={s.cls}>
                                <Icon className="h-3 w-3 mr-1" />
                                {s.label}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-sm">
                              {d.attempts} de {d.max_attempts}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {format(new Date(d.updated_at), "dd/MM HH:mm:ss", { locale: ptBR })}
                            </TableCell>
                            <TableCell className="max-w-[260px] truncate text-xs text-destructive">
                              {d.last_error || "—"}
                            </TableCell>
                            <TableCell>
                              {(d.status === "failed" || d.status === "retrying") && (
                                <Button size="sm" variant="outline" onClick={() => retryItem(d.id)}>
                                  Retentar
                                </Button>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                      {deliveries.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                            Nenhum item na fila.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="notifications">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Bell className="h-5 w-5" />
                Stream de Notificações
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Quando</TableHead>
                      <TableHead>Tipo</TableHead>
                      <TableHead>Destinatário</TableHead>
                      <TableHead>Prioridade</TableHead>
                      <TableHead>Título</TableHead>
                      <TableHead>Lida</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {notifications.map((n) => (
                      <TableRow key={n.id}>
                        <TableCell className="text-xs">
                          {format(new Date(n.created_at), "dd/MM HH:mm:ss", { locale: ptBR })}
                        </TableCell>
                        <TableCell className="text-sm">{labelType(n.type || "—")}</TableCell>
                        <TableCell className="text-sm">{n.recipient_email || n.recipient_role || "—"}</TableCell>
                        <TableCell>
                          <Badge
                            className={
                              n.priority === "high" || n.priority === "critical"
                                ? "bg-destructive/10 text-destructive"
                                : "bg-muted"
                            }
                          >
                            {n.priority || "normal"}
                          </Badge>
                        </TableCell>
                        <TableCell className="max-w-[320px] truncate">{n.title}</TableCell>
                        <TableCell>
                          {n.is_read ? (
                            <CheckCircle2 className="h-4 w-4 text-green-600" />
                          ) : (
                            <Clock className="h-4 w-4 text-yellow-600" />
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                    {notifications.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                          Sem notificações recentes.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="archived">
          <Card>
            <CardHeader>
              <CardTitle>Histórico arquivado</CardTitle>
              <p className="text-xs text-muted-foreground">
                Registros antigos destinados a outros e-mails, mantidos apenas para auditoria.
                Não disparam som, sino ou reprocessamento.
              </p>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tipo</TableHead>
                      <TableHead>Destinatário original</TableHead>
                      <TableHead>Arquivado em</TableHead>
                      <TableHead>Motivo</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {archived.map((d) => (
                      <TableRow key={d.id}>
                        <TableCell className="text-sm">{labelType(d.notification_type)}</TableCell>
                        <TableCell className="text-sm">{d.recipient_email}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {format(new Date(d.updated_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                        </TableCell>
                        <TableCell className="max-w-[420px] truncate text-xs text-muted-foreground">
                          {d.last_error || "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                    {archived.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={4} className="text-center py-8 text-muted-foreground">
                          Nenhum registro arquivado.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function StatCard({
  label,
  value,
  icon: Icon,
  color,
}: {
  label: string;
  value: number | string;
  icon: any;
  color: string;
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-muted-foreground uppercase tracking-wide">{label}</p>
            <p className="text-2xl font-bold mt-1">{value}</p>
          </div>
          <Icon className={`h-6 w-6 ${color}`} />
        </div>
      </CardContent>
    </Card>
  );
}
