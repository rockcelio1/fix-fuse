import { useEffect, useState } from "react";
import { motion } from "framer-motion";

/**
 * Relógio em tempo real no fuso de Brasília (America/Sao_Paulo).
 * Visual premium: hora em destaque com dois-pontos pulsante,
 * data e fuso em linha secundária.
 */
export function BrasiliaClock({ className = "" }: { className?: string }) {
  const [now, setNow] = useState<Date>(new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const parts = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(now);

  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  const hh = get("hour");
  const mm = get("minute");
  const ss = get("second");

  const dateLabel = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    weekday: "short",
    day: "2-digit",
    month: "short",
  })
    .format(now)
    .replace(".", "");

  return (
    <motion.div
      role="timer"
      aria-label={`Hora de Brasília ${hh}:${mm}:${ss}`}
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      className={`relative overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-br from-background/90 via-background/70 to-primary/5 backdrop-blur-md px-4 py-2.5 shadow-[0_8px_24px_-12px_hsl(var(--primary)/0.35)] ${className}`}
    >
      {/* Glow decorativo */}
      <div className="pointer-events-none absolute -top-8 -right-8 h-20 w-20 rounded-full bg-primary/20 blur-2xl" />

      <div className="relative flex items-center gap-3">
        {/* Indicador "ao vivo" */}
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
        </span>

        <div className="flex flex-col leading-none">
          <div className="flex items-baseline gap-0.5 font-mono tabular-nums">
            <span className="text-xl font-bold text-foreground">{hh}</span>
            <span className="text-xl font-bold text-primary animate-pulse">:</span>
            <span className="text-xl font-bold text-foreground">{mm}</span>
            <span className="text-xl font-bold text-primary/60 animate-pulse">:</span>
            <span className="text-xl font-bold text-foreground">{ss}</span>
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-[10px] uppercase tracking-[0.12em] text-muted-foreground font-semibold">
            <span>{dateLabel}</span>
            <span className="text-primary/40">•</span>
            <span>Brasília</span>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

export default BrasiliaClock;
