import { useCallback, useEffect, useState } from "react";

/**
 * Preferências pessoais da tabela de chamados: ordem das colunas e densidade
 * das linhas. Persistidas no localStorage por usuário/navegador para não
 * atrapalhar outros usuários do sistema.
 */
export type TableDensity = "comfortable" | "compact";

const ORDER_KEY = (k: string) => `col-order:user:${k}`;
const DENSITY_KEY = (k: string) => `col-density:user:${k}`;

export function useColumnOrder(key: string, defaults: string[]) {
  const [order, setOrder] = useState<string[]>(defaults);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(ORDER_KEY(key));
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return;
      // Preserva apenas colunas conhecidas e adiciona novas ao final para
      // sobreviver a mudanças no schema da UI.
      const known = parsed.filter((k) => defaults.includes(k));
      const missing = defaults.filter((k) => !known.includes(k));
      setOrder([...known, ...missing]);
    } catch {
      /* ignore */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const persist = (next: string[]) => {
    try { localStorage.setItem(ORDER_KEY(key), JSON.stringify(next)); } catch { /* ignore */ }
  };

  const move = useCallback((columnKey: string, delta: -1 | 1) => {
    setOrder((prev) => {
      const idx = prev.indexOf(columnKey);
      const target = idx + delta;
      if (idx < 0 || target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      persist(next);
      return next;
    });
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const reset = useCallback(() => {
    setOrder(defaults);
    try { localStorage.removeItem(ORDER_KEY(key)); } catch { /* ignore */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return { order, move, reset };
}

export function useTableDensity(key: string, initial: TableDensity = "comfortable") {
  const [density, setDensityState] = useState<TableDensity>(initial);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(DENSITY_KEY(key)) as TableDensity | null;
      if (raw === "comfortable" || raw === "compact") setDensityState(raw);
    } catch { /* ignore */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const setDensity = useCallback((d: TableDensity) => {
    setDensityState(d);
    try { localStorage.setItem(DENSITY_KEY(key), d); } catch { /* ignore */ }
  }, [key]);

  return { density, setDensity };
}
