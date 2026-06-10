import React from 'react';
import { AnimatePresence } from 'framer-motion';
import { SystemNotification } from '@/components/ui/SystemNotification';
import { useNotification } from '@/hooks/useNotification';

export const NotificationPortal: React.FC = () => {
  const { notifications, close } = useNotification();

  const isEnabled = import.meta.env.VITE_USE_NEW_NOTIFICATION_UI === 'true';
  if (!isEnabled) return null;

  return (
    <div 
      className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-[9999] flex flex-col gap-3 w-full max-w-[90%] sm:max-w-[400px] pointer-events-none"
      style={{ isolation: 'isolate' }}
    >
      <AnimatePresence mode="popLayout">
        {notifications.map((n) => (
          <div key={n.id} className="pointer-events-auto">
            <SystemNotification
              {...n}
              id={n.id!}
              onClose={close}
            />
          </div>
        ))}
      </AnimatePresence>
    </div>
  );
};
