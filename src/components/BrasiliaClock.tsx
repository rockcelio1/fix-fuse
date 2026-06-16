import { useEffect, useState } from "react";
import { Clock } from "lucide-react";

/**
 * Relógio em tempo real no fuso de Brasília (America/Sao_Paulo).
 * Exibe data e hora atualizadas a cada segundo.
 */
export function BrasiliaClock({ className = "" }: { className?: string }) {
  const [now, setNow] = useState<Date>(new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const date = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    weekday: "short",
  }).format(now);

  const time = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(now);

  return (
    <div
      role="timer"
      aria-label="Data e hora de Brasília"
      className={`flex items-center gap-2 rounded-xl border border-primary/20 bg-background/80 backdrop-blur-md px-3 py-2 shadow-sm ${className}`}
    >
      <Clock className="h-4 w-4 text-primary" aria-hidden="true" />
      <div className="flex flex-col leading-tight">
        <span className="text-[10px] uppercase tracking-wide text-muted-foreground font-semibold">
          Brasília
        </span>
        <span className="text-sm font-bold tabular-nums">
          {date} · {time}
        </span>
      </div>
    </div>
  );
}

export default BrasiliaClock;
