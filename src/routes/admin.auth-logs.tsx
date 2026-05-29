import { useState, useEffect, useCallback } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Loader2, RefreshCw, Shield, AlertCircle, CheckCircle2, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";

const PAGE_SIZE = 20;

export default function AuthLogsPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);

  const [filterProvider, setFilterProvider] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterEmail, setFilterEmail] = useState("");
  const [filterRedirect, setFilterRedirect] = useState("");

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      let query = supabase
        .from("auth_logs")
        .select("*", { count: "exact" })
        .order("created_at", { ascending: false });

      if (filterProvider !== "all") query = query.eq("provider", filterProvider);
      if (filterStatus !== "all") query = query.eq("status", filterStatus);
      if (filterEmail.trim()) query = query.ilike("email", `%${filterEmail.trim()}%`);
      if (filterRedirect.trim()) query = query.ilike("redirect_url", `%${filterRedirect.trim()}%`);

      const from = page * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;
      const { data, error, count } = await query.range(from, to);

      if (error) throw error;
      setLogs(data || []);
      setTotal(count || 0);
    } catch (e: any) {
      console.error(e);
      toast.error("Erro ao carregar logs de autenticação.");
    } finally {
      setLoading(false);
    }
  }, [page, filterProvider, filterStatus, filterEmail, filterRedirect]);

  useEffect(() => {
    const check = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return setIsAdmin(false);
      const { data: profile } = await supabase
        .from("profiles").select("role, email").eq("id", user.id).single();
      const ok = profile?.email === "cpd@facom.com.br"
        || ["admin", "administrador", "administrator", "coordenador"].includes(profile?.role || "");
      setIsAdmin(ok);
    };
    check();
  }, []);

  useEffect(() => { if (isAdmin) fetchLogs(); }, [isAdmin, fetchLogs]);

  const handleApplyFilters = () => { setPage(0); fetchLogs(); };
  const handleClear = () => {
    setFilterProvider("all"); setFilterStatus("all");
    setFilterEmail(""); setFilterRedirect(""); setPage(0);
  };

  const statusBadge = (status: string) => {
    const s = (status || "").toLowerCase();
    if (s.includes("success") || s === "200" || s === "ok")
      return <Badge className="bg-green-500/90 hover:bg-green-600 text-white"><CheckCircle2 className="w-3 h-3 mr-1" />{status}</Badge>;
    if (s.includes("fail") || s.includes("error") || s.includes("denied") || s === "401" || s === "403")
      return <Badge variant="destructive"><AlertCircle className="w-3 h-3 mr-1" />{status}</Badge>;
    return <Badge variant="secondary">{status}</Badge>;
  };

  if (isAdmin === null) {
    return <div className="p-8 flex justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  }
  if (isAdmin === false) {
    return (
      <div className="p-8 text-center space-y-2">
        <Shield className="h-12 w-12 mx-auto text-muted-foreground" />
        <p className="font-semibold">Acesso restrito a administradores.</p>
      </div>
    );
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6 max-w-7xl mx-auto p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-black tracking-tighter facom-text-shimmer uppercase">Logs de Autenticação</h1>
          <p className="text-muted-foreground text-sm">Eventos de login, SSO e tentativas de acesso</p>
        </div>
        <Button onClick={fetchLogs} disabled={loading} variant="outline" size="sm">
          <RefreshCw className={`w-4 h-4 mr-2 ${loading ? "animate-spin" : ""}`} />
          Atualizar
        </Button>
      </div>

      <Card className="glass-card border-primary/10">
        <CardHeader>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="space-y-1">
              <Label className="text-xs">Provider</Label>
              <Select value={filterProvider} onValueChange={setFilterProvider}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  <SelectItem value="email">Email/Senha</SelectItem>
                  <SelectItem value="sso">SSO</SelectItem>
                  <SelectItem value="sso_facom">SSO FACOM</SelectItem>
                  <SelectItem value="google">Google</SelectItem>
                  <SelectItem value="microsoft">Microsoft</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Status</Label>
              <Select value={filterStatus} onValueChange={setFilterStatus}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  <SelectItem value="success">Sucesso</SelectItem>
                  <SelectItem value="failed">Falha</SelectItem>
                  <SelectItem value="sso_callback_failed">SSO Callback Falhou</SelectItem>
                  <SelectItem value="domain_not_allowed">Domínio Não Permitido</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">E-mail</Label>
              <Input value={filterEmail} onChange={(e) => setFilterEmail(e.target.value)} placeholder="usuario@facom..." />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Redirect URL</Label>
              <Input value={filterRedirect} onChange={(e) => setFilterRedirect(e.target.value)} placeholder="/auth/callback" />
            </div>
          </div>
          <div className="flex gap-2 mt-4">
            <Button onClick={handleApplyFilters} size="sm">Aplicar Filtros</Button>
            <Button onClick={handleClear} variant="outline" size="sm">Limpar</Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data/Hora</TableHead>
                  <TableHead>Provider</TableHead>
                  <TableHead>E-mail</TableHead>
                  <TableHead>Evento</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Redirect</TableHead>
                  <TableHead>Erro</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={7} className="text-center py-10">
                    <Loader2 className="h-8 w-8 animate-spin mx-auto text-primary" />
                  </TableCell></TableRow>
                ) : logs.length === 0 ? (
                  <TableRow><TableCell colSpan={7} className="text-center py-10 text-muted-foreground">
                    Nenhum log encontrado.
                  </TableCell></TableRow>
                ) : (
                  logs.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell className="text-[11px] whitespace-nowrap">
                        {format(new Date(log.created_at), "dd/MM/yy HH:mm:ss", { locale: ptBR })}
                      </TableCell>
                      <TableCell><Badge variant="outline" className="text-[10px]">{log.provider}</Badge></TableCell>
                      <TableCell className="text-xs font-medium">{log.email || "-"}</TableCell>
                      <TableCell className="text-xs">{log.event || "-"}</TableCell>
                      <TableCell>{statusBadge(log.status)}</TableCell>
                      <TableCell className="text-[10px] max-w-[200px] truncate" title={log.redirect_url}>
                        {log.redirect_url || "-"}
                      </TableCell>
                      <TableCell className="text-[10px] text-destructive max-w-[200px] truncate" title={log.error_message}>
                        {log.error_message || "-"}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          <div className="flex items-center justify-between mt-4">
            <span className="text-xs text-muted-foreground">
              {total} registro{total !== 1 ? "s" : ""} · Página {page + 1} de {totalPages}
            </span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={page === 0 || loading} onClick={() => setPage((p) => Math.max(0, p - 1))}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button variant="outline" size="sm" disabled={page + 1 >= totalPages || loading} onClick={() => setPage((p) => p + 1)}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
