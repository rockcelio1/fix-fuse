import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { useSystemSettings } from '@/hooks/use-system-settings';
import { 
  CheckCircle, 
  AlertCircle, 
  AlertTriangle, 
  Info, 
  Loader2, 
  X,
  History,
  FileText
} from 'lucide-react';
import { cn } from '@/lib/utils';

export type NotificationType = 'success' | 'error' | 'warning' | 'info' | 'loading' | 'critical';
export type AnimationStyle = 'fade' | 'slide' | 'smooth' | 'zoom';

export interface SystemNotificationProps {
  id: string;
  type: NotificationType;
  title?: string;
  message?: string;
  duration?: number;
  persistent?: boolean;
  actionLabel?: string;
  onAction?: () => void;
  onClose: (id: string) => void;
  icon?: React.ReactNode;
  timestamp?: number;
  source?: string;
  priority?: 'low' | 'medium' | 'high';
  animationStyle?: AnimationStyle;
}

const typeConfig = {
  success: {
    bg: 'bg-[#EDF3EC]',
    text: 'text-[#18181B]',
    icon: <CheckCircle className="w-5 h-5 text-green-600" />,
    role: 'status',
  },
  error: {
    bg: 'bg-[#FDEBEC]',
    text: 'text-[#18181B]',
    icon: <AlertCircle className="w-5 h-5 text-red-600" />,
    role: 'alert',
  },
  critical: {
    bg: 'bg-[#FDEBEC]',
    text: 'text-[#18181B]',
    icon: <AlertCircle className="w-5 h-5 text-red-700" />,
    role: 'alert',
  },
  warning: {
    bg: 'bg-[#FBF3DB]',
    text: 'text-[#18181B]',
    icon: <AlertTriangle className="w-5 h-5 text-yellow-600" />,
    role: 'alert',
  },
  info: {
    bg: 'bg-primary/10',
    text: 'text-primary',
    icon: <Info className="w-5 h-5 text-primary" />,
    role: 'status',
  },
  loading: {
    bg: 'bg-[#F9FAFB]',
    text: 'text-[#18181B]',
    icon: <Loader2 className="w-5 h-5 text-[#18181B] animate-spin" />,
    role: 'status',
  },
};

export const SystemNotification: React.FC<SystemNotificationProps> = ({
  id,
  type,
  title,
  message,
  duration = 5000,
  persistent = false,
  actionLabel,
  onAction,
  onClose,
  icon,
  timestamp = Date.now(),
  animationStyle = 'smooth'
}) => {
  const config = typeConfig[type];
  const prefersReducedMotion = useReducedMotion();
  const { notificationSettings } = useSystemSettings();

  useEffect(() => {
    if (!persistent && type !== 'loading') {
      const timer = setTimeout(() => onClose(id), duration);
      return () => clearTimeout(timer);
    }
  }, [id, duration, persistent, type, onClose]);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose(id);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [id, onClose]);

  const anim = useMemo(() => {
    if (prefersReducedMotion) {
      return {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
        transition: { duration: 0.1 * (1 / (notificationSettings.speed_factor || 1)) }
      };
    }

    const transitions = {
      fade: {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
        transition: { duration: 0.1 * (1 / (notificationSettings.speed_factor || 1)) }
      },
      slide: {
        initial: { opacity: 0, y: 15 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0, y: -15 },
        transition: { type: "spring" as const, stiffness: 600 * (notificationSettings.speed_factor || 1), damping: 35 }
      },
      smooth: {
        initial: { opacity: 0, scale: 0.8, y: 5 },
        animate: { opacity: 1, scale: 1, y: 0 },
        exit: { opacity: 0, scale: 0.8, y: -5 },
        transition: { type: "spring" as const, stiffness: 500 * (notificationSettings.speed_factor || 1), damping: 30 }
      },
      zoom: {
        initial: { opacity: 0, scale: 0.5 },
        animate: { opacity: 1, scale: 1 },
        exit: { opacity: 0, scale: 0.5 },
        transition: { type: "spring" as const, stiffness: 700 * (notificationSettings.speed_factor || 1), damping: 35 }
      }
    };
    return transitions[animationStyle] || transitions.smooth;
  }, [animationStyle, prefersReducedMotion]);

  return (
    <motion.div
      layout
      initial={anim.initial}
      animate={anim.animate}
      exit={anim.exit}
      transition={anim.transition}
      className={cn(
        "flex w-full max-w-[400px] overflow-hidden rounded-xl shadow-[0_20px_50px_rgba(0,0,0,0.15)] border border-white/20 backdrop-blur-md",
        notificationSettings.theme_mode === 'high_contrast' ? "bg-black text-white border-2 border-white" : 
        notificationSettings.theme_mode === 'glassmorphism' ? "bg-white/10 text-white border-white/10" : config.bg,
        notificationSettings.theme_mode === 'high_contrast' ? "" : config.text
      )}
      role={config.role}
    >
      <div className="flex w-full p-4 gap-3">
        <div className="shrink-0 pt-0.5">
          {icon || config.icon}
        </div>
        
        <div className="flex-1 flex flex-col gap-1 min-w-0">
          {title && (
            <h4 className="font-semibold text-sm leading-tight truncate">
              {title}
            </h4>
          )}
          <p className="text-sm font-normal leading-normal opacity-90">
            {message}
          </p>
          
          {actionLabel && (
            <button
              onClick={() => {
                onAction?.();
                onClose(id);
              }}
              className="mt-2 text-xs font-semibold text-left underline hover:opacity-80 transition-opacity"
            >
              {actionLabel}
            </button>
          )}
        </div>

        <button
          onClick={() => onClose(id)}
          className="shrink-0 h-6 w-6 flex items-center justify-center rounded-md hover:bg-black/5 transition-colors"
          aria-label="Fechar"
        >
          <X className="w-4 h-4 opacity-50" />
        </button>
      </div>
    </motion.div>
  );
};
