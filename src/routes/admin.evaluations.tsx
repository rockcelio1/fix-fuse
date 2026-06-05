import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/use-current-user";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Star, AlertCircle } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from "recharts";
import { cn } from "@/lib/utils";

const starLevels = [
  { rating: 1, label: "Péssimo", color: "#ef4444" },
  { rating: 2, label: "Ruim", color: "#f97316" },
  { rating: 3, label: "Regular", color: "#eab308" },
  { rating: 4, label: "Bom", color: "#84cc16" },
  { rating: 5, label: "Ótimo", color: "#22c55e" },
];

export default function EvaluationsDashboard() {
  const [evaluations, setEvaluations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  const { user, role } = useCurrentUser();

  // Admin/coordenador/técnico veem todas as avaliações. Demais usuários só veem as próprias.
  const canSeeAll = role === "administrador" || role === "coordenador" || role === "tecnico";

  useEffect(() => {
    async function fetchData() {
      if (!user?.id) return;
      setLoading(true);
      try {
        let query = supabase
          .from("tickets")
          .select(`
            id, 
            ticket_number, 
            title, 
            status, 
            resolved_at,
            rating,
            rating_comment,
            requester:profiles!tickets_user_id_fkey(full_name)
          `)
          .eq("status", "resolvido")
          .is("rating", null)
          .order("resolved_at", { ascending: false });

        if (!canSeeAll) {
          query = query.eq("user_id", user.id);
        }

        const { data, error } = await query;
        if (error) throw error;
        
        const formatted = (data || []).map((t: any) => ({
          id: t.id,
          rating: t.rating,
          feedback_text: t.rating_comment,
          created_at: t.resolved_at,
          tickets: { title: t.title, ticket_number: t.ticket_number },
          profiles: t.requester
        }));
        
        setEvaluations(formatted);
      } catch (err) {
        console.error("Error fetching evaluations:", err);
      } finally {
        setLoading(false);
      }
    }
    fetchData();

    // Realtime: atualiza imediatamente quando uma avaliação é criada/alterada
    const channel = supabase
      .channel("evaluations-dashboard")
      .on("postgres_changes", { event: "*", schema: "public", table: "ticket_evaluations" }, fetchData)
      .on("postgres_changes", { event: "*", schema: "public", table: "tickets" }, fetchData)
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id, canSeeAll]);

  const chartData = starLevels.map(level => ({
    name: level.label,
    count: evaluations.filter(e => e.rating === level.rating).length,
    color: level.color
  }));

  const evaluatedOnes = evaluations.filter(e => e.rating);
  const avgRating = evaluatedOnes.length > 0 
    ? (evaluatedOnes.reduce((acc, curr) => acc + curr.rating, 0) / evaluatedOnes.length).toFixed(1)
    : 0;

  if (loading) return <div className="p-8 text-center animate-pulse">Carregando avaliações...</div>;

  return (
    <div className="space-y-8 p-6">
      <div className="flex justify-between items-center">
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
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <Card className="glass-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold uppercase tracking-widest text-muted-foreground">Média Geral</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-4xl font-black flex items-center gap-2">
              {avgRating} <Star className="h-8 w-8 text-yellow-400 fill-yellow-400" />
            </div>
            <p className="text-xs text-muted-foreground mt-2">Baseado em {evaluations.length} avaliações</p>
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

      <Card className="glass-card">
        <CardHeader>
          <CardTitle className="flex justify-between items-center">
            <span>Lista de Avaliações & Pendências</span>
            <span className="text-xs bg-primary/10 text-primary px-2 py-1 rounded-full">{evaluations.length} chamados</span>
          </CardTitle>
          <CardDescription>
            Chamados resolvidos que aguardam ou já possuem feedback.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {evaluations.length === 0 ? (
              <p className="text-muted-foreground italic col-span-full text-center py-8">Nenhum chamado resolvido para avaliação.</p>
            ) : (
              evaluations.map((ev) => {
                const isPending = !ev.rating;
                const level = starLevels.find(l => l.rating === ev.rating);
                return (
                  <div 
                    key={ev.id} 
                    onClick={() => isPending && navigate(`/chamados/${ev.id}`)}
                    className={cn(
                      "p-4 rounded-xl border border-border/50 flex flex-col justify-between transition-all group relative cursor-pointer",
                      isPending 
                        ? "bg-primary/5 border-primary/20 hover:bg-primary/10 shadow-[0_0_20px_rgba(var(--primary),0.05)]" 
                        : "bg-muted/30 hover:bg-muted/50"
                    )}
                  >
                    {isPending && (
                      <div className="absolute -top-2 -right-2 bg-primary text-primary-foreground text-[10px] font-black px-2 py-0.5 rounded-full animate-bounce shadow-lg uppercase">
                        Pendente
                      </div>
                    )}
                    <div>
                      <div className="flex justify-between items-start mb-2">
                        <span className="font-bold text-sm truncate max-w-[120px]">{ev.profiles?.full_name || "Usuário"}</span>
                        <div className="flex gap-0.5">
                          {isPending ? (
                            <span className="text-[10px] font-bold text-primary/60 uppercase tracking-tighter">Aguardando Avaliação</span>
                          ) : (
                            [1,2,3,4,5].map(i => (
                              <Star 
                                key={i} 
                                className={`h-3 w-3 ${ev.rating >= i ? "" : "text-muted-foreground/30"}`} 
                                style={{ 
                                  fill: ev.rating >= i ? level?.color : 'none',
                                  color: ev.rating >= i ? level?.color : undefined
                                }}
                              />
                            ))
                          )}
                        </div>
                      </div>
                      <p className={cn(
                        "text-sm italic line-clamp-3",
                        isPending ? "text-muted-foreground/60" : "text-foreground/80"
                      )}>
                        {ev.feedback_text ? `"${ev.feedback_text}"` : "Sem comentário registrado."}
                      </p>
                    </div>
                    <div className="mt-4 pt-4 border-t border-border/30">
                      <p className="text-[10px] font-bold uppercase text-primary flex justify-between">
                        <span>{ev.tickets?.ticket_number}</span>
                        <span className="text-muted-foreground lowercase truncate ml-2">{ev.tickets?.title}</span>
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
  );
}