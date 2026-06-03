/**
 * Hook global para pausar/retomar TODO o processamento de notificações.
 * Reescrito sobre `notificationsService` + `useRealtimeChannel` (Fase 4).
 *
 * Mantém a API pública do hook antigo (`src/hooks/use-notification-processing.ts`)
 * para que os consumidores possam migrar sem alteração de assinatura.
 */

import { useCallback, useEffect, useState } from "react";
import { notificationsService, type ProcessingState } from "@/services/notifications.service";
import { useRealtimeChannel } from "@/features/notifications/use-realtime-channel";
import { handleError } from "@/lib/errors";

export function useNotificationProcessing() {
  const [state, setState] = useState<ProcessingState>({ paused: false, pausedAt: null, pausedBy: null });
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const next = await notificationsService.getProcessingState();
      setState(next);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Canal único, recriado de forma segura no StrictMode.
  useRealtimeChannel({
    name: "notif-processing-cfg",
    subscriptions: [
      {
        table: "app_settings",
        event: "*",
        filter: `key=eq.${notificationsService.PROCESSING_KEY}`,
        onChange: () => load(),
      },
    ],
  });

  const apply = useCallback(async (next: boolean) => {
    try {
      const updated = await notificationsService.setProcessingState(next);
      setState(updated);
    } catch (err) {
      handleError(err, { context: "notifications.setProcessingState" });
      throw err;
    }
  }, []);

  return {
    paused: state.paused,
    pausedAt: state.pausedAt,
    pausedBy: state.pausedBy,
    loading,
    start: () => apply(false),
    stop: () => apply(true),
  };
}
