import React from 'react';
import { cn } from '@/lib/utils';
import { AnimatePresence, motion } from 'framer-motion';
import { SystemNotification } from '@/components/ui/SystemNotification';
import { useNotification } from '@/hooks/useNotification';
import { useSystemSettings } from '@/hooks/use-system-settings';

export const NotificationPortal: React.FC = () => {
  const { notifications, close } = useNotification();
  const { notificationSettings } = useSystemSettings();

  const isEnabled = import.meta.env.VITE_USE_NEW_NOTIFICATION_UI === 'true';
  if (!isEnabled) return null;

  return (
    <div 
      className={cn(
        "fixed inset-0 pointer-events-none z-[9999] flex p-4",
        notificationSettings.position === 'center' ? "items-center justify-center" : 
        notificationSettings.position === 'top' ? "items-start justify-center pt-10" : "items-end justify-center pb-10"
      )}
      style={{ isolation: 'isolate' }}
    >
      <div className="flex flex-col gap-3 w-full max-w-[90%] sm:max-w-[400px]">
      <AnimatePresence mode="popLayout">
        {notifications.map((n) => (
          <motion.div 
            key={n.id} 
            className="pointer-events-auto"
            initial={{ opacity: 0, scale: 0.5, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.5, y: -20 }}
            transition={{ 
              type: "spring", 
              stiffness: 600, 
              damping: 35,
              mass: 0.8
            }}
          >
            <SystemNotification
              {...n}
              id={n.id!}
              onClose={close}
            />
          </motion.div>
        ))}
      </AnimatePresence>
      </div>
    </div>
  );
};
