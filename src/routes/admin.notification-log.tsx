import { useEffect, useState, useCallback, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  Loader2,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Clock,
  RotateCw,
  Mail,
  Search,
  ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";

type LogRow = {
  id: string;
  recipient_email: string;
  subject: string;
  notification_type: string;
  status: string;
  last_error: string | null;
  created_at: string;
  updated_at: string;
};

const STATUS_BADGE: Record<
  string,
  { cls: string; icon: any; label: string }
> = {
  pending: { cls: "bg-yellow-500/10 text-yellow-600", icon: Clock, label: "Pendente" },
  sent: { cls: "bg-green-500/10 text-green-600", icon: CheckCircle2, label: "Enviado" },
  delivered: { cls: "bg-green-500/10 text-green-600", icon: CheckCircle2, label: "Entregue" },
  failed: { cls: "bg-destructive/10 text-destructive", icon: AlertCircle, label: "Falhou" },
  retrying: { cls: "bg-orange-500/10 text-orange-600", icon: RotateCw, label: "Retentando" },
  archived: { cls: "bg-muted text-muted-foreground", icon: Clock, label: "Arquivado" },
};

const TYPE_LABELS: Record<string, string> = {
  ticket_created: "Novo chamado",
  ticket_updated: "Chamado atualizado",
  ticket_comment_added: "Nova resposta",
  ticket_assigned: "Chamado atribuído",
  ticket_resolved: "Chamado resolvido",
  ticket_closed: "Chamado fechado",
  ticket_reopened: "Chamado reaberto",
};

export default function NotificationLogPage() {
  const [rows, setRows] = useState<LogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("notification_delivery_queue")
      .select(
        "id, recipient_email, notification_type, status, last_error, created_at, updated_at, payload"
      )
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) {
      toast.error("Erro ao carregar log", { description: error.message });
      setLoading(false);
      return;
    }
    const mapped: LogRow[] = (data || []).map((d: any) => {
      const payload = d.payload || {};
      const subject =
        payload.subject ||
        payload.title ||
        TYPE_LABELS[d.notification_type] ||
        d.notification_type ||
        "—";
      return {
        id: d.id,
        recipient_email: d.recipient_email || "—",
        subject,
        notification_type: d.notification_type,
        status: d.status,
        last_error: d.last_error,
        created_at: d.created_at,
        updated_at: d.updated_at,
      };
    });
    setRows(mapped);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    const ch = supabase
      .channel(`notif-log-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notification_delivery_queue" },
        () => load()
      )
      .subscribe();
    return () => {
      try {
        supabase.removeChannel(ch);
      } catch {}
    };
  }, [load]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
    toast.success("Log atualizado");
  };

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (search) {
        const q = search.toLowerCase();
        if (
          !r.recipient_email.toLowerCase().includes(q) &&
          !r.subject.toLowerCase().includes(q) &&
          !(r.last_error || "").toLowerCase().includes(q)
        )
          return false;
      }
      return true;
    });
  }, [rows, statusFilter, search]);

  const displayNameErrors = useMemo(
    () =>
      rows.filter(
        (r) =>
          (r.last_error || "").toLowerCase().includes("display_name") ||
          (r.last_error || "").toLowerCase().includes('column "display_name"')
      ),
    [rows]
  );

  const stats = useMemo(() => {
    const s = { total: rows.length, sent: 0, failed: 0, pending: 0 };
    for (const r of rows) {
      if (r.status === "sent" || r.status === "delivered") s.sent++;
      else if (r.status === "failed") s.failed++;
      else if (r.status === "pending" || r.status === "retrying") s.pending++;
    }
    return s;
  }, [rows]);

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-3xl font-black tracking-tight flex items-center gap-3">
            <Mail className="h-7 w-7 text-primary" />
            Log de Notificações
          </h1>
          <p className="text-muted-foreground mt-1">
            Destinatário, assunto e status de envio de todas as notificações.
          </p>
        </div>
        <Button variant="outline" onClick={handleRefresh} disabled={refreshing}>
          {refreshing ? (
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
          ) : (
            <RefreshCw className="h-4 w-4 mr-2" />
          )}
          Atualizar
        </Button>
      </div>

      {displayNameErrors.length > 0 ? (
        <Alert variant="destructive">
          <ShieldAlert className="h-4 w-4" />
          <AlertTitle>Atenção: encontrado erro com "display_name"</AlertTitle>
          <AlertDescription>
            {displayNameErrors.length} envio(s) falharam com mensagem referente a{" "}
            <code>display_name</code>. Use o filtro de status "Falhou" abaixo
            para inspecionar.
          </AlertDescription>
        </Alert>
      ) : (
        <Alert>
          <CheckCircle2 className="h-4 w-4" />
          <AlertTitle>Nenhum erro de display_name detectado</AlertTitle>
          <AlertDescription>
            Todas as notificações estão usando <code>full_name</code> corretamente.
          </AlertDescription>
        </Alert>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard label="Total" value={stats.total} />
        <StatCard label="Enviados" value={stats.sent} color="text-green-600" />
        <StatCard label="Pendentes" value={stats.pending} color="text-yellow-600" />
        <StatCard label="Falhas" value={stats.failed} color="text-destructive" />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Envios</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Buscar por destinatário, assunto ou erro..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[180px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os status</SelectItem>
                <SelectItem value="sent">Enviado</SelectItem>
                <SelectItem value="delivered">Entregue</SelectItem>
                <SelectItem value="pending">Pendente</SelectItem>
                <SelectItem value="retrying">Retentando</SelectItem>
                <SelectItem value="failed">Falhou</SelectItem>
                <SelectItem value="archived">Arquivado</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {loading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Destinatário</TableHead>
                    <TableHead>Assunto</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Data</TableHead>
                    <TableHead>Erro</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((r) => {
                    const s = STATUS_BADGE[r.status] || STATUS_BADGE.pending;
                    const Icon = s.icon;
                    return (
                      <TableRow key={r.id}>
                        <TableCell className="text-sm">{r.recipient_email}</TableCell>
                        <TableCell className="text-sm">{r.subject}</TableCell>
                        <TableCell>
                          <Badge className={s.cls}>
                            <Icon className="h-3 w-3 mr-1" />
                            {s.label}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {format(new Date(r.updated_at), "dd/MM/yyyy HH:mm:ss", {
                            locale: ptBR,
                          })}
                        </TableCell>
                        <TableCell className="max-w-[320px] text-xs text-destructive">
                          {r.last_error || "—"}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {filtered.length === 0 && (
                    <TableRow>
                      <TableCell
                        colSpan={5}
                        className="text-center py-8 text-muted-foreground"
                      >
                        Nenhum registro encontrado.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function StatCard({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color?: string;
}) {
  return (
    <Card>
      <CardContent className="pt-6">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className={`text-3xl font-bold mt-1 ${color || ""}`}>{value}</p>
      </CardContent>
    </Card>
  );
}
