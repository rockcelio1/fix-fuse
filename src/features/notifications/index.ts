/**
 * Barrel da feature de notificações.
 *
 * Reúne hooks e serviços para consumo simplificado:
 *
 *   import {
 *     useNotificationProcessing,
 *     useQueueHealth,
 *     useRealtimeChannel,
 *     notificationsService,
 *   } from "@/features/notifications";
 */

export { useRealtimeChannel } from "./use-realtime-channel";
export type { RealtimeStatus, RealtimeSubscription } from "./use-realtime-channel";

export { useNotificationProcessing } from "./use-notification-processing";
export { useQueueHealth, type QueueHealth } from "./use-queue-health";

export {
  notificationsService,
  type InAppNotification,
  type AdminNotification,
  type DeliveryQueueItem,
  type ProcessingState,
} from "@/services/notifications.service";
