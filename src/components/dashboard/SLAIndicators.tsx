import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CheckCircle2, AlertTriangle, Flame } from "lucide-react";
import { motion } from "framer-motion";

interface TicketLike {
  status?: string;
  resolved_at?: string | null;
  closed_at?: string | null;
  response_due_at?: string | null;
  resolution_due_at?: string | null;
  first_response_at?: string | null;
}

export interface SlaSummary {
  met: number;
  atRisk: number;
  breached: number;
  total: number;
}

const RISK_WINDOW_MS = 2 * 60 * 60 * 1000; // 2h

export function computeSlaSummary(tickets: TicketLike[]): SlaSummary {
  const now = Date.now();
  let met = 0, atRisk = 0, breached = 0, total = 0;

  for (const t of tickets) {
    const due = t.resolution_due_at ? new Date(t.resolution_due_at).getTime() : null;
    if (!due) continue;
    total++;
    const closedTs = t.resolved_at
      ? new Date(t.resolved_at).getTime()
      : t.closed_at
      ? new Date(t.closed_at).getTime()
      : null;

    if (closedTs) {
      if (closedTs <= due) met++;
      else breached++;
    } else {
      if (now > due) breached++;
      else if (due - now <= RISK_WINDOW_MS) atRisk++;
      else met++; // dentro do prazo
    }
  }

  return { met, atRisk, breached, total };
}

interface Props {
  tickets: TicketLike[];
}

export function SLAIndicators({ tickets }: Props) {
  const s = computeSlaSummary(tickets);
  const items = [
    {
      title: "SLA Cumprido",
      value: s.met,
      icon: CheckCircle2,
      color: "text-emerald-500",
      ring: "ring-emerald-500/30",
      desc: "Dentro do prazo de resolução",
    },
    {
      title: "Em Risco",
      value: s.atRisk,
      icon: AlertTriangle,
      color: "text-amber-500",
      ring: "ring-amber-500/30",
      desc: "Vencem em até 2 horas",
    },
    {
      title: "SLA Estourado",
      value: s.breached,
      icon: Flame,
      color: "text-red-500",
      ring: "ring-red-500/30",
      desc: "Prazo excedido",
    },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-3">
      {items.map((it, i) => (
        <motion.div key={it.title} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
          <Card className={`glass-card border-none shadow-md ring-1 ${it.ring}`}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-[10px] font-bold uppercase tracking-wider opacity-70">{it.title}</CardTitle>
              <it.icon className={`h-4 w-4 ${it.color}`} />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-black">{it.value}</div>
              <p className="text-[10px] font-bold mt-1 uppercase tracking-tighter opacity-50">
                {it.desc} · base {s.total}
              </p>
            </CardContent>
          </Card>
        </motion.div>
      ))}
    </div>
  );
}
