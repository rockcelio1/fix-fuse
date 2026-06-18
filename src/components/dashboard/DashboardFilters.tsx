import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { CalendarIcon, Filter } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import type { DateRange } from "react-day-picker";

export type DashboardPeriod =
  | { kind: "preset"; days: 7 | 30 | 90 }
  | { kind: "custom"; from: Date; to: Date };

interface Props {
  value: DashboardPeriod;
  onChange: (p: DashboardPeriod) => void;
}

export function getPeriodRange(p: DashboardPeriod): { from: Date; to: Date } {
  const to = new Date();
  if (p.kind === "preset") {
    const from = new Date();
    from.setDate(from.getDate() - p.days + 1);
    from.setHours(0, 0, 0, 0);
    return { from, to };
  }
  return { from: p.from, to: p.to };
}

export function periodLabel(p: DashboardPeriod): string {
  if (p.kind === "preset") return `Últimos ${p.days} dias`;
  return `${format(p.from, "dd/MM/yy", { locale: ptBR })} → ${format(p.to, "dd/MM/yy", { locale: ptBR })}`;
}

export function DashboardFilters({ value, onChange }: Props) {
  const [range, setRange] = useState<DateRange | undefined>(
    value.kind === "custom" ? { from: value.from, to: value.to } : undefined,
  );

  const presets: Array<{ days: 7 | 30 | 90; label: string }> = [
    { days: 7, label: "7 dias" },
    { days: 30, label: "30 dias" },
    { days: 90, label: "90 dias" },
  ];

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-primary/10 bg-background/60 px-3 py-2 shadow-sm">
      <Filter className="h-4 w-4 text-primary/60" />
      <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Período:</span>
      {presets.map((p) => {
        const active = value.kind === "preset" && value.days === p.days;
        return (
          <Button
            key={p.days}
            size="sm"
            variant={active ? "default" : "outline"}
            className="h-8 px-3 text-xs"
            onClick={() => onChange({ kind: "preset", days: p.days })}
          >
            {p.label}
          </Button>
        );
      })}
      <Popover>
        <PopoverTrigger asChild>
          <Button
            size="sm"
            variant={value.kind === "custom" ? "default" : "outline"}
            className={cn("h-8 px-3 text-xs gap-1")}
          >
            <CalendarIcon className="h-3.5 w-3.5" />
            {value.kind === "custom" ? periodLabel(value) : "Personalizado"}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="end">
          <Calendar
            mode="range"
            selected={range}
            onSelect={(r) => {
              setRange(r);
              if (r?.from && r?.to) {
                const from = new Date(r.from); from.setHours(0, 0, 0, 0);
                const to = new Date(r.to); to.setHours(23, 59, 59, 999);
                onChange({ kind: "custom", from, to });
              }
            }}
            numberOfMonths={2}
            locale={ptBR}
            className={cn("p-3 pointer-events-auto")}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}
