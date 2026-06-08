import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface PasswordChecks {
  length: boolean;
  upper: boolean;
  number: boolean;
  special: boolean;
}

export function evaluatePassword(pwd: string): PasswordChecks {
  return {
    length: pwd.length >= 8,
    upper: /[A-Z]/.test(pwd),
    number: /\d/.test(pwd),
    special: /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]/.test(pwd),
  };
}

export function isPasswordValid(pwd: string): boolean {
  const c = evaluatePassword(pwd);
  return c.length && c.upper && c.number && c.special;
}

interface Props {
  password: string;
  confirmPassword?: string;
  showMatch?: boolean;
}

const items: { key: keyof PasswordChecks; label: string }[] = [
  { key: "length", label: "Mínimo de 8 caracteres" },
  { key: "upper", label: "Pelo menos uma letra maiúscula" },
  { key: "number", label: "Pelo menos um número" },
  { key: "special", label: "Pelo menos um caractere especial (!@#$...)" },
];

export function PasswordRequirements({ password, confirmPassword, showMatch = true }: Props) {
  const checks = evaluatePassword(password);
  const matches = !!password && password === confirmPassword;
  const hasConfirm = (confirmPassword?.length ?? 0) > 0;

  return (
    <div className="space-y-1.5 rounded-md border bg-muted/30 p-3 text-sm">
      <p className="mb-1 text-xs font-medium text-muted-foreground">Requisitos da senha:</p>
      {items.map((item) => {
        const ok = checks[item.key];
        return (
          <div
            key={item.key}
            className={cn(
              "flex items-center gap-2 rounded px-2 py-1 transition-colors",
              ok
                ? "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300"
                : "text-muted-foreground"
            )}
          >
            {ok ? <Check className="h-4 w-4 shrink-0" /> : <X className="h-4 w-4 shrink-0 opacity-60" />}
            <span className="text-xs">{item.label}</span>
          </div>
        );
      })}
      {showMatch && hasConfirm && (
        <div
          className={cn(
            "mt-2 flex items-center gap-2 rounded px-2 py-1 transition-colors",
            matches
              ? "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300"
              : "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300"
          )}
        >
          {matches ? <Check className="h-4 w-4 shrink-0" /> : <X className="h-4 w-4 shrink-0" />}
          <span className="text-xs font-medium">
            {matches ? "As senhas coincidem" : "As senhas não coincidem"}
          </span>
        </div>
      )}
    </div>
  );
}
