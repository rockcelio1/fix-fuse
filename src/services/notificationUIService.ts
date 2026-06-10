import { NotificationType, AnimationStyle } from '../components/ui/SystemNotification';

export interface NotificationPayload {
  id?: string;
  type: NotificationType;
  title?: string;
  message: string;
  duration?: number;
  persistent?: boolean;
  actionLabel?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
  source?: string;
  priority?: 'low' | 'medium' | 'high';
  notification_ui_key?: string;
  animationStyle?: AnimationStyle;
}

type Listener = (notifications: NotificationPayload[]) => void;

class NotificationUIService {
  private notifications: NotificationPayload[] = [];
  private listeners: Listener[] = [];
  private maxVisible = 3;

  private notify() {
    this.listeners.forEach(listener => listener([...this.notifications]));
  }

  subscribe(listener: Listener) {
    this.listeners.push(listener);
    listener([...this.notifications]);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  show(payload: NotificationPayload) {
    const id = payload.id || Math.random().toString(36).substring(2, 9);
    
    // Evitar duplicidade se uma key for fornecida
    if (payload.notification_ui_key) {
      const exists = this.notifications.some(n => n.notification_ui_key === payload.notification_ui_key);
      if (exists) return id;
    }

    const newNotification = { ...payload, id };
    
    // Novas no topo
    this.notifications = [newNotification, ...this.notifications].slice(0, 10);
    
    this.notify();
    return id;
  }

  close(id: string) {
    this.notifications = this.notifications.filter(n => n.id !== id);
    this.notify();
  }

  clearAll() {
    this.notifications = [];
    this.notify();
  }

  // Get only the ones to be rendered (max 3)
  getVisible() {
    return this.notifications.slice(0, this.maxVisible);
  }
}

export const notificationUIService = new NotificationUIService();
