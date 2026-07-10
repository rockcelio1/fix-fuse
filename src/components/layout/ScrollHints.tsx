import { useEffect, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

/**
 * Indicadores discretos de rolagem: setas quase imperceptíveis
 * no topo e na base da tela, exibidas apenas quando há conteúdo
 * a ser rolado naquela direção. Não interceptam cliques.
 */
export function ScrollHints() {
  const [canUp, setCanUp] = useState(false);
  const [canDown, setCanDown] = useState(false);

  useEffect(() => {
    const update = () => {
      const doc = document.documentElement;
      const scrollTop = window.scrollY || doc.scrollTop;
      const maxScroll = doc.scrollHeight - window.innerHeight;
      setCanUp(scrollTop > 8);
      setCanDown(maxScroll - scrollTop > 8);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    const ro = new ResizeObserver(update);
    ro.observe(document.body);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      ro.disconnect();
    };
  }, []);

  return (
    <>
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed top-2 left-1/2 -translate-x-1/2 z-[60] transition-opacity duration-500 ${
          canUp ? "opacity-20" : "opacity-0"
        }`}
      >
        <ChevronUp className="h-7 w-7 text-foreground/40 animate-bounce" strokeWidth={1.5} />
      </div>
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed bottom-2 left-1/2 -translate-x-1/2 z-[60] transition-opacity duration-500 ${
          canDown ? "opacity-20" : "opacity-0"
        }`}
      >
        <ChevronDown className="h-7 w-7 text-foreground/40 animate-bounce" strokeWidth={1.5} />
      </div>
    </>
  );
}
