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

  async notify(title: string, body: string, icon?: string) {
    const hasPermission = await this.requestPermission();
    
    if (hasPermission) {
      return new Notification(title, {
        body,
        icon: icon || '/favicon.ico',
        badge: '/favicon.ico',
      });
    }
    return null;
  }
};
