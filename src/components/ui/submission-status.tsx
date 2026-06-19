import { CheckCircle2, Loader2, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";

export type SubmissionStatus = "idle" | "submitting" | "success" | "error";

interface SubmissionStatusBadgeProps {
  status: SubmissionStatus;
  className?: string;
  labels?: Partial<Record<SubmissionStatus, string>>;
}

const DEFAULT_LABELS: Record<SubmissionStatus, string> = {
  idle: "",
  submitting: "Enviando chamado...",
  success: "Chamado enviado",
  error: "Falhou ao enviar — rascunho preservado",
};

/**
 * Indicador acessível do estado do envio do formulário.
 * - aria-live="assertive" para erros, "polite" para os demais.
 * - Ícone + texto (nunca apenas cor).
 */
export function SubmissionStatusBadge({
  status,
  className,
  labels,
}: SubmissionStatusBadgeProps) {
  const text = labels?.[status] ?? DEFAULT_LABELS[status];
  if (!text) {
    return (
      <span role="status" aria-live="polite" className="sr-only">
        Pronto para enviar
      </span>
    );
  }
  const Icon =
    status === "submitting"
      ? Loader2
      : status === "error"
      ? AlertTriangle
      : CheckCircle2;
  const tone =
    status === "error"
      ? "text-destructive"
      : status === "success"
      ? "text-emerald-600 dark:text-emerald-400"
      : "text-muted-foreground";
  return (
    <span
      role="status"
      aria-live={status === "error" ? "assertive" : "polite"}
      className={cn(
        "inline-flex items-center gap-1.5 text-xs font-semibold",
        tone,
        className,
      )}
    >
      <Icon
        className={cn("h-3.5 w-3.5", status === "submitting" && "animate-spin")}
        aria-hidden="true"
      />
      <span>{text}</span>
    </span>
  );
}
