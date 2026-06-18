import { useMemo } from "react";
import { DDDSelect } from "@/components/forms/DDDSelect";
import { BR_DDDS, isValidDDD } from "@/lib/br-ddd";
import { cn } from "@/lib/utils";

export interface PhoneFieldValue {
  ddd: string;
  /** Apenas dígitos do número local (até 9). */
  local: string;
}

interface Props {
  value: PhoneFieldValue;
  onChange: (next: PhoneFieldValue) => void;
  /** Quando true, exibe contorno de erro. Calculado externamente p/ permitir "tocado". */
  invalid?: boolean;
  required?: boolean;
  placeholder?: string;
  className?: string;
}

/** Formata 9 dígitos como xxxxx-xxxx (máscara visual). */
export function formatLocalPhone(digits: string): string {
  const d = digits.replace(/\D/g, "").slice(0, 9);
  return d.length <= 5 ? d : `${d.slice(0, 5)}-${d.slice(5)}`;
}

/** Extrai (ddd, local) de um telefone armazenado como `(DD) xxxxx-xxxx` ou só dígitos. */
export function parseStoredPhone(stored?: string | null): PhoneFieldValue {
  if (!stored) return { ddd: "", local: "" };
  const digits = stored.replace(/\D/g, "");
  if (digits.length < 10) return { ddd: "", local: digits };
  const local = digits.slice(-9);
  const ddd = digits.slice(-11, -9);
  return { ddd: BR_DDDS.includes(ddd) ? ddd : "", local };
}

/** Monta o telefone final no formato canônico do sistema: `(DD) xxxxx-xxxx`. */
export function buildStoredPhone(v: PhoneFieldValue): string | null {
  if (!v.ddd || v.local.length !== 9) return null;
  return `(${v.ddd}) ${formatLocalPhone(v.local)}`;
}

/** Telefone válido = DDD reconhecido + 9 dígitos no número local. */
export function isPhoneComplete(v: PhoneFieldValue): boolean {
  return isValidDDD(v.ddd) && v.local.length === 9;
}

/**
 * Campo de telefone padronizado: DDDSelect + máscara automática xxxxx-xxxx.
 * - Bloqueia caracteres não numéricos no número local.
 * - Reformata sozinho ao trocar de DDD ou digitar.
 */
export function PhoneField({
  value,
  onChange,
  invalid,
  required,
  placeholder = "xxxxx-xxxx",
  className,
}: Props) {
  const masked = useMemo(() => formatLocalPhone(value.local), [value.local]);

  return (
    <div
      className={cn(
        "flex items-stretch rounded-md border bg-transparent overflow-hidden",
        invalid && "ring-2 ring-destructive",
        className,
      )}
    >
      <span className="px-2 py-2 text-sm font-semibold bg-muted/60 text-muted-foreground border-r select-none flex items-center">
        (
      </span>
      <DDDSelect
        value={value.ddd}
        onChange={(d) => onChange({ ddd: d, local: value.local })}
        ariaLabel="Selecionar DDD"
      />
      <span className="px-2 py-2 text-sm font-semibold bg-muted/60 text-muted-foreground border-r select-none flex items-center">
        )
      </span>
      <input
        inputMode="numeric"
        autoComplete="tel-national"
        placeholder={placeholder}
        aria-required={required}
        aria-invalid={invalid || undefined}
        maxLength={10}
        value={masked}
        onChange={(e) =>
          onChange({
            ddd: value.ddd,
            local: e.target.value.replace(/\D/g, "").slice(0, 9),
          })
        }
        className="flex-1 bg-transparent px-3 py-2 text-sm outline-none"
      />
    </div>
  );
}
