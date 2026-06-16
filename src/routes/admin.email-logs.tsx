import { useCallback, useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { AlertCircle, CheckCircle2, Clock, Eye, Loader2, Mail, RefreshCw, Search, Send, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

type EmailRow = {
  id: string;
  source: "operational" | "technical";
  message_id: string | null;
  template_name: string | null;
  recipient_email: string | null;
  email_to?: string | null;
  from_email?: string | null;
  subject?: string | null;
  context?: string | null;
  status: string;
  error_message?: string | null;
  metadata?: any;
  related_user_id?: string | null;
  related_ticket_id?: string | null;
  sent_at?: string | null;
  created_at: string;
};

const statusLabels: Record<string, string> = {
  queued: "Na fila",
  pending: "Na fila",
  sent: "Enviado",
  failed: "Erro",
  dlq: "Não enviado",
  rate_limited: "Aguardando limite",
  suppressed: "Bloqueado",
};

function getHtml(row: EmailRow): string {
  return row.metadata?.html || row.metadata?.payload?.html || row.metadata?.queue_message?.html || "";
}

function getText(row: EmailRow): string {
  return row.metadata?.text || row.metadata?.payload?.text || row.metadata?.queue_message?.text || "";
}

function EmailStatusBadge({ status }: { status: string }) {
  if (status === "sent") {
    return <Badge variant="default"><CheckCircle2 className="mr-1 h-3 w-3" />Enviado</Badge>;
  }
  if (["queued", "pending", "rate_limited"].includes(status)) {
    return <Badge variant="secondary"><Clock className="mr-1 h-3 w-3" />{statusLabels[status] ?? status}</Badge>;
  }
  if (["failed", "dlq", "suppressed"].includes(status)) {
    return <Badge variant="destructive"><XCircle className="mr-1 h-3 w-3" />{statusLabels[status] ?? status}</Badge>;
  }
  return <Badge variant="outline">{statusLabels[status] ?? status}</Badge>;
}

export default function EmailLogsPage() {
  const [rows, setRows] = useState<EmailRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAllowed, setIsAllowed] = useState<boolean | null>(null);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<EmailRow | null>(null);

  const checkAccess = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return false;

    const [adminResult, coordinatorResult] = await Promise.all([
      (supabase as any).rpc("is_admin"),
      (supabase as any).rpc("has_role", { _user_id: user.id, _role: "coordenador" }),
    ]);

    return Boolean(adminResult.data || coordinatorResult.data);
  }, []);

  const fetchRows = useCallback(async () => {
    setLoading(true);
    try {
      const allowed = isAllowed ?? await checkAccess();
      setIsAllowed(allowed);
      if (!allowed) return;

      const [operationalResult, technicalResult] = await Promise.all([
        supabase
          .from("email_send_logs")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(100),
        supabase
          .from("email_send_log")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(100),
      ]);

      if (operationalResult.error) throw operationalResult.error;
      if (technicalResult.error) throw technicalResult.error;

      const operational = ((operationalResult.data ?? []) as any[]).map((row) => ({ ...row, source: "operational" as const }));
      const mergedByMessage = new Map<string, EmailRow>();
      operational.forEach((row) => mergedByMessage.set(row.message_id || row.id, row));

      ((technicalResult.data ?? []) as any[]).forEach((row) => {
        const key = row.message_id || row.id;
        const matching = mergedByMessage.get(key);
        mergedByMessage.set(key, {
          ...(matching ?? {}),
          ...row,
          id: row.id,
          source: "technical" as const,
          subject: matching?.subject ?? row.subject,
          context: matching?.context ?? row.template_name,
          email_to: matching?.email_to ?? row.recipient_email,
          metadata: matching?.metadata ?? row.metadata,
        });
      });

      const merged = Array.from(mergedByMessage.values())
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        .slice(0, 100);

      setRows(merged);
    } catch (error: any) {
      console.error("Erro ao carregar fila de e-mails:", error);
      toast.error("Não foi possível carregar a fila de e-mails.");
    } finally {
      setLoading(false);
    }
  }, [checkAccess, isAllowed]);

  useEffect(() => {
    fetchRows();

    const channel = supabase
      .channel("admin-email-queue")
      .on("postgres_changes", { event: "*", schema: "public", table: "email_send_logs" }, () => fetchRows())
      .on("postgres_changes", { event: "*", schema: "public", table: "email_send_log" }, () => fetchRows())
      .subscribe();

    const timer = window.setInterval(fetchRows, 15000);
    return () => {
      window.clearInterval(timer);
      supabase.removeChannel(channel);
    };
  }, [fetchRows]);

  const filteredRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      const statusOk = statusFilter === "all" || row.status === statusFilter;
      const searchOk = !term || [row.recipient_email, row.email_to, row.subject, row.template_name, row.context]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term));
      return statusOk && searchOk;
    });
  }, [rows, search, statusFilter]);

  const stats = useMemo(() => ({
    total: rows.length,
    queued: rows.filter((row) => ["queued", "pending", "rate_limited"].includes(row.status)).length,
    sent: rows.filter((row) => row.status === "sent").length,
    failed: rows.filter((row) => ["failed", "dlq", "suppressed"].includes(row.status)).length,
  }), [rows]);

  const handleResend = async (row: EmailRow) => {
    const payload = row.metadata?.payload || row.metadata?.queue_message;
    const recipient = row.recipient_email || row.email_to;
    if (!recipient || !row.subject) {
      toast.error("Registro sem destinatário ou assunto para reenfileirar.");
      return;
    }

    const { error } = await supabase.rpc("enqueue_email", {
      message: {
        ...(payload ?? {}),
        to: recipient,
        recipient_email: recipient,
        subject: row.subject,
        html: getHtml(row) || payload?.html,
        text: getText(row) || payload?.text,
        context: row.context || row.template_name || "manual_resend",
        label: row.template_name || row.context || "manual_resend",
        related_user_id: row.related_user_id,
        related_ticket_id: row.related_ticket_id,
        idempotency_key: `resend:${row.id}:${Date.now()}`,
      },
    });

    if (error) {
      toast.error(`Erro ao reenfileirar: ${error.message}`);
      return;
    }
    toast.success("E-mail reenfileirado para envio.");
    fetchRows();
  };

  if (isAllowed === false) {
    return <div className="p-8 text-center text-sm text-muted-foreground">Acesso restrito a administradores e coordenadores.</div>;
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-black uppercase tracking-normal facom-text-shimmer">Fila de e-mails</h1>
          <p className="text-sm text-muted-foreground">Últimos 100 registros, com enviados, pendentes, não enviados, erros e conteúdo.</p>
        </div>
        <Button variant="outline" onClick={fetchRows} disabled={loading}>
          <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} />Atualizar
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Últimos registros</CardTitle></CardHeader><CardContent className="text-2xl font-black">{stats.total}</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Na fila</CardTitle></CardHeader><CardContent className="text-2xl font-black text-muted-foreground">{stats.queued}</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Enviados</CardTitle></CardHeader><CardContent className="text-2xl font-black text-primary">{stats.sent}</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Com erro</CardTitle></CardHeader><CardContent className="text-2xl font-black text-destructive">{stats.failed}</CardContent></Card>
      </div>

      <Card>
        <CardHeader className="space-y-4">
          <div className="flex flex-col gap-3 md:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input className="pl-9" placeholder="Buscar por e-mail, assunto, tipo ou contexto" value={search} onChange={(event) => setSearch(event.target.value)} />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="md:w-56"><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="queued">Na fila</SelectItem>
                <SelectItem value="sent">Enviados</SelectItem>
                <SelectItem value="failed">Com erro</SelectItem>
                <SelectItem value="dlq">Não enviados</SelectItem>
                <SelectItem value="rate_limited">Aguardando limite</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data</TableHead>
                  <TableHead>Destinatário</TableHead>
                  <TableHead>Assunto</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Erro</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={7} className="py-10 text-center"><Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" /></TableCell></TableRow>
                ) : filteredRows.length === 0 ? (
                  <TableRow><TableCell colSpan={7} className="py-10 text-center text-sm text-muted-foreground"><Mail className="mx-auto mb-2 h-8 w-8 opacity-40" />Nenhum e-mail encontrado.</TableCell></TableRow>
                ) : filteredRows.map((row) => (
                  <TableRow key={`${row.source}-${row.id}`}>
                    <TableCell className="whitespace-nowrap text-xs">{format(new Date(row.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}</TableCell>
                    <TableCell className="text-xs font-medium">{row.recipient_email || row.email_to || "-"}</TableCell>
                    <TableCell className="max-w-72 truncate text-xs" title={row.subject || ""}>{row.subject || "Sem assunto"}</TableCell>
                    <TableCell><Badge variant="outline">{row.template_name || row.context || "geral"}</Badge></TableCell>
                    <TableCell><EmailStatusBadge status={row.status} /></TableCell>
                    <TableCell className="max-w-72 truncate text-xs text-destructive" title={row.error_message || ""}>{row.error_message || "-"}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" onClick={() => setSelected(row)} title="Visualizar conteúdo"><Eye className="h-4 w-4" /></Button>
                        <Button variant="ghost" size="icon" onClick={() => handleResend(row)} title="Reenfileirar envio"><Send className="h-4 w-4" /></Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="max-h-[90vh] max-w-4xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Mail className="h-5 w-5" />Visualização do e-mail</DialogTitle>
            <DialogDescription>{selected?.subject || "Sem assunto"}</DialogDescription>
          </DialogHeader>
          {selected && (
            <Tabs defaultValue="preview">
              <TabsList>
                <TabsTrigger value="preview">Prévia</TabsTrigger>
                <TabsTrigger value="text">Texto</TabsTrigger>
                <TabsTrigger value="details">Detalhes</TabsTrigger>
              </TabsList>
              <TabsContent value="preview" className="mt-4">
                {getHtml(selected) ? (
                  <iframe title="Prévia do e-mail" sandbox="" srcDoc={getHtml(selected)} className="h-[520px] w-full rounded-md border bg-background" />
                ) : (
                  <div className="rounded-md border p-6 text-sm text-muted-foreground">Este registro não possui HTML armazenado.</div>
                )}
              </TabsContent>
              <TabsContent value="text" className="mt-4">
                <ScrollArea className="h-[520px] rounded-md border p-4"><pre className="whitespace-pre-wrap text-xs">{getText(selected) || "Sem texto armazenado."}</pre></ScrollArea>
              </TabsContent>
              <TabsContent value="details" className="mt-4">
                <ScrollArea className="h-[520px] rounded-md border p-4"><pre className="whitespace-pre-wrap text-xs">{JSON.stringify(selected, null, 2)}</pre></ScrollArea>
              </TabsContent>
              {selected.error_message && (
                <div className="mt-4 flex gap-2 rounded-md border border-destructive/20 p-3 text-sm text-destructive">
                  <AlertCircle className="h-4 w-4 shrink-0" />{selected.error_message}
                </div>
              )}
            </Tabs>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}