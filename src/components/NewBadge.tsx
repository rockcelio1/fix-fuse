import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

interface NewBadgeProps {
  /** Data de lançamento (ISO ou Date). A etiqueta desaparece automaticamente após `ttlHours`. */
  releasedAt: string | Date | null | undefined;
  /** Tempo de vida da etiqueta em horas. Padrão: 12h. */
  ttlHours?: number;
  className?: string;
  label?: string;
}

/**
 * Etiqueta "NOVO" que aparece por um período limitado (default: 12 horas)
 * após o lançamento de uma funcionalidade. Some sozinha quando expira.
 */
export function NewBadge({ releasedAt, ttlHours = 12, className, label = "NOVO" }: NewBadgeProps) {
  const release = releasedAt ? new Date(releasedAt) : null;
  const expiresAt = release ? release.getTime() + ttlHours * 60 * 60 * 1000 : 0;
  const [visible, setVisible] = useState(() => !!release && Date.now() < expiresAt);

  useEffect(() => {
    if (!release) return;
    const remaining = expiresAt - Date.now();
    if (remaining <= 0) {
      setVisible(false);
      return;
    }
    setVisible(true);
    const t = window.setTimeout(() => setVisible(false), Math.min(remaining, 2_147_483_000));
    return () => window.clearTimeout(t);
  }, [release?.getTime(), expiresAt]);

  if (!visible) return null;

  return (
    <span
      role="status"
      aria-label={`${label} - funcionalidade recém-adicionada`}
      className={cn(
        "inline-flex items-center justify-center rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider",
        "bg-gradient-to-r from-facom-orange to-amber-500 text-white shadow-sm shadow-amber-500/30",
        "animate-pulse",
        className
      )}
    >
      {label}
    </span>
  );
}

export default NewBadge;
