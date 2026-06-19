import { Check, CloudUpload } from "lucide-react";
import { cn } from "@/lib/utils";
import type { AutosaveStatus } from "@/hooks/use-live-autosave";

interface DraftStatusBadgeProps {
  status: AutosaveStatus;
  className?: string;
  /** Texto curto exibido junto ao ícone (opcional, default em PT-BR). */
  labels?: Partial<Record<AutosaveStatus, string>>;
}

const DEFAULT_LABELS: Record<AutosaveStatus, string> = {
  idle: "",
  saving: "Salvando rascunho...",
  saved: "Rascunho salvo",
};

/**
 * Indicador acessível do estado do autosave.
 * - aria-live="polite" para leitores de tela.
 * - Ícones + texto (não depende apenas de cor/animação).
 */
export function DraftStatusBadge({ status, className, labels }: DraftStatusBadgeProps) {
  const text = labels?.[status] ?? DEFAULT_LABELS[status];
  if (!text) {
    return (
      <span
        role="status"
        aria-live="polite"
        aria-label="Sem alterações pendentes"
        className="sr-only"
      />
    );
  }
  const isSaved = status === "saved";
  return (
    <span
      role="status"
      aria-live="polite"
      className={cn(
        "inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide",
        isSaved ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground",
        className,
      )}
    >
      {isSaved ? (
        <Check className="h-3 w-3" aria-hidden="true" />
      ) : (
        <CloudUpload className="h-3 w-3 animate-pulse" aria-hidden="true" />
      )}
      <span>{text}</span>
    </span>
  );
}
