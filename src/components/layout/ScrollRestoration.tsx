import { useEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

/**
 * Restaura a posição de rolagem (window.scrollY) ao voltar para uma rota
 * já visitada nesta sessão. Em navegação "PUSH" rola para o topo.
 *
 * Mantém um cache em memória, sem persistência entre sessões.
 * É leve e independente do conteúdo da página — não causa re-render do
 * Layout porque vive dentro da área do Outlet.
 */
export function ScrollRestoration() {
  const { pathname, search } = useLocation();
  const navType = useNavigationType();
  const cache = useRef<Map<string, number>>(new Map());
  const prevKey = useRef<string | null>(null);

  useEffect(() => {
    const key = pathname + search;

    // Salva o scroll da rota anterior antes de navegar.
    const onScroll = () => {
      if (prevKey.current) {
        cache.current.set(prevKey.current, window.scrollY);
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });

    // Restaura ou reseta.
    if (navType === "POP" && cache.current.has(key)) {
      window.scrollTo({ top: cache.current.get(key) ?? 0, behavior: "instant" as ScrollBehavior });
    } else {
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    }

    prevKey.current = key;
    return () => window.removeEventListener("scroll", onScroll);
  }, [pathname, search, navType]);

  return null;
}

export default ScrollRestoration;
