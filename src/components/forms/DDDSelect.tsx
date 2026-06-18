import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BR_DDDS } from "@/lib/br-ddd";
import { cn } from "@/lib/utils";

interface Props {
  value: string;
  onChange: (ddd: string) => void;
  invalid?: boolean;
  className?: string;
  ariaLabel?: string;
}

/**
 * Seletor de DDD com a lista oficial de DDDs do Brasil (Anatel).
 * Usado tanto no card "Dados pré-preenchidos" quanto na abertura de chamado.
 */
export function DDDSelect({ value, onChange, invalid, className, ariaLabel = "DDD" }: Props) {
  return (
    <Select value={value || undefined} onValueChange={onChange}>
      <SelectTrigger
        aria-label={ariaLabel}
        className={cn(
          "h-9 w-[78px] rounded-none border-0 border-r border-input bg-muted/60 font-semibold text-center px-2",
          invalid && "ring-2 ring-destructive",
          className,
        )}
      >
        <SelectValue placeholder="DDD" />
      </SelectTrigger>
      <SelectContent className="max-h-72">
        {BR_DDDS.map((d) => (
          <SelectItem key={d} value={d} className="font-mono">
            {d}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
