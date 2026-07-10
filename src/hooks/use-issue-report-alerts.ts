import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/use-current-user";

interface IssueReportRow {
  id: string;
  created_at: string;
}

/**
 * Hook consolidado para o badge/pulso do menu "Relatórios de Erro".
 *
 * - `openCount`: total de relatos com status ainda pendente ("novo" | "em_analise"),
 *   utilizado no card clicável do dashboard.
 * - `unviewedCount`: total de relatos ainda não vistos pelo admin/técnico atual
 *   (comparação por timestamp local `ir-viewed:<userId>` → localStorage).
 * - `markAllViewed`: chamado ao entrar no menu, encerra o pulso.
 *
 * Realtime: escuta INSERT/UPDATE em `system_issue_reports` para refletir novos
 * relatos em tempo real sem re-fetch manual.
 */
const OPEN_STATUSES: Array<"novo" | "em_analise"> = ["novo", "em_analise"];
const storageKey = (uid: string) => `ir-viewed:${uid}`;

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
      .select("id, created_at")
      .in("status", OPEN_STATUSES)
      .order("created_at", { ascending: false })
      .limit(200);
    setRows((data ?? []) as IssueReportRow[]);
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

  const { openCount, unviewedCount } = useMemo(() => {
    const openCount = rows.length;
    const cutoff = lastViewedAt ? new Date(lastViewedAt).getTime() : 0;
    const unviewedCount = rows.filter((r) => new Date(r.created_at).getTime() > cutoff).length;
    return { openCount, unviewedCount };
  }, [rows, lastViewedAt]);

  return { openCount, unviewedCount, markAllViewed, refetch };
}
