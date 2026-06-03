/**
 * Saúde da fila de notificações para o Monitor (Central de Alertas).
 *
 * Centraliza:
 *  - status de conexão do canal Realtime
 *  - contagem por status (pendente, falha, enviado)
 *  - detecção simples de "fila travada" (itens pendentes envelhecendo)
 */

import { useEffect, useMemo, useState } from "react";
import { notificationsService, type DeliveryQueueItem } from "@/services/notifications.service";
import { useRealtimeChannel, type RealtimeStatus } from "@/features/notifications/use-realtime-channel";
import { handleError } from "@/lib/errors";

const STALE_THRESHOLD_MS = 5 * 60 * 1000; // 5 minutos

export interface QueueHealth {
  realtime: RealtimeStatus;
  paused: boolean;
  pending: number;
  failed: number;
  sent: number;
  stalledCount: number;
  /** Resumo legível para exibir em badge. */
  state: "healthy" | "paused" | "stalled" | "degraded" | "loading";
}

export function useQueueHealth(paused: boolean) {
  const [items, setItems] = useState<DeliveryQueueItem[] | null>(null);

  const reload = async () => {
    const r = await notificationsService.listQueue(200);
    if (r.ok) setItems(r.data);
    else handleError(r.error, { context: "notifications.listQueue", silent: true });
  };

  useEffect(() => {
    reload();
  }, []);

  const { status } = useRealtimeChannel({
    name: "notif-queue-health",
    subscriptions: [
      { table: "notification_delivery_queue", event: "*", onChange: () => reload() },
    ],
  });

  const health = useMemo<QueueHealth>(() => {
    if (!items) {
      return { realtime: status, paused, pending: 0, failed: 0, sent: 0, stalledCount: 0, state: "loading" };
    }
    let pending = 0;
    let failed = 0;
    let sent = 0;
    let stalled = 0;
    const cutoff = Date.now() - STALE_THRESHOLD_MS;
    for (const it of items) {
      const s = (it as any).status as string;
      if (s === "pending" || s === "retrying") {
        pending++;
        const createdAt = it.created_at ? new Date(it.created_at).getTime() : Date.now();
        if (createdAt < cutoff) stalled++;
      } else if (s === "failed") failed++;
      else if (s === "sent") sent++;
    }

    let state: QueueHealth["state"] = "healthy";
    if (paused) state = "paused";
    else if (status === "error") state = "degraded";
    else if (stalled > 0) state = "stalled";

    return { realtime: status, paused, pending, failed, sent, stalledCount: stalled, state };
  }, [items, status, paused]);

  return health;
}
