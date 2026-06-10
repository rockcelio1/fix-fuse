import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';

export interface NotificationSettings {
  position: 'center' | 'top' | 'bottom';
  speed_factor: number;
  theme_mode: string;
}

export interface WelcomeSettings {
  title: string;
  description: string;
  icon_name: string;
  duration_ms: number;
  is_enabled: boolean;
}

export const useSystemSettings = () => {
  const [notificationSettings, setNotificationSettings] = useState<NotificationSettings>({
    position: 'center',
    speed_factor: 1.0,
    theme_mode: 'system_palette'
  });
  const [welcomeSettings, setWelcomeSettings] = useState<WelcomeSettings>({
    title: 'Seja bem-vindo!',
    description: 'Estamos à disposição para ajudar no que for necessário.',
    icon_name: 'Sparkles',
    duration_ms: 5000,
    is_enabled: true
  });

  useEffect(() => {
    const fetchSettings = async () => {
      const [notifRes, welcomeRes] = await Promise.all([
        supabase.from('system_notification_settings').select('*').maybeSingle(),
        supabase.from('welcome_message_settings').select('*').maybeSingle()
      ]);

      if (notifRes.data) {
        setNotificationSettings({
          position: (notifRes.data.position as any) || 'center',
          speed_factor: notifRes.data.speed_factor ?? 1.0,
          theme_mode: notifRes.data.theme_mode || 'system_palette'
        });
      }

      if (welcomeRes.data) {
        setWelcomeSettings({
          title: welcomeRes.data.title || 'Seja bem-vindo!',
          description: welcomeRes.data.description || '',
          icon_name: welcomeRes.data.icon_name || 'Sparkles',
          duration_ms: welcomeRes.data.duration_ms ?? 5000,
          is_enabled: welcomeRes.data.is_enabled ?? true
        });
      }
    };

    fetchSettings();
  }, []);

  return { notificationSettings, welcomeSettings };
};
