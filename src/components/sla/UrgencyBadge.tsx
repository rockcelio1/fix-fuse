import { Badge } from "@/components/ui/badge";

interface UrgencyBadgeProps {
  urgency?: string | null;
  label?: string | null;
  color?: string | null;
  size?: "sm" | "md";
}

const FALLBACK_LABELS: Record<string, { label: string; color: string }> = {
  baixa: { label: "Baixa", color: "#22c55e" },
  media: { label: "Média", color: "#eab308" },
  alta: { label: "Alta", color: "#f97316" },
  critica: { label: "Crítica", color: "#ef4444" },
};

export function UrgencyBadge({ urgency, label, color, size = "sm" }: UrgencyBadgeProps) {
  if (!urgency) return <span className="text-xs text-muted-foreground">—</span>;
  const fb = FALLBACK_LABELS[urgency.toLowerCase()];
  const finalLabel = label ?? fb?.label ?? urgency;
  const finalColor = color ?? fb?.color ?? "#64748b";
  return (
    <Badge
      variant="outline"
      className={`gap-1.5 ${size === "sm" ? "text-xs" : "text-sm"}`}
      style={{ borderColor: finalColor, color: finalColor }}
    >
      <span
        aria-hidden
        className="inline-block h-2 w-2 rounded-full"
        style={{ backgroundColor: finalColor }}
      />
      {finalLabel}
    </Badge>
  );
}
