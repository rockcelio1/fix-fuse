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
    
    // Tentativa de carregar explicitamente antes de tocar
    audio.load();
    
    audio.play().catch(err => {
      console.warn("Audio play failed, possibly due to browser restriction:", err);
      // Se falhou por interação, tentamos garantir que o usuário interaja primeiro
    });
  };

  const updateSettings = (newSettings: Partial<NotificationSettings>) => {
    setSettings(prev => ({ ...prev, ...newSettings }));
  };

  return { settings, updateSettings, playNotificationSound };
}
