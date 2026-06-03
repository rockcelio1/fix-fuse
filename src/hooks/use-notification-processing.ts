/**
 * Re-exporta o hook consolidado em `src/features/notifications/`.
 *
 * Mantido como shim para preservar imports existentes
 * (`@/hooks/use-notification-processing`) enquanto a base migra
 * para `@/features/notifications`. Toda a lógica vive agora em
 * `notificationsService` + `useRealtimeChannel`.
 */

export { useNotificationProcessing } from "@/features/notifications/use-notification-processing";
