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
    
    audio.play().catch(err => console.error("Error playing sound:", err));
  };

  const updateSettings = (newSettings: Partial<NotificationSettings>) => {
    setSettings(prev => ({ ...prev, ...newSettings }));
  };

  return { settings, updateSettings, playNotificationSound };
}
