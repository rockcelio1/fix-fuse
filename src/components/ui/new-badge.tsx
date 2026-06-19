/**
 * <NewBadge featureKey="..." />
 *
 * Tarja laranja "NOVO" exibida ao lado de itens recém-adicionados ao sistema.
 * Some automaticamente após 7 dias (configurável por release) ou quando o
 * usuário "vê" o item — útil para chamar atenção em menus, botões e telas
 * novas. Use junto a qualquer elemento de UI introduzido por uma novidade.
 *
 * Padrão do sistema: toda nova função/menu/botão deve receber um
 * `featureKey` cadastrado em `system_feature_releases`.
 */
import { cn } from "@/lib/utils";
import { useNewFeatureBadge } from "@/hooks/useNewFeatureBadge";

interface Props {
  featureKey: string;
  label?: string;
  className?: string;
  /** Se true, dispara markSeen() quando montado (útil em página inteira). */
  autoSeenOnMount?: boolean;
}

export function NewBadge({ featureKey, label = "NOVO", className, autoSeenOnMount }: Props) {
  const { isNew, markSeen } = useNewFeatureBadge(featureKey);

  if (autoSeenOnMount && isNew) {
    // dispara uma única vez na próxima tick
    queueMicrotask(() => void markSeen());
  }

  if (!isNew) return null;
  return (
    <span
      onClick={(e) => { e.stopPropagation(); void markSeen(); }}
      className={cn(
        "ml-1 inline-flex items-center rounded-sm bg-orange-500 px-1.5 py-0.5 text-[10px] font-bold uppercase leading-none tracking-wider text-white shadow-sm cursor-pointer select-none",
        "animate-pulse",
        className,
      )}
      aria-label={`Funcionalidade nova: ${label}`}
      title="Clique para marcar como vista"
    >
      {label}
    </span>
  );
}

export default NewBadge;
