import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { History } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";

interface HistoryRow {
  id: string;
  ticket_id: string;
  actor_id: string | null;
  action: string;
  details: any;
  created_at: string;
}

const TRACKED_ACTIONS = [
  "status_changed",
  "evaluation_created",
  "evaluation_updated",
  "assigned",
  "reassigned",
  "group_changed",
  "transferred",
  "forwarded",
];

function actionBadge(action: string) {
  if (action.startsWith("status")) return "bg-blue-500/10 text-blue-600";
  if (action.startsWith("evaluation")) return "bg-amber-500/10 text-amber-600";
  if (action.includes("assign") || action.includes("forward") || action.includes("transfer") || action.includes("group"))
    return "bg-purple-500/10 text-purple-600";
  return "bg-muted text-muted-foreground";
}

function describe(row: HistoryRow): string {
  const d = row.details || {};
  switch (row.action) {
    case "status_changed":
      return `Status: ${d.from ?? "?"} → ${d.to ?? "?"}`;
    case "evaluation_created":
      return `Avaliação registrada${d.rating ? ` (${d.rating}★)` : ""}`;
    case "evaluation_updated":
      return `Avaliação atualizada${d.rating ? ` (${d.rating}★)` : ""}`;
    case "assigned":
    case "reassigned":
      return `Atribuído a ${d.assignee_name ?? d.assignee_id ?? "técnico"}`;
    case "group_changed":
      return `Grupo alterado para ${d.group_name ?? d.group_id ?? "—"}`;
    case "transferred":
    case "forwarded":
      return `Encaminhado${d.to ? ` para ${d.to}` : ""}`;
    default:
      return row.action;
  }
}

export function DashboardAuditLog() {
  const [rows, setRows] = useState<HistoryRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      const { data } = await supabase
        .from("ticket_history")
        .select("id, ticket_id, actor_id, action, details, created_at")
        .in("action", TRACKED_ACTIONS)
        .order("created_at", { ascending: false })
        .limit(15);
      if (mounted) {
        setRows((data || []) as HistoryRow[]);
        setLoading(false);
      }
    };
    load();

    const ch = supabase
      .channel("dashboard-audit-log")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "ticket_history" },
        (payload) => {
          const r = payload.new as HistoryRow;
          if (!TRACKED_ACTIONS.includes(r.action)) return;
          setRows((prev) => [r, ...prev].slice(0, 15));
        },
      )
      .subscribe();

    return () => {
      mounted = false;
      supabase.removeChannel(ch);
    };
  }, []);

  return (
    <Card className="glass-card border-none shadow-[0_20px_50px_rgba(0,0,0,0.08)]">
      <CardHeader>
        <CardTitle className="text-lg font-bold flex items-center gap-2">
          <History className="h-5 w-5 text-primary" />
          Auditoria do Dashboard
        </CardTitle>
        <CardDescription>
          Últimas mudanças de status, avaliações e encaminhamentos que afetam os gráficos.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <p className="text-xs text-muted-foreground">Carregando histórico...</p>
        ) : rows.length === 0 ? (
          <p className="text-xs text-muted-foreground">Nenhuma alteração rastreada ainda.</p>
        ) : (
          <ul className="divide-y divide-border/60">
            {rows.map((r) => (
              <li key={r.id} className="flex items-center justify-between py-2 gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Badge variant="secondary" className={`text-[10px] uppercase ${actionBadge(r.action)}`}>
                    {r.action.replace(/_/g, " ")}
                  </Badge>
                  <span className="text-sm truncate">{describe(r)}</span>
                </div>
                <span className="text-[11px] text-muted-foreground whitespace-nowrap">
                  {formatDistanceToNow(new Date(r.created_at), { addSuffix: true, locale: ptBR })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
