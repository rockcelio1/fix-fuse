import { useState, useEffect, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Loader2, Search, RefreshCw, Mail, AlertCircle, CheckCircle2, Clock, Send, Eye, FileJson } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";


export default function EmailLogsPage() {
  const [activeTab, setActiveTab] = useState("logs");
  const [queue, setQueue] = useState<any[]>([]);
  const [stats, setStats] = useState({
    sentToday: 0,
    sentLastHour: 0,
    pending: 0,
    failed: 0,
    rateLimited: 0
  });
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterTemplate, setFilterTemplate] = useState("all");
  const [filterDomain, setFilterDomain] = useState("all");
  const [filterContext, setFilterContext] = useState("all");
  const [filterIdempotency, setFilterIdempotency] = useState("");
  const [sortOrder, setSortOrder] = useState<"recent" | "az" | "za">("recent");
  const [availableTemplates, setAvailableTemplates] = useState<string[]>([]);
  const [availableDomains, setAvailableDomains] = useState<string[]>([]);
  const [availableContexts, setAvailableContexts] = useState<string[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);

  const [selectedLog, setSelectedLog] = useState<any | null>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);

  const resendIssueLogs = useMemo(() => {
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    return logs.filter((log) => {
      const ts = log.created_at ? new Date(log.created_at).getTime() : 0;
      if (!ts || ts < cutoff) return false;
      const details = JSON.stringify({
        provider: log.provider,
        metadataProvider: log?.metadata?.provider,
        error: log.error_message,
        from: log.from_email || log?.metadata?.from,
      }).toLowerCase();
      return ["failed", "dlq", "rate_limited"].includes(log.status)
        && (log.provider === "resend"
          || details.includes("resend")
          || details.includes("domain not verified")
          || details.includes("api key"));
    });
  }, [logs]);

  // Extrai causa real do último erro do Resend (statusCode/name/message)
  const resendIssueSummary = useMemo(() => {
    if (resendIssueLogs.length === 0) return null;
    const latest = resendIssueLogs[0];
    const raw = latest.error_message || "";
    let code: string | number | undefined;
    let name: string | undefined;
    let message: string | undefined;
    try {
      const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
      code = parsed?.statusCode ?? parsed?.code;
      name = parsed?.name ?? parsed?.type;
      message = parsed?.message;
    } catch {
      message = typeof raw === "string" ? raw : undefined;
    }
    let hint = "consulte o erro técnico no log";
    const n = (name || "").toLowerCase();
    const m = (message || "").toLowerCase();
    if (code === 401 || n.includes("validation_error") || m.includes("api key")) {
      hint = "API Key do Resend ausente ou inválida";
    } else if (m.includes("domain") && m.includes("verif")) {
      hint = "domínio ainda não verificado no Resend";
    } else if (n.includes("from") || m.includes("from") || m.includes("sender")) {
      hint = "remetente (FROM) não pertence ao domínio verificado no Resend";
    } else if (code === 429 || n.includes("rate")) {
      hint = "limite de envio (rate limit) atingido no Resend";
    }
    return { hint, code, name, message, when: latest.created_at };
  }, [resendIssueLogs]);

  const fetchQueue = async () => {
    try {
      const { data, error } = await supabase
        .from("email_queue")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      setQueue(data || []);
    } catch (error) {
      console.error("Erro ao buscar fila:", error);
    }
  };

  const fetchStats = async () => {
    try {
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
      const lastHour = new Date(now.getTime() - 60 * 60 * 1000).toISOString();

      const [
        { count: sentToday },
        { count: sentLastHour },
        { count: pending },
        { count: failed },
        { count: rateLimited }
      ] = await Promise.all([
        supabase.from("email_send_logs").select("*", { count: 'exact', head: true }).eq("status", "sent").gte("created_at", today),
        supabase.from("email_send_logs").select("*", { count: 'exact', head: true }).eq("status", "sent").gte("created_at", lastHour),
        supabase.from("email_queue").select("*", { count: 'exact', head: true }).in("status", ["pending", "queued"]),
        supabase.from("email_queue").select("*", { count: 'exact', head: true }).eq("status", "failed"),
        supabase.from("email_queue").select("*", { count: 'exact', head: true }).eq("status", "rate_limited")
      ]);

      setStats({
        sentToday: sentToday || 0,
        sentLastHour: sentLastHour || 0,
        pending: pending || 0,
        failed: failed || 0,
        rateLimited: rateLimited || 0
      });
    } catch (error) {
      console.error("Erro ao buscar estatísticas:", error);
    }
  };

  const fetchLogs = async () => {
    setLoading(true);
    try {
      let query = supabase
        .from("email_send_logs")
        .select("*");

      if (sortOrder === "recent") {
        query = query.order("created_at", { ascending: false });
      } else {
        query = query.order("recipient_email", { ascending: sortOrder === "az" });
      }

      if (filterStatus !== "all") {
        query = query.eq("status", filterStatus);
      }

      if (filterTemplate !== "all") {
        query = query.eq("template_name", filterTemplate);
      }

      if (filterDomain !== "all") {
        query = query.or(`recipient_email.ilike.%@${filterDomain},email_to.ilike.%@${filterDomain}`);
      }

      if (filterContext !== "all") {
        query = query.eq("context", filterContext);
      }

      if (filterIdempotency.trim()) {
        query = query.eq("metadata->>idempotency_key", filterIdempotency.trim());
      }

      if (searchTerm) {
        query = query.ilike("email_to", `%${searchTerm}%`);
      }

      const { data, error } = await query.limit(200);

      if (error) throw error;
      const rows = data || [];
      setLogs(rows);

      // Compute distinct templates / domains / contexts for filter dropdowns
      const tmpls = Array.from(new Set(rows.map((r: any) => r.template_name).filter(Boolean))).sort();
      const doms = Array.from(
        new Set(rows.map((r: any) => (r.recipient_email || r.email_to || "").split("@")[1]).filter(Boolean))
      ).sort();
      const ctxs = Array.from(new Set(rows.map((r: any) => r.context).filter(Boolean))).sort();
      setAvailableTemplates((prev) => Array.from(new Set([...(prev || []), ...tmpls])).sort());
      setAvailableDomains((prev) => Array.from(new Set([...(prev || []), ...doms])).sort());
      setAvailableContexts((prev) => Array.from(new Set([...(prev || []), ...ctxs])).sort());

    } catch (error: any) {
      console.error("Erro ao buscar logs:", error);
      const detail = error?.message || error?.details || error?.hint || JSON.stringify(error);
      toast.error(`Erro ao carregar os logs de e-mail: ${detail}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const checkAdmin = async () => {
      fetchStats();
      fetchQueue();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setIsAdmin(false);
        return;
      }

      // Robust admin check: try is_admin RPC first (uses user_roles table),
      // fall back to profiles.role / system admin email.
      let allowed = false;
      try {
        const { data: isAdminRpc } = await supabase.rpc("is_admin", { _user_id: user.id });
        if (isAdminRpc === true) allowed = true;
      } catch (e) {
        console.warn("is_admin RPC indisponível, usando fallback:", e);
      }

      if (!allowed) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("role, email")
          .eq("id", user.id)
          .maybeSingle();
        const isSystemAdmin = profile?.email === "cpd@facom.com.br";
        const hasAdminRole = ["admin", "administrador", "administrator"].includes(profile?.role || "");
        allowed = isSystemAdmin || hasAdminRole;
      }

      setIsAdmin(allowed);
      if (allowed) {
        fetchLogs();
      }
    };

    checkAdmin();
  }, [filterStatus, filterTemplate, filterDomain, filterContext, sortOrder]);

  const handleResend = async (log: any) => {

    const recipient = log.recipient_email || log.email_to;
    if (!recipient) {
      toast.error("Não foi possível reenviar o e-mail porque o destinatário não foi encontrado.");
      return;
    }
    try {
      toast.loading("Reenviando e-mail...", { id: "resend-email" });
      const { data, error } = await supabase.rpc("enqueue_email", {
        message: {
          to: recipient,
          recipient_email: recipient,
          subject: log.subject,
          context: log.context,
          related_user_id: log.related_user_id,
          related_ticket_id: log.related_ticket_id
        }
      });

      if (error) throw error;
      toast.success("E-mail reenviado para a fila!", { id: "resend-email" });
      fetchLogs();
    } catch (error: any) {
      toast.error(`Erro ao reenviar: ${error.message}`, { id: "resend-email" });
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "sent":
        return <Badge className="bg-green-500 hover:bg-green-600"><CheckCircle2 className="w-3 h-3 mr-1" /> Enviado</Badge>;
      case "failed":
      case "dlq":
        return <Badge variant="destructive"><AlertCircle className="w-3 h-3 mr-1" /> Falhou</Badge>;
      case "pending":
      case "queued":
        return <Badge variant="outline" className="text-yellow-600 border-yellow-600"><Clock className="w-3 h-3 mr-1" /> Na fila</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  if (isAdmin === false) {
    return <div className="p-8 text-center">Acesso negado. Apenas administradores podem ver os logs.</div>;
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-black tracking-tighter facom-text-shimmer uppercase">Administração de E-mails</h1>
          <p className="text-muted-foreground text-sm">Fila de envio, logs e rate limit do Lovable Emails</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => { fetchLogs(); fetchQueue(); fetchStats(); }} disabled={loading} variant="outline" size="sm">
            <RefreshCw className={`w-4 h-4 mr-2 ${loading ? "animate-spin" : ""}`} />
            Atualizar Tudo
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        <Card className="glass-card border-primary/5">
          <CardHeader className="py-4">
            <CardTitle className="text-xs font-bold uppercase text-muted-foreground">Enviados Hoje</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-black text-primary">{stats.sentToday}</p>
          </CardContent>
        </Card>
        <Card className="glass-card border-primary/5">
          <CardHeader className="py-4">
            <CardTitle className="text-xs font-bold uppercase text-muted-foreground">Última Hora</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-black text-blue-500">{stats.sentLastHour} / 100</p>
          </CardContent>
        </Card>
        <Card className="glass-card border-primary/5">
          <CardHeader className="py-4">
            <CardTitle className="text-xs font-bold uppercase text-muted-foreground">Pendentes</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-black text-yellow-500">{stats.pending}</p>
          </CardContent>
        </Card>
        <Card className="glass-card border-primary/5">
          <CardHeader className="py-4">
            <CardTitle className="text-xs font-bold uppercase text-muted-foreground">Bloqueados Limite</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-black text-orange-500">{stats.rateLimited}</p>
          </CardContent>
        </Card>
        <Card className="glass-card border-primary/5">
          <CardHeader className="py-4">
            <CardTitle className="text-xs font-bold uppercase text-muted-foreground">Falhas</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-black text-destructive">{stats.failed}</p>
          </CardContent>
        </Card>
      </div>

      {stats.rateLimited > 0 && (
        <Alert variant="destructive" className="bg-red-500/10 border-none text-red-600">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle className="font-bold">Limite de envio atingido!</AlertTitle>
          <AlertDescription>
            {stats.rateLimited} e-mails estão aguardando na fila devido ao limite do Lovable Emails. Eles serão reenviados automaticamente.
          </AlertDescription>
        </Alert>
      )}

      {resendIssueLogs.length > 0 && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle className="font-bold">
            Resend requer atenção{resendIssueSummary?.hint ? `: ${resendIssueSummary.hint}` : ""}
          </AlertTitle>
          <AlertDescription className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
            <div className="flex flex-col gap-1 text-sm">
              <span>
                {resendIssueLogs.length} envio(s) com falha do Resend nas últimas 24h.
              </span>
              {resendIssueSummary && (resendIssueSummary.code || resendIssueSummary.name || resendIssueSummary.message) && (
                <span className="font-mono text-xs opacity-90">
                  Erro real: {resendIssueSummary.code ? `[${resendIssueSummary.code}] ` : ""}
                  {resendIssueSummary.name ? `${resendIssueSummary.name} — ` : ""}
                  {resendIssueSummary.message || "sem mensagem"}
                </span>
              )}
              <span className="text-xs opacity-80">
                Domínio configurado: <strong>resend.chamado.facom.com.br</strong> · FROM esperado: <strong>noreply@resend.chamado.facom.com.br</strong>
              </span>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setFilterStatus("failed");
                setFilterContext("all");
              }}
            >
              Ver detalhes
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full max-w-[400px] grid-cols-2 bg-muted/50">
          <TabsTrigger value="logs" className="font-bold">Logs de Envio</TabsTrigger>
          <TabsTrigger value="queue" className="font-bold">Fila de Reenvio</TabsTrigger>
        </TabsList>
        
        <TabsContent value="logs" className="mt-6">
          <Card className="glass-card border-primary/10">

        <CardHeader>
          <div className="flex flex-col md:flex-row md:flex-wrap gap-4">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar por destinatário..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && fetchLogs()}
                className="pl-10"
              />
            </div>
            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger className="w-[170px]">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os Status</SelectItem>
                <SelectItem value="sent">Enviados</SelectItem>
                <SelectItem value="queued">Na fila</SelectItem>
                <SelectItem value="failed">Falhas</SelectItem>
                <SelectItem value="dlq">DLQ (Erro Crítico)</SelectItem>
              </SelectContent>
            </Select>
            <Select value={filterTemplate} onValueChange={setFilterTemplate}>
              <SelectTrigger className="w-[200px]">
                <SelectValue placeholder="Tipo de e-mail" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os Tipos</SelectItem>
                {availableTemplates.map((t) => (
                  <SelectItem key={t} value={t}>{t}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={filterDomain} onValueChange={setFilterDomain}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Domínio" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os Domínios</SelectItem>
                {availableDomains.map((d) => (
                  <SelectItem key={d} value={d}>@{d}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={filterContext} onValueChange={setFilterContext}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Contexto" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os Contextos</SelectItem>
                {availableContexts.map((c) => (
                  <SelectItem key={c} value={c}>{c}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              placeholder="Idempotency Key..."
              value={filterIdempotency}
              onChange={(e) => setFilterIdempotency(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && fetchLogs()}
              className="w-[200px] font-mono text-xs"
            />
            <Select value={sortOrder} onValueChange={(v) => setSortOrder(v as any)}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Ordenar" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="recent">Mais recentes</SelectItem>
                <SelectItem value="az">Destinatário (A → Z)</SelectItem>
                <SelectItem value="za">Destinatário (Z → A)</SelectItem>
              </SelectContent>
            </Select>

          </div>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data/Hora</TableHead>
                  <TableHead>Destinatário</TableHead>
                  <TableHead>Assunto</TableHead>
                  <TableHead>Contexto</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Idempotency / ID</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-10">
                      <Loader2 className="h-10 w-10 animate-spin mx-auto text-primary" />
                      <p className="mt-2 text-muted-foreground">Carregando logs...</p>
                    </TableCell>
                  </TableRow>
                ) : logs.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-10">
                      <Mail className="h-10 w-10 mx-auto text-muted-foreground opacity-20" />
                      <p className="mt-2 text-muted-foreground">Nenhum log encontrado.</p>
                    </TableCell>
                  </TableRow>
                ) : (
                  logs.map((log) => {
                    const isFailed = ["failed", "dlq"].includes(log.status);
                    const idemKey = log?.metadata?.idempotency_key || log?.metadata?.payload?.idempotency_key;
                    return (
                    <TableRow key={log.id} className={isFailed ? "bg-destructive/5 hover:bg-destructive/10" : undefined}>

                      <TableCell className="text-[10px] whitespace-nowrap">
                        {format(new Date(log.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                      </TableCell>
                      <TableCell className="font-medium text-xs">
                        {log.recipient_email || log.email_to || <span className="text-muted-foreground italic">Destinatário não identificado</span>}
                      </TableCell>

                      <TableCell className="max-w-[150px] truncate text-xs" title={log.subject}>{log.subject || '(Sem assunto)'}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="capitalize text-[10px]">{log.context || log.template_name || "geral"}</Badge>
                        {log.provider === 'lovable_emails' && <Badge variant="secondary" className="text-[8px] ml-1">Lovable</Badge>}
                      </TableCell>
                      <TableCell>{getStatusBadge(log.status)}</TableCell>
                      <TableCell className="text-[10px] font-mono text-muted-foreground" title={idemKey || ''}>
                        {idemKey ? `${String(idemKey).substring(0, 14)}...` : (log.message_id ? `${log.message_id.substring(0, 8)}...` : '-')}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            onClick={() => {
                              setSelectedLog(log);
                              setIsDetailsOpen(true);
                            }}
                            title="Ver detalhes"
                            className="h-8 w-8 p-0"
                          >
                            <Eye className="h-3 w-3" />
                          </Button>

                          <Button 
                            variant="ghost" 
                            size="sm" 
                            onClick={() => handleResend(log)}
                            disabled={!(log.recipient_email || log.email_to)}
                            title={(log.recipient_email || log.email_to) ? "Reenviar e-mail" : "Este registro não possui e-mail de destinatário."}
                            className="h-8 w-8 p-0"
                          >
                            <Send className="h-3 w-3" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                    );
                  })
                )}

              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </TabsContent>

    <TabsContent value="queue" className="mt-6">
      <Card className="glass-card border-primary/10">
        <CardHeader>
          <CardTitle className="text-sm font-bold uppercase">Fila de Reenvio Automático</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Criado em</TableHead>
                  <TableHead>Destinatário</TableHead>
                  <TableHead>Assunto</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Tentativas</TableHead>
                  <TableHead>Próximo Reenvio</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {queue.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-10">
                      <Clock className="h-10 w-10 mx-auto text-muted-foreground opacity-20" />
                      <p className="mt-2 text-muted-foreground">Fila vazia no momento.</p>
                    </TableCell>
                  </TableRow>
                ) : (
                  queue.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="text-[10px]">
                        {format(new Date(item.created_at), "dd/MM HH:mm", { locale: ptBR })}
                      </TableCell>
                      <TableCell className="text-xs font-medium">{item.recipient_email}</TableCell>
                      <TableCell className="text-xs max-w-[150px] truncate">{item.subject}</TableCell>
                      <TableCell>{getStatusBadge(item.status)}</TableCell>
                      <TableCell className="text-center">{item.attempts} / {item.max_attempts}</TableCell>
                      <TableCell className="text-[10px]">
                        {item.next_retry_at ? format(new Date(item.next_retry_at), "dd/MM HH:mm", { locale: ptBR }) : '-'}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="sm" className="h-8 w-8 p-0" title={item.last_error}>
                          <AlertCircle className="h-3 w-3" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </TabsContent>
  </Tabs>

  <Dialog open={isDetailsOpen} onOpenChange={setIsDetailsOpen}>
    <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <Mail className="w-5 h-5 text-primary" />
          Detalhes do Log de E-mail
        </DialogTitle>
        <DialogDescription>
          Informações detalhadas sobre o envio da mensagem
        </DialogDescription>
      </DialogHeader>

      {selectedLog && (
        <ScrollArea className="flex-1 pr-4">
          <div className="space-y-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <p className="text-[10px] font-bold uppercase text-muted-foreground">ID do Log</p>
                <p className="text-xs font-mono bg-muted p-1 rounded select-all">{selectedLog.id}</p>
              </div>
              <div className="space-y-1">
                <p className="text-[10px] font-bold uppercase text-muted-foreground">Status</p>
                <div>{getStatusBadge(selectedLog.status)}</div>
              </div>
              <div className="space-y-1">
                <p className="text-[10px] font-bold uppercase text-muted-foreground">Data/Hora</p>
                <p className="text-xs">{format(new Date(selectedLog.created_at), "dd/MM/yyyy HH:mm:ss", { locale: ptBR })}</p>
              </div>
              <div className="space-y-1">
                <p className="text-[10px] font-bold uppercase text-muted-foreground">Destinatário</p>
                <p className="text-xs font-medium">{selectedLog.recipient_email || selectedLog.email_to || "N/A"}</p>
              </div>
              <div className="space-y-1">
                <p className="text-[10px] font-bold uppercase text-muted-foreground">Remetente (FROM)</p>
                <p className="text-xs font-medium">{selectedLog.from_email || "noreply@notify.chamado.facom.com.br"}</p>
              </div>
            </div>

            <div className="space-y-1">
              <p className="text-[10px] font-bold uppercase text-muted-foreground">Assunto</p>
              <p className="text-sm font-medium border-b pb-2">{selectedLog.subject || "(Sem assunto)"}</p>
            </div>

            {selectedLog.error_message && (
              <div className="space-y-1 p-3 bg-destructive/10 border border-destructive/20 rounded-md">
                <p className="text-[10px] font-bold uppercase text-destructive flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" /> Motivo da Falha
                </p>
                <p className="text-sm text-destructive font-medium">{selectedLog.error_message}</p>
              </div>
            )}

            <div className="space-y-1">
              <p className="text-[10px] font-bold uppercase text-muted-foreground flex items-center gap-1">
                <FileJson className="w-3 h-3" /> Metadados / Contexto
              </p>
              <pre className="text-[10px] bg-muted p-3 rounded-md overflow-x-auto max-h-40">
                {JSON.stringify({
                  context: selectedLog.context,
                  template: selectedLog.template_name,
                  provider: selectedLog.provider,
                  message_id: selectedLog.message_id,
                  idempotency_key: selectedLog?.metadata?.idempotency_key
                    || selectedLog?.metadata?.payload?.idempotency_key
                    || null,
                  unsubscribe_token_present: selectedLog?.metadata?.unsubscribe_token_present ?? null,
                  related_ticket_id: selectedLog.related_ticket_id,
                  related_user_id: selectedLog.related_user_id
                }, null, 2)}

              </pre>
            </div>
          </div>
        </ScrollArea>
      )}

      <DialogFooter className="flex-row justify-between sm:justify-between items-center border-t pt-4">
        <Button variant="outline" size="sm" onClick={() => setIsDetailsOpen(false)}>
          Fechar
        </Button>
        {selectedLog && (selectedLog.recipient_email || selectedLog.email_to) && (
          <Button size="sm" onClick={() => {
            handleResend(selectedLog);
            setIsDetailsOpen(false);
          }}>
            <Send className="w-4 h-4 mr-2" />
            Reenviar Agora
          </Button>
        )}
      </DialogFooter>
    </DialogContent>
  </Dialog>
</div>
);
}
