import { useState, useEffect, useCallback } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Loader2, RefreshCw, Shield, Bot, MessageSquare, User, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";

const PAGE_SIZE = 20;

export default function AILogsPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);

  const [filterQuery, setFilterQuery] = useState("");

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      let query = supabase
        .from("ai_chat_logs")
        .select(`
          *,
          user:profiles!ai_chat_logs_user_id_fkey(full_name, email)
        `, { count: "exact" })
        .order("created_at", { ascending: false });

      if (filterQuery.trim()) {
        query = query.or(`user_message.ilike.%${filterQuery.trim()}%,ai_response.ilike.%${filterQuery.trim()}%`);
      }

      const from = page * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;
      const { data, error, count } = await query.range(from, to);

      if (error) throw error;
      setLogs(data || []);
      setTotal(count || 0);
    } catch (e: any) {
      console.error(e);
      toast.error("Erro ao carregar logs de IA.");
    } finally {
      setLoading(false);
    }
  }, [page, filterQuery]);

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
          <h1 className="text-3xl font-black tracking-tighter facom-text-shimmer uppercase">Conversas de IA</h1>
          <p className="text-muted-foreground text-sm">Histórico completo de interações com o Assistente Virtual</p>
        </div>
        <Button onClick={fetchLogs} disabled={loading} variant="outline" size="sm">
          <RefreshCw className={`w-4 h-4 mr-2 ${loading ? "animate-spin" : ""}`} />
          Atualizar
        </Button>
      </div>

      <Card className="glass-card border-primary/10">
        <CardHeader>
          <div className="flex flex-col md:flex-row gap-4">
            <div className="flex-1 space-y-1">
              <Label className="text-xs font-bold uppercase tracking-widest opacity-70">Pesquisar nas conversas</Label>
              <div className="relative">
                <MessageSquare className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input 
                  value={filterQuery} 
                  onChange={(e) => setFilterQuery(e.target.value)} 
                  placeholder="Pesquisar por palavras-chave na mensagem ou resposta..." 
                  className="pl-10"
                />
              </div>
            </div>
            <div className="flex items-end gap-2">
              <Button onClick={handleApplyFilters}>Filtrar</Button>
              <Button variant="outline" onClick={() => { setFilterQuery(""); setPage(0); }}>Limpar</Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[150px]">Data/Hora</TableHead>
                  <TableHead className="w-[200px]">Usuário</TableHead>
                  <TableHead>Conversa</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={3} className="text-center py-10">
                    <Loader2 className="h-8 w-8 animate-spin mx-auto text-primary" />
                  </TableCell></TableRow>
                ) : logs.length === 0 ? (
                  <TableRow><TableCell colSpan={3} className="text-center py-10 text-muted-foreground">
                    Nenhuma conversa registrada.
                  </TableCell></TableRow>
                ) : (
                  logs.map((log) => (
                    <TableRow key={log.id} className="align-top">
                      <TableCell className="text-[11px] whitespace-nowrap pt-4">
                        {format(new Date(log.created_at), "dd/MM/yy HH:mm:ss", { locale: ptBR })}
                      </TableCell>
                      <TableCell className="pt-4">
                        <div className="flex items-center gap-2">
                          <User className="h-3 w-3 text-muted-foreground" />
                          <div className="flex flex-col">
                            <span className="text-xs font-bold truncate max-w-[150px]">{log.user?.full_name || "Anônimo"}</span>
                            <span className="text-[10px] text-muted-foreground truncate max-w-[150px]">{log.user?.email || "N/A"}</span>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="pt-4 pb-4">
                        <div className="space-y-3">
                          <div className="flex gap-2">
                            <Badge variant="outline" className="h-fit py-0 px-1 text-[9px] uppercase bg-primary/5">Usuário</Badge>
                            <p className="text-xs font-medium leading-relaxed">{log.user_message}</p>
                          </div>
                          <div className="flex gap-2">
                            <Badge variant="outline" className="h-fit py-0 px-1 text-[9px] uppercase bg-facom-orange/5 text-facom-orange border-facom-orange/20">Assistente</Badge>
                            <p className="text-xs text-muted-foreground leading-relaxed whitespace-pre-line italic">
                              {log.ai_response}
                            </p>
                          </div>
                          {log.metadata?.provider && (
                            <div className="flex justify-end">
                               <Badge variant="secondary" className="text-[8px] uppercase tracking-tighter opacity-50">
                                 Provider: {log.metadata.provider}
                               </Badge>
                            </div>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          <div className="flex items-center justify-between mt-4">
            <span className="text-xs text-muted-foreground">
              {total} conversa{total !== 1 ? "s" : ""} · Página {page + 1} de {totalPages}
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
