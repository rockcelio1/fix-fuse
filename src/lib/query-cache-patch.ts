import type { QueryClient, QueryKey } from "@tanstack/react-query";

/**
 * Helpers de patch cirúrgico no cache do React Query.
 *
 * Regra do projeto: mutações NÃO devem invalidar chaves amplas (ex.: ["tickets"])
 * — isso força refetch e re-render da lista/kanban inteira. Use estes helpers
 * para atualizar apenas a linha/entidade alterada, preservando rolagem,
 * seleção e agrupamento.
 *
 * Estrutura de cache esperada para listas paginadas:
 *   { data: T[]; count?: number }
 *
 * Uso:
 *   patchListItemById(qc, ["tickets"], id, { status: "fechado" });
 *   removeListItemById(qc, ["tickets"], id);
 *   snapshotListItemById(qc, ["tickets"], id);
 */

type ListShape<T = any> = { data: T[]; count?: number } | undefined;

/** Aplica um patch superficial no item com `id` em todas as queries que casam com `key`. */
export function patchListItemById<T extends { id: string }>(
  qc: QueryClient,
  key: QueryKey,
  id: string,
  patch: Partial<T> | Record<string, any>,
) {
  qc.setQueriesData<ListShape<T>>({ queryKey: key }, (old) => {
    if (!old?.data) return old;
    let touched = false;
    const data = old.data.map((item) => {
      if ((item as any).id !== id) return item;
      touched = true;
      return { ...(item as any), ...patch } as T;
    });
    return touched ? { ...old, data } : old;
  });
}

/** Remove o item com `id` em todas as queries que casam com `key` (decrementa count). */
export function removeListItemById<T extends { id: string }>(
  qc: QueryClient,
  key: QueryKey,
  id: string,
) {
  qc.setQueriesData<ListShape<T>>({ queryKey: key }, (old) => {
    if (!old?.data) return old;
    const data = old.data.filter((t) => (t as any).id !== id);
    if (data.length === old.data.length) return old;
    return { ...old, data, count: Math.max(0, (old.count ?? data.length) - 1) };
  });
}

/** Insere um novo item no topo (para criações) em todas as queries que casam com `key`. */
export function prependListItem<T extends { id: string }>(
  qc: QueryClient,
  key: QueryKey,
  item: T,
) {
  qc.setQueriesData<ListShape<T>>({ queryKey: key }, (old) => {
    if (!old?.data) return old;
    if (old.data.some((t) => (t as any).id === (item as any).id)) return old;
    return { ...old, data: [item, ...old.data], count: (old.count ?? 0) + 1 };
  });
}

/** Retorna um snapshot do item para rollback em onError. */
export function snapshotListItemById<T extends { id: string }>(
  qc: QueryClient,
  key: QueryKey,
  id: string,
): T | undefined {
  const queries = qc.getQueriesData<ListShape<T>>({ queryKey: key });
  for (const [, value] of queries) {
    const found = value?.data?.find((t) => (t as any).id === id);
    if (found) return found as T;
  }
  return undefined;
}

/**
 * Patch em um cache "detail" (não-lista): { queryKey: [entity, id] }.
 * Ex.: patchDetail(qc, ["ticket", ticketId], { status: "fechado" }).
 */
export function patchDetail<T extends object>(
  qc: QueryClient,
  key: QueryKey,
  patch: Partial<T> | Record<string, any>,
) {
  qc.setQueryData<T | undefined>(key, (old) => (old ? ({ ...old, ...patch } as T) : old));
}
