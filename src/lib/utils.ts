import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Formata o número do chamado removendo zeros à esquerda.
 * Mantém dois dígitos (com um zero) apenas quando o número for menor que 10.
 * Ex.: "000013" -> "13", "000005" -> "05", "9" -> "09", "20451" -> "20451".
 * Se o valor não contiver dígitos, retorna o valor original.
 */
export function formatTicketNumber(value?: string | number | null): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  const match = str.match(/\d+/);
  if (!match) return str;
  const n = parseInt(match[0], 10);
  if (Number.isNaN(n)) return str;
  const formatted = n < 10 ? `0${n}` : String(n);
  return str.replace(match[0], formatted);
}
