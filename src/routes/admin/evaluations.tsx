import { useState, useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Star } from "lucide-react";
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from "recharts";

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
        .select(`*, tickets(title, ticket_number), profiles:user_id(full_name)`)
        .order("created_at", { ascending: false });
      
      if (error) console.error(error);
      else setEvaluations(data || []);
      setLoading(false);
    }
    fetchData();
  }, []);

  const avgRating = evaluations.length > 0 
    ? (evaluations.reduce((acc, curr) => acc + curr.rating, 0) / evaluations.length).toFixed(1)
    : 0;

  if (loading) return <div className="p-8">Carregando...</div>;

  return (
    <div className="space-y-8 p-6">
      <h1 className="text-3xl font-bold tracking-tight facom-text-shimmer">Dashboard de Avaliações</h1>
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Média de Satisfação</CardTitle></CardHeader>
          <CardContent><div className="text-4xl font-black">{avgRating} / 5.0</div></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Total</CardTitle></CardHeader>
          <CardContent><div className="text-4xl font-black">{evaluations.length}</div></CardContent>
        </Card>
      </div>
    </div>
  );
}
