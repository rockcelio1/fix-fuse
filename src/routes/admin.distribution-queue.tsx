import { useEffect, useMemo, useState, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Loader2, RefreshCw, UserPlus, AlertTriangle, Inbox } from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { formatTicketNumber } from "@/lib/utils";


type Ticket = {
  id: string;
  ticket_number: string;
  title: string;
  status: string;
  priority: string;
  urgency: string;
  created_at: string;
  requester_full_name: string | null;
  assigned_to: string | null;
};

type Tech = { id: string; full_name: string | null; email: string | null };

const PRIORITY_COLOR: Record<string, string> = {
  baixa: "bg-muted text-foreground",
  normal: "bg-blue-500/10 text-blue-600",
  media: "bg-blue-500/10 text-blue-600",
  alta: "bg-orange-500/10 text-orange-600",
  critica: "bg-destructive/10 text-destructive",
  urgente: "bg-destructive/10 text-destructive",
};

export default function DistributionQueuePage() {
  const navigate = useNavigate();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [techs, setTechs] = useState<Tech[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [assigning, setAssigning] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [tk, tc] = await Promise.all([
        supabase
          .from("tickets")
          .select("id,ticket_number,title,status,priority,urgency,created_at,requester_full_name,assigned_to")
          .is("assigned_to", null)
          .neq("status", "fechado")
          .neq("status", "cancelado")
          .order("created_at", { ascending: false })
          .limit(500),
        supabase
          .from("user_roles")
          .select("user_id, profiles:profiles!inner(id,full_name,email)")
          .in("role", ["tecnico", "coordenador", "administrador"]),
      ]);
      if (tk.error) throw tk.error;
      setTickets((tk.data || []) as Ticket[]);
      const list: Tech[] = [];
      const seen = new Set<string>();
      (tc.data || []).forEach((r: any) => {
        const p = r.profiles;
        if (p && !seen.has(p.id)) {
          seen.add(p.id);
          list.push({ id: p.id, full_name: p.full_name, email: p.email });
        }
      });
      list.sort((a, b) => (a.full_name || a.email || "").localeCompare(b.full_name || b.email || ""));
      setTechs(list);
    } catch (e: any) {
      toast.error("Erro ao carregar fila", { description: e.message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const ch = supabase
      .channel("distribution-queue")
      .on("postgres_changes", { event: "*", schema: "public", table: "tickets" }, () => load())
      .subscribe();
    const i = setInterval(load, 30000);
    return () => {
      supabase.removeChannel(ch);
      clearInterval(i);
    };
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return tickets;
    return tickets.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.ticket_number.toLowerCase().includes(q) ||
        (t.requester_full_name || "").toLowerCase().includes(q),
    );
  }, [tickets, search]);

  const assign = async (ticket: Ticket) => {
    const techId = assigning[ticket.id];
    if (!techId) {
      toast.warning("Selecione um técnico");
      return;
    }
    setBusyId(ticket.id);
    try {
      const { error } = await supabase
        .from("tickets")
        .update({ assigned_to: techId, status: "em_atendimento" })
        .eq("id", ticket.id);
      if (error) throw error;
      toast.success(`Chamado ${formatTicketNumber(ticket.ticket_number)} atribuído`);
      setTickets((prev) => prev.filter((t) => t.id !== ticket.id));
    } catch (e: any) {
      toast.error("Falha ao atribuir", { description: e.message });
    } finally {
      setBusyId(null);
    }
  };

  const assignToMe = async (ticket: Ticket) => {
    setBusyId(ticket.id);
    try {
      const { data: u } = await supabase.auth.getUser();
      if (!u?.user?.id) throw new Error("Sessão inválida");
      const { error } = await supabase
        .from("tickets")
        .update({ assigned_to: u.user.id, status: "em_atendimento" })
        .eq("id", ticket.id);
      if (error) throw error;
      toast.success(`Você assumiu ${formatTicketNumber(ticket.ticket_number)}`);
      setTickets((prev) => prev.filter((t) => t.id !== ticket.id));
    } catch (e: any) {
      toast.error("Falha ao assumir", { description: e.message });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-black tracking-tight flex items-center gap-3">
            <AlertTriangle className="h-7 w-7 text-orange-500" />
            Fila de Distribuição
          </h1>
          <p className="text-muted-foreground mt-1">
            Chamados abertos sem técnico atribuído. Atualização em tempo real.
          </p>
        </div>
        <Button variant="outline" onClick={load} disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <RefreshCw className="h-4 w-4 mr-2" />}
          Recarregar
        </Button>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <CardTitle className="flex items-center gap-2">
            <Inbox className="h-5 w-5" />
            Sem técnico: <Badge variant="secondary">{filtered.length}</Badge>
          </CardTitle>
          <Input
            placeholder="Buscar por nº, título ou solicitante..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="max-w-sm"
          />
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              Nenhum chamado pendente de distribuição. 🎉
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nº</TableHead>
                    <TableHead>Título</TableHead>
                    <TableHead>Solicitante</TableHead>
                    <TableHead>Prioridade</TableHead>
                    <TableHead>Aberto há</TableHead>
                    <TableHead className="w-[360px]">Atribuir</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((t) => (
                    <TableRow key={t.id}>
                      <TableCell>
                        <Button variant="link" className="p-0 h-auto" onClick={() => navigate(`/chamados/${t.id}`)}>
                          {formatTicketNumber(t.ticket_number)}
                        </Button>
                      </TableCell>
                      <TableCell className="max-w-[300px] truncate">{t.title}</TableCell>
                      <TableCell>{t.requester_full_name || "—"}</TableCell>
                      <TableCell>
                        <Badge className={PRIORITY_COLOR[t.priority] || "bg-muted"}>{t.priority}</Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {format(new Date(t.created_at), "dd/MM HH:mm", { locale: ptBR })}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Select
                            value={assigning[t.id] || ""}
                            onValueChange={(v) => setAssigning((p) => ({ ...p, [t.id]: v }))}
                          >
                            <SelectTrigger className="w-[200px]">
                              <SelectValue placeholder="Selecionar técnico" />
                            </SelectTrigger>
                            <SelectContent>
                              {techs.map((tc) => (
                                <SelectItem key={tc.id} value={tc.id}>
                                  {tc.full_name || tc.email}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <Button
                            size="sm"
                            onClick={() => assign(t)}
                            disabled={busyId === t.id || !assigning[t.id]}
                          >
                            {busyId === t.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <UserPlus className="h-4 w-4" />
                            )}
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => assignToMe(t)} disabled={busyId === t.id}>
                            Assumir
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
