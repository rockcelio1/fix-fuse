import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/use-current-user";
import { toast } from "sonner";

export interface IssueReportRow {
  id: string;
  created_at: string;
  status: string;
  title: string | null;
  reporter_name: string | null;
  reporter_email: string | null;
}

const OPEN_STATUSES = new Set(["novo", "em_analise", "aguardando_informacao"]);
const storageKey = (uid: string) => `ir-viewed:${uid}`;

export type IssueReportStatus =
  | "novo"
  | "em_analise"
  | "aguardando_informacao"
  | "corrigido"
  | "rejeitado"
  | "arquivado";

export const ISSUE_REPORT_STATUS_META: Record<
  IssueReportStatus,
  { label: string; cls: string; hex: string }
> = {
  novo: { label: "Novo", cls: "bg-blue-600", hex: "#2563eb" },
  em_analise: { label: "Em análise", cls: "bg-amber-500", hex: "#f59e0b" },
  aguardando_informacao: { label: "Aguard. info", cls: "bg-orange-500", hex: "#f97316" },
  corrigido: { label: "Corrigido", cls: "bg-green-600", hex: "#16a34a" },
  rejeitado: { label: "Rejeitado", cls: "bg-red-600", hex: "#dc2626" },
  arquivado: { label: "Arquivado", cls: "bg-slate-500", hex: "#64748b" },
};

export function useIssueReportAlerts(enabled: boolean) {
  const { user } = useCurrentUser();
  const userId = user?.id ?? null;
  const [rows, setRows] = useState<IssueReportRow[]>([]);
  const statusMapRef = useRef<Map<string, string>>(new Map());
  const initializedRef = useRef(false);
  const [lastViewedAt, setLastViewedAt] = useState<string | null>(() => {
    if (typeof window === "undefined" || !userId) return null;
    return window.localStorage.getItem(storageKey(userId));
  });

  const refetch = useCallback(async () => {
    if (!enabled || !userId) return;
    const { data } = await supabase
      .from("system_issue_reports")
      .select("id, created_at, status, title, reporter_name, reporter_email, deleted_at")
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(500);
    const next = ((data ?? []) as any[]).map((r) => ({
      id: r.id,
      created_at: r.created_at,
      status: r.status,
      title: r.title ?? null,
      reporter_name: r.reporter_name ?? null,
      reporter_email: r.reporter_email ?? null,
    }));

    // Toast sempre que o status de um relato existente mudar (após primeira carga).
    if (initializedRef.current) {
      for (const r of next) {
        const prev = statusMapRef.current.get(r.id);
        if (prev && prev !== r.status) {
          const meta = ISSUE_REPORT_STATUS_META[r.status as IssueReportStatus];
          toast(`Relato atualizado: ${meta?.label ?? r.status}`, {
            description: r.title ?? "Relatório de erro",
            style: meta ? { borderLeft: `4px solid ${meta.hex}` } : undefined,
          });
        }
      }
    }
    statusMapRef.current = new Map(next.map((r) => [r.id, r.status]));
    initializedRef.current = true;

    setRows(next);
  }, [enabled, userId]);

  useEffect(() => {
    if (!enabled || !userId) return;
    void refetch();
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

  return { rows, openCount, unviewedCount, statusCounts, markAllViewed, refetch };
}
