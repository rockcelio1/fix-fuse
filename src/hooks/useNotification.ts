import { useState, useEffect, useCallback } from 'react';
import { notificationUIService, NotificationPayload } from '@/services/notificationUIService';

export const useNotification = () => {
  const [notifications, setNotifications] = useState<NotificationPayload[]>([]);

  useEffect(() => {
    return notificationUIService.subscribe((all) => {
      setNotifications(all.slice(0, 3));
    });
  }, []);

  const show = useCallback((payload: NotificationPayload) => {
    return notificationUIService.show(payload);
  }, []);

  const close = useCallback((id: string) => {
    notificationUIService.close(id);
  }, []);

  return {
    notifications,
    show,
    close,
  };
};
