import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

const KEY = "notification_processing_paused";

/**
 * Hook global para pausar/retomar TODO o processamento de notificações
 * (envio na fila + alertas sonoros/visuais no sino).
 * Persistido em app_settings.notification_processing_paused.
 */
export function useNotificationProcessing() {
  const [paused, setPaused] = useState<boolean>(false);
  const [loading, setLoading] = useState(true);
  const [pausedAt, setPausedAt] = useState<string | null>(null);
  const [pausedBy, setPausedBy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const { data } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", KEY)
        .maybeSingle();
      const v: any = data?.value ?? {};
      setPaused(!!v.paused);
      setPausedAt(v.paused_at ?? null);
      setPausedBy(v.paused_by ?? null);
    } catch (e) {
      console.error("Erro ao carregar estado de pausa de notificações", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const ch = supabase
      .channel(`notif-processing-cfg-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "app_settings", filter: `key=eq.${KEY}` },
        () => load(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [load]);

  const setPausedState = useCallback(async (next: boolean) => {
    const { data: userData } = await supabase.auth.getUser();
    const payload = {
      paused: next,
      paused_at: next ? new Date().toISOString() : null,
      paused_by: next ? userData.user?.email ?? userData.user?.id ?? null : null,
    };
    const { error } = await supabase
      .from("app_settings")
      .upsert({ key: KEY, value: payload as any, updated_at: new Date().toISOString() });
    if (error) throw error;
    setPaused(next);
    setPausedAt(payload.paused_at);
    setPausedBy(payload.paused_by);
  }, []);

  return { paused, loading, pausedAt, pausedBy, start: () => setPausedState(false), stop: () => setPausedState(true) };
}
