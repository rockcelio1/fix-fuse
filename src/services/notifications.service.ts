/**
 * Serviço único para todas as tabelas de notificações:
 *  - `in_app_notifications` (consumida pelo sino)
 *  - `notifications` (registro master de eventos administrativos)
 *  - `notification_delivery_queue` (fila de envio)
 *  - `app_settings.notification_processing_paused` (estado start/stop)
 *
 * Concentra as regras antes espalhadas entre `NotificationBell`,
 * `use-notification-system`, `use-notification-processing` e o monitor.
 */

import { supabase } from "@/integrations/supabase/client";
import { run, runOrThrow } from "@/services/_base";
import type { Database } from "@/integrations/supabase/types";
import type { Result } from "@/lib/types";

export type InAppNotification = Database["public"]["Tables"]["in_app_notifications"]["Row"];
export type AdminNotification = Database["public"]["Tables"]["notifications"]["Row"];
export type DeliveryQueueItem = Database["public"]["Tables"]["notification_delivery_queue"]["Row"];

const PROCESSING_KEY = "notification_processing_paused";

export interface ProcessingState {
  paused: boolean;
  pausedAt: string | null;
  pausedBy: string | null;
}

export const notificationsService = {
  // ---- Sino (in_app) ----

  async listInbox(userId: string, limit = 50): Promise<Result<InAppNotification[]>> {
    return run<InAppNotification[]>(
      supabase
        .from("in_app_notifications")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(limit) as any,
      "notifications.listInbox",
    );
  },

  async countUnread(userId: string): Promise<Result<number>> {
    const r = await run<{ count: number | null }>(
      supabase
        .from("in_app_notifications")
        .select("*", { count: "exact", head: true })
        .eq("user_id", userId)
        .is("read_at", null) as any,
      "notifications.countUnread",
    );
    if (!r.ok) return r;
    return { ok: true, data: (r.data as any)?.count ?? 0 };
  },

  async markAsRead(id: string): Promise<void> {
    await runOrThrow(
      supabase
        .from("in_app_notifications")
        .update({ read_at: new Date().toISOString() })
        .eq("id", id)
        .select()
        .maybeSingle() as any,
      "notifications.markAsRead",
    );
  },

  async markAllRead(userId: string): Promise<void> {
    await runOrThrow(
      supabase
        .from("in_app_notifications")
        .update({ read_at: new Date().toISOString() })
        .eq("user_id", userId)
        .is("read_at", null)
        .select() as any,
      "notifications.markAllRead",
    );
  },

  // ---- Fila de envio ----

  async listQueue(limit = 100): Promise<Result<DeliveryQueueItem[]>> {
    return run<DeliveryQueueItem[]>(
      supabase
        .from("notification_delivery_queue")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(limit) as any,
      "notifications.listQueue",
    );
  },

  // ---- Estado de pausa (app_settings) ----

  async getProcessingState(): Promise<ProcessingState> {
    const { data } = await supabase
      .from("app_settings")
      .select("value")
      .eq("key", PROCESSING_KEY)
      .maybeSingle();
    const v: any = data?.value ?? {};
    return {
      paused: !!v.paused,
      pausedAt: v.paused_at ?? null,
      pausedBy: v.paused_by ?? null,
    };
  },

  async setProcessingState(paused: boolean): Promise<ProcessingState> {
    const { data: userData } = await supabase.auth.getUser();
    const payload: ProcessingState = {
      paused,
      pausedAt: paused ? new Date().toISOString() : null,
      pausedBy: paused ? userData.user?.email ?? userData.user?.id ?? null : null,
    };
    await runOrThrow(
      supabase
        .from("app_settings")
        .upsert({
          key: PROCESSING_KEY,
          value: payload as any,
          updated_at: new Date().toISOString(),
        })
        .select()
        .maybeSingle() as any,
      "notifications.setProcessingState",
    );
    return payload;
  },

  PROCESSING_KEY,
};
