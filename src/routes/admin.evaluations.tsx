import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/use-current-user";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Star, AlertCircle, RefreshCw } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from "recharts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { formatTicketNumber } from "@/lib/utils";


const starLevels = [
  { rating: 1, label: "Péssimo", color: "#ef4444" },
  { rating: 2, label: "Ruim", color: "#f97316" },
  { rating: 3, label: "Regular", color: "#eab308" },
  { rating: 4, label: "Bom", color: "#84cc16" },
  { rating: 5, label: "Ótimo", color: "#22c55e" },
];

type StatusFilter = "all" | "pending" | "completed";

export default function EvaluationsDashboard() {
  const [pendingEvaluations, setPendingEvaluations] = useState<any[]>([]);
  const [completedEvaluations, setCompletedEvaluations] = useState<any[]>([]);
  const [failures, setFailures] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [recomputing, setRecomputing] = useState(false);
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const navigate = useNavigate();
  const { user, role } = useCurrentUser();


  // Admin/coordenador/técnico veem todas as avaliações. Demais usuários só veem as próprias.
  const canSeeAll = role === "administrador" || role === "coordenador" || role === "tecnico";

  const isAdmin = role === "administrador";

  const fetchData = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    try {
      // Avaliações realizadas: todos os chamados com nota (independente de status)
      let completedQ = supabase
        .from("tickets")
        .select(`
          id, ticket_number, title, status, resolved_at, closed_at, updated_at, rating, rating_comment,
          requester:profiles!tickets_user_id_fkey(full_name)
        `)
        .not("rating", "is", null)
        .order("updated_at", { ascending: false })
        .limit(1000);

      // Pendências: chamados resolvidos/fechados sem nota
      let pendingQ = supabase
        .from("tickets")
        .select(`
          id, ticket_number, title, status, resolved_at, updated_at,
          requester:profiles!tickets_user_id_fkey(full_name)
        `)
        .is("rating", null)
        .in("status", ["resolvido", "fechado"])
        .order("resolved_at", { ascending: false, nullsFirst: false })
        .limit(500);

      if (!canSeeAll) {
        completedQ = completedQ.eq("user_id", user.id);
        pendingQ = pendingQ.eq("user_id", user.id);
      }
      const dateCol = "updated_at";
      if (startDate) {
        completedQ = completedQ.gte(dateCol, `${startDate}T00:00:00`);
        pendingQ = pendingQ.gte("resolved_at", `${startDate}T00:00:00`);
      }
      if (endDate) {
        completedQ = completedQ.lte(dateCol, `${endDate}T23:59:59`);
        pendingQ = pendingQ.lte("resolved_at", `${endDate}T23:59:59`);
      }

      const [{ data: completedData, error: cErr }, { data: pendingData, error: pErr }] = await Promise.all([
        completedQ,
        pendingQ,
      ]);
      if (cErr) throw cErr;
      if (pErr) throw pErr;

      const mapRow = (t: any) => ({
        id: t.id,
        rating: t.rating,
        feedback_text: t.rating_comment,
        created_at: t.resolved_at || t.updated_at,
        tickets: { title: t.title, ticket_number: t.ticket_number, status: t.status },
        profiles: t.requester,
      });

      setCompletedEvaluations((completedData || []).map(mapRow));
      setPendingEvaluations((pendingData || []).map(mapRow));
    } catch (err: any) {
      console.error("Error fetching evaluations:", err);
      toast.error("Erro ao carregar avaliações: " + (err?.message || "falha"));
    } finally {
      setLoading(false);
    }
  }, [user?.id, canSeeAll, startDate, endDate]);

  const fetchFailures = useCallback(async () => {
    if (!canSeeAll) return;
    const { data } = await supabase.rpc("get_evaluation_sync_failures", { _limit: 10 });
    setFailures(data || []);
  }, [canSeeAll]);

  useEffect(() => {
    fetchData();
    fetchFailures();
    const channel = supabase
      .channel("evaluations-dashboard")
      .on("postgres_changes", { event: "*", schema: "public", table: "ticket_evaluations" }, () => {
        fetchData();
        fetchFailures();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "tickets" }, fetchData)
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchData, fetchFailures]);

  const handleRecompute = async () => {
    setRecomputing(true);
    try {
      const { data, error } = await supabase.rpc("recompute_ticket_evaluations");
      if (error) throw error;
      toast.success(`Avaliações recomputadas: ${(data as any)?.updated ?? 0} chamados atualizados.`);
      await Promise.all([fetchData(), fetchFailures()]);
    } catch (err: any) {
      toast.error("Falha ao recomputar: " + (err?.message || "erro desconhecido"));
    } finally {
      setRecomputing(false);
    }
  };

  const visiblePending = statusFilter === "completed" ? [] : pendingEvaluations;
  const visibleCompleted = statusFilter === "pending" ? [] : completedEvaluations;


  const chartData = starLevels.map(level => ({
    name: level.label,
    count: completedEvaluations.filter(e => e.rating === level.rating).length,
    color: level.color
  }));

  const avgRating = completedEvaluations.length > 0 
    ? (completedEvaluations.reduce((acc, curr) => acc + curr.rating, 0) / completedEvaluations.length).toFixed(1)
    : 0;

  if (loading) return <div className="p-8 text-center animate-pulse">Carregando avaliações...</div>;

  return (
    <div className="space-y-8 p-6">
      <div className="flex flex-wrap justify-between items-end gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight facom-text-shimmer">
            {canSeeAll ? "Dashboard de Avaliações" : "Minhas Avaliações"}
          </h1>
          <p className="text-muted-foreground italic">
            {canSeeAll
              ? "Acompanhe o nível de satisfação dos usuários"
              : "Acompanhe as avaliações que você registrou nos seus chamados"}
          </p>
        </div>
        {isAdmin && (
          <Button onClick={handleRecompute} disabled={recomputing} variant="outline" size="sm">
            <RefreshCw className={`h-4 w-4 mr-2 ${recomputing ? "animate-spin" : ""}`} />
            Recomputar avaliações
          </Button>
        )}
      </div>

      {/* Filtros */}
      <Card className="glass-card">
        <CardContent className="flex flex-wrap items-end gap-4 pt-6">
          <div className="space-y-1">
            <Label className="text-xs">De</Label>
            <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-40" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Até</Label>
            <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-40" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Status</Label>
            <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as StatusFilter)}>
              <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                <SelectItem value="pending">Pendentes</SelectItem>
                <SelectItem value="completed">Realizadas</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {(startDate || endDate || statusFilter !== "all") && (
            <Button variant="ghost" size="sm" onClick={() => { setStartDate(""); setEndDate(""); setStatusFilter("all"); }}>
              Limpar filtros
            </Button>
          )}
        </CardContent>
      </Card>

      {canSeeAll && failures.length > 0 && (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-destructive text-sm">
              <AlertCircle className="h-4 w-4" /> Falhas de sincronização ({failures.length})
            </CardTitle>
            <CardDescription>Avaliações que não atualizaram o dashboard automaticamente.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-1 text-xs">
            {failures.map((f) => (
              <div key={f.id} className="flex justify-between border-b border-destructive/10 py-1">
                <span className="font-mono truncate">{f.ticket_id}</span>
                <span className="text-destructive/80 truncate ml-2">{f.error}</span>
                <span className="text-muted-foreground ml-2">{new Date(f.created_at).toLocaleString()}</span>
              </div>
            ))}
            {isAdmin && (
              <p className="text-muted-foreground italic pt-2">Use "Recomputar avaliações" para repropagar os dados.</p>
            )}
          </CardContent>
        </Card>
      )}


      <div className="grid gap-6 md:grid-cols-3">
        <Card className="glass-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold uppercase tracking-widest text-muted-foreground">Média Geral</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-4xl font-black flex items-center gap-2">
              {avgRating} <Star className="h-8 w-8 text-yellow-400 fill-yellow-400" />
            </div>
            <p className="text-xs text-muted-foreground mt-2">Baseado em {completedEvaluations.length} avaliações</p>
          </CardContent>
        </Card>

        <Card className="md:col-span-2 glass-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold uppercase tracking-widest text-muted-foreground">Distribuição de Satisfação</CardTitle>
          </CardHeader>
          <CardContent className="h-[200px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#88888822" />
                <XAxis 
                  dataKey="name" 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fontSize: 10, fontWeight: 'bold' }}
                />
                <YAxis hide />
                <Tooltip 
                  cursor={{ fill: 'transparent' }}
                  contentStyle={{ backgroundColor: '#1a1a1a', border: 'none', borderRadius: '8px', fontSize: '12px' }}
                />
                <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                  {chartData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-8">
        {/* Lista de Avaliações Pendentes */}
        <Card className="glass-card">
          <CardHeader>
            <CardTitle className="flex justify-between items-center text-primary">
              <span>Pendências de Avaliação</span>
              <span className="text-xs bg-primary/10 px-2 py-1 rounded-full">{visiblePending.length} chamados</span>
            </CardTitle>
            <CardDescription>
              Chamados resolvidos que aguardam seu feedback.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {visiblePending.length === 0 ? (
                <p className="text-muted-foreground italic col-span-full text-center py-8">Nenhuma avaliação pendente.</p>
              ) : (
                visiblePending.map((ev) => (
                  <div 
                    key={ev.id} 
                    onClick={() => navigate(`/chamados/${ev.id}/avaliar`)}
                    className="p-4 rounded-xl border border-primary/20 bg-primary/5 hover:bg-primary/10 transition-all group relative cursor-pointer shadow-[0_0_20px_rgba(var(--primary),0.05)]"
                  >
                    <div className="absolute -top-2 -right-2 bg-primary text-primary-foreground text-[10px] font-black px-2 py-0.5 rounded-full animate-bounce shadow-lg uppercase">
                      Pendente
                    </div>
                    <div>
                      <div className="flex justify-between items-start mb-2">
                        <span className="font-bold text-sm truncate max-w-[120px]">{ev.profiles?.full_name || "Usuário"}</span>
                        <span className="text-[10px] font-bold text-primary/60 uppercase tracking-tighter">Aguardando</span>
                      </div>
                      <p className="text-sm italic text-muted-foreground/60 line-clamp-3">
                        "O chamado foi resolvido? Clique para avaliar e encerrar."
                      </p>
                    </div>
                    <div className="mt-4 pt-4 border-t border-border/30">
                      <p className="text-[10px] font-bold uppercase text-primary flex justify-between">
                        <span>{formatTicketNumber(ev.tickets?.ticket_number)}</span>
                        <span className="text-muted-foreground lowercase truncate ml-2">{ev.tickets?.title}</span>
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>

        {/* Lista de Avaliações Realizadas */}
        <Card className="glass-card">
          <CardHeader>
            <CardTitle className="flex justify-between items-center">
              <span>Avaliações Realizadas</span>
              <span className="text-xs bg-muted text-muted-foreground px-2 py-1 rounded-full">{visibleCompleted.length} chamados</span>
            </CardTitle>
            <CardDescription>
              Histórico de feedbacks registrados no sistema.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {visibleCompleted.length === 0 ? (
                <p className="text-muted-foreground italic col-span-full text-center py-8">Nenhuma avaliação realizada ainda.</p>
              ) : (
                visibleCompleted.map((ev) => {
                  const level = starLevels.find(l => l.rating === ev.rating);
                  return (
                    <div 
                      key={ev.id} 
                      className="p-4 rounded-xl border border-border/50 bg-muted/30 hover:bg-muted/50 transition-all group relative"
                    >
                      <div>
                        <div className="flex justify-between items-start mb-2">
                          <span className="font-bold text-sm truncate max-w-[120px]">{ev.profiles?.full_name || "Usuário"}</span>
                          <div className="flex gap-0.5">
                            {[1,2,3,4,5].map(i => (
                              <Star 
                                key={i} 
                                className={`h-3 w-3 ${ev.rating >= i ? "" : "text-muted-foreground/30"}`} 
                                style={{ 
                                  fill: ev.rating >= i ? level?.color : 'none',
                                  color: ev.rating >= i ? level?.color : undefined
                                }}
                              />
                            ))}
                          </div>
                        </div>
                        <p className="text-sm italic text-foreground/80 line-clamp-3">
                          {ev.feedback_text ? `"${ev.feedback_text}"` : "Sem comentário registrado."}
                        </p>
                      </div>
                      <div className="mt-4 pt-4 border-t border-border/30">
                        <p className="text-[10px] font-bold uppercase text-muted-foreground flex justify-between">
                          <span>{formatTicketNumber(ev.tickets?.ticket_number)}</span>
                          <span className="text-muted-foreground/60 lowercase truncate ml-2">{ev.tickets?.title}</span>
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}