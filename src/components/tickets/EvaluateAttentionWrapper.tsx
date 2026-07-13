import { ArrowDown } from "lucide-react";
import { ReactNode } from "react";

/**
 * Envolve o botão "Avaliar Atendimento" adicionando:
 * - Luz laranja pulsante atrás do botão
 * - Seta grande piscando/apontando intermitente acima do botão
 * Serve como guia visual para o usuário localizar onde avaliar o chamado.
 */
export function EvaluateAttentionWrapper({
  children,
  label = "Avalie aqui",
  className = "",
}: {
  children: ReactNode;
  label?: string;
  className?: string;
}) {
  return (
    <div className={`relative inline-flex flex-col items-center w-full ${className}`}>
      {/* Seta animada apontando para o botão */}
      <div className="pointer-events-none absolute -top-16 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center animate-arrow-point">
        <span className="px-3 py-0.5 rounded-full bg-orange-500 text-white text-[11px] font-black uppercase tracking-wider shadow-lg border-2 border-white whitespace-nowrap">
          {label}
        </span>
        <ArrowDown
          className="text-orange-500 drop-shadow-[0_0_12px_rgba(249,115,22,0.9)] -mt-0.5"
          size={56}
          strokeWidth={5}
        />
      </div>

      {/* Luz laranja pulsante atrás do botão */}
      <div
        aria-hidden
        className="absolute inset-0 -m-2 animate-pulse-orange-glow pointer-events-none z-0"
      />

      {/* Botão em cima da luz */}
      <div className="relative z-10 w-full">{children}</div>
    </div>
  );
}
