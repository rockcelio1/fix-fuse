import { useState, useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Star } from "lucide-react";

export const Route = createFileRoute("/admin/evaluations" as any)({
  component: EvaluationsDashboard,
});

function EvaluationsDashboard() {
  const [evaluations, setEvaluations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchData() {
      setLoading(true);
      try {
        const { data, error } = await supabase
          .from("ticket_evaluations")
          .select(`*, tickets(title, ticket_number), profiles:user_id(full_name)`)
          .order("created_at", { ascending: false });
        
        if (error) throw error;
        setEvaluations(data || []);
      } catch (err) {
        console.error("Error fetching evaluations:", err);
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, []);

  const avgRating = evaluations.length > 0 
    ? (evaluations.reduce((acc, curr) => acc + curr.rating, 0) / evaluations.length).toFixed(1)
    : 0;

  if (loading) return <div className="p-8">Carregando avaliações...</div>;

  return (
    <div className="space-y-8 p-6">
      <h1 className="text-3xl font-bold tracking-tight facom-text-shimmer">Dashboard de Avaliações</h1>
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Média de Satisfação</CardTitle>
            <CardDescription>Média geral de 1 a 5 estrelas</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="text-4xl font-black flex items-center gap-2">
              {avgRating} <Star className="h-8 w-8 text-yellow-400 fill-yellow-400" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Total de Avaliações</CardTitle>
            <CardDescription>Volume total recebido</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="text-4xl font-black">{evaluations.length}</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Feedbacks Recentes</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {evaluations.length === 0 ? (
              <p className="text-muted-foreground italic">Nenhuma avaliação registrada ainda.</p>
            ) : (
              evaluations.map((ev) => (
                <div key={ev.id} className="p-4 bg-muted/50 rounded-xl border border-border/50">
                   <div className="flex justify-between items-start">
                     <span className="font-bold">{ev.profiles?.full_name || "Usuário"}</span>
                     <div className="flex gap-0.5">
                       {[1,2,3,4,5].map(i => (
                         <Star key={i} className={`h-3 w-3 ${ev.rating >= i ? "fill-yellow-400 text-yellow-400" : "text-muted-foreground"}`} />
                       ))}
                     </div>
                   </div>
                   <p className="text-sm mt-2">"{ev.feedback_text}"</p>
                   <p className="text-[10px] mt-2 font-bold uppercase text-primary">
                     {ev.tickets?.ticket_number} - {ev.tickets?.title}
                   </p>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
