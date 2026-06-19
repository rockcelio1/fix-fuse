import { useEffect, useState } from "react";
import { CheckCircle2, AlertTriangle, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Estados padronizados de feedback visual de campos guiados por IA.
 * Reutilizável em qualquer campo do sistema (categoria, subcategoria,
 * atribuição automática, prioridade sugerida, etc.).
 */
export type FieldFeedbackState = "idle" | "loading" | "match" | "mismatch";

/** Detecta preferência de redução de movimento do usuário. */
export function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);
  return reduced;
}

/** Classes para aplicar em um SelectTrigger / Input conforme o estado. */
export function getFieldFeedbackClasses(
  state: FieldFeedbackState,
  reducedMotion: boolean,
) {
  switch (state) {
    case "match":
      return cn(
        "border-4 border-emerald-500 ring-4 ring-emerald-400/60 shadow-[0_0_0_2px_rgba(16,185,129,0.35)]",
        !reducedMotion && "animate-pulse",
      );
    case "mismatch":
      return cn(
        "border-4 border-orange-500 ring-4 ring-orange-400/50 text-red-600 underline decoration-orange-500 decoration-4 underline-offset-4",
        !reducedMotion && "animate-pulse",
      );
    default:
      return "";
  }
}

/**
 * Badge acessível com ícone + texto que acompanha o feedback visual.
 * Para usuários com prefers-reduced-motion ele substitui a animação pelo
 * ícone/texto explícito, garantindo a informação sem depender de pulsação.
 */
export function FieldFeedbackBadge({
  state,
  matchLabel = "Sugestão da IA confirmada",
  mismatchLabel = "Não condiz com o assunto",
  loadingLabel = "Analisando…",
  className,
}: {
  state: FieldFeedbackState;
  matchLabel?: string;
  mismatchLabel?: string;
  loadingLabel?: string;
  className?: string;
}) {
  if (state === "idle") return null;

  const reduced = usePrefersReducedMotion();
  const ariaLive = state === "mismatch" ? "assertive" : "polite";

  const base =
    "inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-widest";

  if (state === "loading") {
    return (
      <span
        role="status"
        aria-live="polite"
        className={cn(base, "text-muted-foreground", className)}
      >
        <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
        {loadingLabel}
      </span>
    );
  }

  if (state === "match") {
    return (
      <span
        role="status"
        aria-live={ariaLive}
        className={cn(base, "text-emerald-600", className)}
      >
        <CheckCircle2 className="h-3 w-3" aria-hidden />
        {matchLabel}
      </span>
    );
  }

  return (
    <span
      role="alert"
      aria-live={ariaLive}
      className={cn(
        base,
        "text-orange-600",
        !reduced && "animate-pulse",
        className,
      )}
    >
      <AlertTriangle className="h-3 w-3" aria-hidden />
      {mismatchLabel}
    </span>
  );
}
