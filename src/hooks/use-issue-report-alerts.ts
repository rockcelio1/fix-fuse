import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/use-current-user";

interface IssueReportRow {
  id: string;
  created_at: string;
  status: string;
}

/**
 * Hook consolidado para o badge/pulso do menu "Relatórios de Erro"
 * e para o card do dashboard com a distribuição por status.
 *
 * - `openCount`: total de relatos ainda pendentes ("novo" | "em_analise" | "aguardando_informacao").
 * - `unviewedCount`: total de relatos ainda não vistos pelo admin/técnico atual.
 * - `statusCounts`: contagem por status (não excluídos) para exibição no dashboard.
 * - `markAllViewed`: chamado ao entrar no menu, encerra o pulso.
 */
const OPEN_STATUSES = new Set(["novo", "em_analise", "aguardando_informacao"]);
const storageKey = (uid: string) => `ir-viewed:${uid}`;

export type IssueReportStatus =
  | "novo"
  | "em_analise"
  | "aguardando_informacao"
  | "corrigido"
  | "rejeitado"
  | "arquivado";

export function useIssueReportAlerts(enabled: boolean) {
  const { user } = useCurrentUser();
  const userId = user?.id ?? null;
  const [rows, setRows] = useState<IssueReportRow[]>([]);
  const [lastViewedAt, setLastViewedAt] = useState<string | null>(() => {
    if (typeof window === "undefined" || !userId) return null;
    return window.localStorage.getItem(storageKey(userId));
  });

  const refetch = useCallback(async () => {
    if (!enabled || !userId) return;
    const { data } = await supabase
      .from("system_issue_reports")
      .select("id, created_at, status, deleted_at")
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(500);
    setRows(((data ?? []) as any[]).map((r) => ({
      id: r.id,
      created_at: r.created_at,
      status: r.status,
    })));
  }, [enabled, userId]);

  useEffect(() => {
    if (!enabled || !userId) return;
    void refetch();
    // Sufixo único por montagem evita "cannot add postgres_changes callbacks after subscribe()"
    // quando o StrictMode remonta antes do removeChannel assíncrono concluir.
    const channelName = `issue-report-alerts:${userId}:${crypto.randomUUID()}`;
    const channel = supabase
      .channel(channelName)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "system_issue_reports" },
        () => void refetch(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [enabled, userId, refetch]);

  const markAllViewed = useCallback(() => {
    if (!userId || typeof window === "undefined") return;
    const now = new Date().toISOString();
    window.localStorage.setItem(storageKey(userId), now);
    setLastViewedAt(now);
  }, [userId]);

  const { openCount, unviewedCount, statusCounts } = useMemo(() => {
    const openRows = rows.filter((r) => OPEN_STATUSES.has(r.status));
    const openCount = openRows.length;
    const cutoff = lastViewedAt ? new Date(lastViewedAt).getTime() : 0;
    const unviewedCount = openRows.filter(
      (r) => new Date(r.created_at).getTime() > cutoff,
    ).length;
    const statusCounts: Record<IssueReportStatus, number> = {
      novo: 0,
      em_analise: 0,
      aguardando_informacao: 0,
      corrigido: 0,
      rejeitado: 0,
      arquivado: 0,
    };
    for (const r of rows) {
      if (r.status in statusCounts) {
        statusCounts[r.status as IssueReportStatus] += 1;
      }
    }
    return { openCount, unviewedCount, statusCounts };
  }, [rows, lastViewedAt]);

  return { openCount, unviewedCount, statusCounts, markAllViewed, refetch };
}

