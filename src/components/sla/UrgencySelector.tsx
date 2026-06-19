import { useEffect, useState } from "react";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Sparkles, Info } from "lucide-react";
import type { UrgencyLevel } from "@/services/slaService";

interface UrgencySelectorProps {
  urgencies: UrgencyLevel[];
  value: string | null;
  onChange: (key: string, opts?: { confirmedHighPriority?: boolean }) => void;
  aiSuggested?: boolean;
  aiConfidence?: number | null;
  aiReason?: string | null;
  aiLowConfidence?: boolean;
  popupEnabled?: boolean;
  required?: boolean;
  showError?: boolean;
  disabled?: boolean;
}

const HIGH_PRIORITY = new Set(["alta", "critica"]);

export function UrgencySelector({
  urgencies,
  value,
  onChange,
  aiSuggested,
  aiConfidence,
  aiReason,
  aiLowConfidence,
  popupEnabled = true,
  required = true,
  showError,
  disabled,
}: UrgencySelectorProps) {
  const [pendingHighKey, setPendingHighKey] = useState<string | null>(null);
  const selected = urgencies.find((u) => u.key === value) ?? null;

  const handleChange = (key: string) => {
    const isHigh = HIGH_PRIORITY.has(key);
    if (isHigh && popupEnabled) {
      setPendingHighKey(key);
      return;
    }
    onChange(key);
  };

  const confirmHigh = () => {
    if (pendingHighKey) onChange(pendingHighKey, { confirmedHighPriority: true });
    setPendingHighKey(null);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Label htmlFor="urgency-select" className="text-sm font-medium">
          Urgência {required && <span className="text-destructive">*</span>}
        </Label>
        {aiSuggested && (
          <Badge variant="secondary" className="gap-1 text-xs">
            <Sparkles className="h-3 w-3" />
            Urgência sugerida por IA
            {typeof aiConfidence === "number" && ` (${Math.round(aiConfidence * 100)}%)`}
          </Badge>
        )}
      </div>

      <div className="flex items-center gap-3">
        <UrgencyCircle color={selected?.color ?? "#94a3b8"} active={!!selected} />
        <div className="flex-1">
          <Select value={value ?? ""} onValueChange={handleChange} disabled={disabled}>
            <SelectTrigger id="urgency-select" aria-required={required}>
              <SelectValue placeholder="Selecione a urgência do chamado" />
            </SelectTrigger>
            <SelectContent>
              {urgencies.map((u) => (
                <SelectItem key={u.key} value={u.key}>
                  <span className="inline-flex items-center gap-2">
                    <span
                      aria-hidden
                      className="inline-block h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: u.color }}
                    />
                    {u.name} <span className="text-muted-foreground text-xs">— {u.sla_hours}h úteis</span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {showError && !value && (
        <p className="text-xs text-destructive">
          Selecione a urgência do chamado para continuar.
        </p>
      )}

      {aiLowConfidence && !aiSuggested && (
        <p className="text-xs text-muted-foreground flex items-start gap-1">
          <Info className="h-3 w-3 mt-0.5 shrink-0" />
          A IA não conseguiu definir a urgência com segurança. Selecione manualmente.
        </p>
      )}

      {aiReason && aiSuggested && (
        <p className="text-xs text-muted-foreground">
          <span className="font-medium">Justificativa da IA:</span> {aiReason}
        </p>
      )}

      <details className="rounded-md border bg-muted/30 px-3 py-2 text-xs">
        <summary className="cursor-pointer font-medium text-foreground">
          Legenda de urgência
        </summary>
        <ul className="mt-2 space-y-1">
          {urgencies.map((u) => (
            <li key={u.key} className="flex items-start gap-2">
              <span
                aria-hidden
                className="mt-0.5 inline-block h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: u.color }}
              />
              <span>
                <strong>{u.name}</strong> — {u.legend ?? u.description}
              </span>
            </li>
          ))}
        </ul>
      </details>

      <AlertDialog open={!!pendingHighKey} onOpenChange={(o) => !o && setPendingHighKey(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Atenção à urgência selecionada</AlertDialogTitle>
            <AlertDialogDescription>
              Você selecionou uma urgência <strong>Alta</strong> ou <strong>Crítica</strong>.
              Essa urgência será vistoriada e avaliada pelo administrador, que também irá julgar
              se o tratamento de urgência está adequado. Caso exista equívoco na escolha, o
              administrador poderá alterar a urgência do chamado.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar e revisar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmHigh}>Confirmar urgência</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function UrgencyCircle({ color, active }: { color: string; active: boolean }) {
  return (
    <span
      aria-hidden
      className={`relative inline-flex h-9 w-9 items-center justify-center rounded-full ${
        active ? "sla-pulse" : ""
      }`}
      style={{
        border: `4px solid ${color}`,
        boxShadow: active ? `0 0 0 0 ${color}55` : undefined,
      }}
    />
  );
}
