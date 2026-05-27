import { useState, useEffect, useRef } from 'react';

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

  const playNotificationSound = () => {
    if (!settings.enabled || settings.soundType === 'none') return;

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }

    const soundPath = `/sounds/${settings.soundType}.mp3`;
    const audio = new Audio(soundPath);
    audio.volume = settings.volume;
    audioRef.current = audio;
    
    // Força o carregamento
    audio.load();
    
    // Toca o som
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
