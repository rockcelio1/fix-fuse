import { audioSynth } from "@/lib/audio-synth";

/**
 * Wrapper para notificações do navegador.
 *
 * Comportamento padrão:
 * - A notificação permanece visível até que o usuário a feche (`requireInteraction: true`).
 * - Toca o som padrão do sistema ("notification") ao exibir.
 */
export const browserNotifications = {
  async requestPermission() {
    if (!("Notification" in window)) {
      console.warn("Este navegador não suporta notificações desktop");
      return false;
    }

    if (Notification.permission === "granted") {
      return true;
    }

    if (Notification.permission !== "denied") {
      const permission = await Notification.requestPermission();
      return permission === "granted";
    }

    return false;
  },

  playDefaultSound() {
    try {
      audioSynth.play("notification", 0.6);
    } catch (e) {
      console.warn("[browserNotifications] falha ao tocar som:", e);
    }
  },

  async notify(
    title: string,
    body: string,
    icon?: string,
    options?: { silent?: boolean; tag?: string }
  ) {
    const hasPermission = await this.requestPermission();

    if (!options?.silent) {
      this.playDefaultSound();
    }

    if (hasPermission) {
      const notification = new Notification(title, {
        body,
        icon: icon || "/favicon.ico",
        badge: "/favicon.ico",
        // Mantém a notificação até o usuário fechá-la manualmente.
        requireInteraction: true,
        tag: options?.tag,
        silent: options?.silent ?? false,
      });
      return notification;
    }
    return null;
  },
};
