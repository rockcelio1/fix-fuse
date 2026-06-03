/**
 * Hook genérico para inscrição em canais Realtime do Supabase com:
 *  - nome de canal único por montagem (evita colisão em StrictMode)
 *  - cleanup seguro via `removeChannel` no unmount
 *  - status reativo (`connecting` | `subscribed` | `error` | `closed`)
 *
 * Substitui a duplicação que existia em:
 *  - NotificationBell (canal de in_app_notifications)
 *  - use-notification-processing (canal de app_settings)
 *  - admin.notification-monitor (canal da fila)
 */

import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { RealtimeChannel, RealtimePostgresChangesPayload } from "@supabase/supabase-js";
import { createLogger } from "@/lib/logger";

const log = createLogger("realtime");

export type RealtimeStatus = "idle" | "connecting" | "subscribed" | "error" | "closed";

export interface RealtimeSubscription {
  schema?: string;
  table: string;
  event?: "*" | "INSERT" | "UPDATE" | "DELETE";
  filter?: string;
  /** Callback. Recebe o payload bruto do Supabase. */
  onChange: (payload: RealtimePostgresChangesPayload<Record<string, unknown>>) => void;
}

export interface UseRealtimeChannelOptions {
  /** Identificador lógico para debug. */
  name: string;
  /** Lista de eventos a escutar no mesmo canal. */
  subscriptions: RealtimeSubscription[];
  /** Se false, não inscreve (útil para esperar dependências como userId). */
  enabled?: boolean;
}

export function useRealtimeChannel({ name, subscriptions, enabled = true }: UseRealtimeChannelOptions) {
  const [status, setStatus] = useState<RealtimeStatus>("idle");
  // Mantém referência estável das subscriptions sem causar reassinatura toda
  // renderização — o consumidor pode passar arrays inline sem se preocupar.
  const subsRef = useRef(subscriptions);
  subsRef.current = subscriptions;

  useEffect(() => {
    if (!enabled) {
      setStatus("idle");
      return;
    }

    const channelName = `${name}-${Math.random().toString(36).slice(2, 10)}`;
    let cancelled = false;
    setStatus("connecting");

    const channel: RealtimeChannel = supabase.channel(channelName);
    for (const sub of subsRef.current) {
      channel.on(
        "postgres_changes" as any,
        {
          event: sub.event ?? "*",
          schema: sub.schema ?? "public",
          table: sub.table,
          ...(sub.filter ? { filter: sub.filter } : {}),
        },
        (payload) => {
          if (cancelled) return;
          try {
            sub.onChange(payload as RealtimePostgresChangesPayload<Record<string, unknown>>);
          } catch (err) {
            log.error(`[${name}] handler error`, err);
          }
        },
      );
    }

    channel.subscribe((s) => {
      if (cancelled) return;
      if (s === "SUBSCRIBED") setStatus("subscribed");
      else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT") setStatus("error");
      else if (s === "CLOSED") setStatus("closed");
    });

    return () => {
      cancelled = true;
      supabase.removeChannel(channel).catch((err) => log.warn(`[${name}] removeChannel`, err));
    };
    // `name` e `enabled` são as únicas dependências reais — subscriptions ficam em ref
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, enabled]);

  return { status };
}
