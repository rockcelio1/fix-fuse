import { useState, useEffect, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';

type SoundType = 'police' | 'ambulance' | 'notification' | 'none';

interface NotificationSettings {
  soundType: SoundType;
  volume: number;
  enabled: boolean;
}

export function useNotificationSystem() {
  const [settings, setSettings] = useState<NotificationSettings>(() => {
    const saved = localStorage.getItem('notification-settings');
    return saved ? JSON.parse(saved) : { soundType: 'police', volume: 0.5, enabled: true };
  });

  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    localStorage.setItem('notification-settings', JSON.stringify(settings));
  }, [settings]);

  const playNotificationSound = (customSound?: string) => {
    if (!settings.enabled && !customSound) return;
    
    const soundTypeToPlay = customSound || settings.soundType;
    if (soundTypeToPlay === 'none') return;

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }

    // Handle both preset keys and direct paths
    const soundPath = soundTypeToPlay.startsWith('/') 
      ? soundTypeToPlay 
      : `/sounds/${soundTypeToPlay}.mp3`;
      
    console.log("Tentando reproduzir som:", soundPath);
    const audio = new Audio(soundPath);
    audio.volume = settings.volume;
    audioRef.current = audio;
    
    audio.load();
    const playPromise = audio.play();
    if (playPromise !== undefined) {
      playPromise.catch(err => {
        console.warn("Reprodução automática bloqueada pelo navegador. O usuário precisa interagir com a página primeiro.", err);
      });
    }
  };

  const updateSettings = (newSettings: Partial<NotificationSettings>) => {
    setSettings(prev => ({ ...prev, ...newSettings }));
  };

  return { settings, updateSettings, playNotificationSound };
}
