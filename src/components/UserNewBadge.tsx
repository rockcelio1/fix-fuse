import { useIsNewSinceLogin } from "@/hooks/use-login-timestamp";
import { cn } from "@/lib/utils";

interface UserNewBadgeProps {
  createdAt: string | Date | null | undefined;
  className?: string;
  label?: string;
}

/**
 * Etiqueta "NOVO" que aparece para o usuário durante as 24h seguintes
 * ao seu login, em itens criados após esse momento.
 */
export function UserNewBadge({ createdAt, className, label = "NOVO" }: UserNewBadgeProps) {
  const visible = useIsNewSinceLogin(createdAt);
  if (!visible) return null;
  return (
    <span
      role="status"
      aria-label="novo desde seu último login"
      className={cn(
        "inline-flex items-center justify-center rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider",
        "bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-sm shadow-amber-500/30",
        className
      )}
    >
      {label}
    </span>
  );
}

export default UserNewBadge;
