import { useState, useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { 
  Star, 
  TrendingUp, 
  MessageSquare, 
  Calendar,
  Filter,
  Users
} from "lucide-react";
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell
} from "recharts";
import { Button } from "@/components/ui/button";
import { motion } from "framer-motion";

export const Route = createFileRoute("/admin/evaluations" as any)({
  component: EvaluationsDashboard,
});

const COLORS = ["#ef4444", "#f97316", "#f59e0b", "#10b981", "#3b82f6", "#8b5cf6"];

function EvaluationsDashboard() {
  const [evaluations, setEvaluations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchData() {
      setLoading(true);
      const { data, error } = await supabase
        .from("ticket_evaluations")
        .select(`
          *,
          tickets(title, ticket_number),
          profiles:user_id(full_name)
        `)
        .order("created_at", { ascending: false });
      
      if (error) console.error(error);
      else setEvaluations(data || []);
      setLoading(false);
    }
    fetchData();
  }, []);

  const stats = evaluations.reduce((acc: any, curr: any) => {
    acc[curr.classification] = (acc[curr.classification] || 0) + 1;
    return acc;
  }, {});

  const chartData = Object.entries(stats).map(([name, value]) => ({ name, value }));
  
  const avgRating = evaluations.length > 0 
    ? (evaluations.reduce((acc, curr) => acc + curr.rating, 0) / evaluations.length).toFixed(1)
    : 0;

  if (loading) return <div className="p-8">Carregando...</div>;

  return (
    <div className="space-y-8 p-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight facom-text-shimmer">Dashboard de Avaliações</h1>
        <p className="text-muted-foreground">Analise o nível de satisfação dos usuários.</p>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground uppercase">Média de Satisfação</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-4xl font-black flex items-center gap-2">
              {avgRating} <Star className="h-8 w-8 text-yellow-400 fill-yellow-400" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground uppercase">Total de Avaliações</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-4xl font-black">{evaluations.length}</div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="p-6">
          <CardTitle className="mb-6">Distribuição de Notas</CardTitle>
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={chartData}
                  cx="50%"
                  cy="50%"
                  outerRadius={100}
                  fill="#8884d8"
                  dataKey="value"
                  label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                >
                  {chartData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-6 overflow-hidden">
          <CardTitle className="mb-6">Feedbacks Recentes</CardTitle>
          <div className="space-y-4 max-h-[300px] overflow-y-auto pr-2">
            {evaluations.map((ev) => (
              <div key={ev.id} className="p-4 bg-muted/50 rounded-xl border border-border/50">
                <div className="flex justify-between items-start mb-2">
                  <span className="font-bold text-sm">{ev.profiles?.full_name}</span>
                  <div className="flex gap-1">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star key={s} className={`h-3 w-3 ${ev.rating >= s ? "fill-yellow-400 text-yellow-400" : "text-muted-foreground"}`} />
                    ))}
                  </div>
                </div>
                <p className="text-xs italic text-muted-foreground">"{ev.feedback_text}"</p>
                <div className="mt-2 text-[10px] font-bold text-primary uppercase">
                  {ev.tickets?.ticket_number} - {ev.tickets?.title}
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
