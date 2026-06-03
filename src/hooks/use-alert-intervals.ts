import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

export type AlertIntervals = {
  ticket_minutes: number;
  issue_report_minutes: number;
  critical_minutes: number;
  default_minutes: number;
  enabled: boolean;
};

const DEFAULTS: AlertIntervals = {
  ticket_minutes: 20,
  issue_report_minutes: 10,
  critical_minutes: 5,
  default_minutes: 20,
  enabled: true,
};

export function useAlertIntervals() {
  const [intervals, setIntervals] = useState<AlertIntervals>(DEFAULTS);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const { data } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", "notification_alert_intervals")
        .maybeSingle();
      if (data?.value) {
        setIntervals({ ...DEFAULTS, ...(data.value as any) });
      }
    } catch (e) {
      console.error("Erro ao carregar intervalos de alerta", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    // Canal único por instância para evitar "cannot add postgres_changes callbacks after subscribe()"
    const channelName = `alert-intervals-cfg-${Math.random().toString(36).slice(2, 10)}`;
    const ch = supabase.channel(channelName);
    ch.on(
      "postgres_changes" as any,
      { event: "*", schema: "public", table: "app_settings", filter: "key=eq.notification_alert_intervals" },
      () => load(),
    ).subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [load]);

  const save = useCallback(async (next: Partial<AlertIntervals>) => {
    const merged = { ...intervals, ...next };
    setIntervals(merged);
    await supabase
      .from("app_settings")
      .upsert({ key: "notification_alert_intervals", value: merged as any, updated_at: new Date().toISOString() });
  }, [intervals]);

  return { intervals, loading, save };
}

export function pickIntervalMinutes(n: { title?: string | null; content?: string | null; type_id?: string | null }, cfg: AlertIntervals) {
  const hay = `${n.title || ""} ${n.content || ""} ${n.type_id || ""}`.toLowerCase();
  if (hay.includes("crit") || hay.includes("urgent") || hay.includes("urgên") || hay.includes("urgen")) return cfg.critical_minutes;
  if (hay.includes("relat") || hay.includes("issue") || hay.includes("erro")) return cfg.issue_report_minutes;
  if (hay.includes("chamado") || hay.includes("ticket")) return cfg.ticket_minutes;
  return cfg.default_minutes;
}
