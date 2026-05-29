import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Loader2, Search, RefreshCw, Mail, AlertCircle, CheckCircle2, Clock, Send } from "lucide-react";
import { toast } from "sonner";

export default function EmailLogsPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      let query = supabase
        .from("email_send_logs")
        .select("*")
        .order("created_at", { ascending: false });

      if (filterStatus !== "all") {
        query = query.eq("status", filterStatus);
      }

      if (searchTerm) {
        query = query.ilike("email_to", `%${searchTerm}%`);
      }

      const { data, error } = await query.limit(100);

      if (error) throw error;
      setLogs(data || []);
    } catch (error: any) {
      console.error("Erro ao buscar logs:", error);
      toast.error("Erro ao carregar os logs de e-mail.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const checkAdmin = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setIsAdmin(false);
        return;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("role, email")
        .eq("id", user.id)
        .single();
      
      const isSystemAdmin = profile?.email === "cpd@facom.com.br";
      const hasAdminRole = profile?.role === "admin" || profile?.role === "administrador" || profile?.role === "administrator";
      
      setIsAdmin(isSystemAdmin || hasAdminRole);
      if (isSystemAdmin || hasAdminRole) {
        fetchLogs();
      }
    };

    checkAdmin();
  }, [filterStatus]);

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
          <h1 className="text-3xl font-black tracking-tighter facom-text-shimmer uppercase">Logs de E-mail</h1>
          <p className="text-muted-foreground text-sm">Histórico de mensagens enviadas pelo sistema</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={fetchLogs} disabled={loading} variant="outline" size="sm">
            <RefreshCw className={`w-4 h-4 mr-2 ${loading ? "animate-spin" : ""}`} />
            Atualizar
          </Button>
        </div>
      </div>

      <Card className="glass-card border-primary/10">
        <CardHeader>
          <div className="flex flex-col md:flex-row gap-4">
            <div className="relative flex-1">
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
              <SelectTrigger className="w-[180px]">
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
                  <TableHead>ID Mensagem</TableHead>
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
                  logs.map((log) => (
                    <TableRow key={log.id}>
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
                      <TableCell className="text-[10px] font-mono text-muted-foreground">
                        {log.message_id ? `${log.message_id.substring(0, 8)}...` : '-'}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">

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
                          {log.error_message && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 w-8 p-0 text-destructive"
                              onClick={() => toast.error(`Erro: ${log.error_message}`, { duration: 5000 })}
                              title="Ver erro"
                            >
                              <AlertCircle className="h-3 w-3" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}