import { useState, useEffect } from 'react';
import { audioSynth, type SoundType } from '@/lib/audio-synth';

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

  useEffect(() => {
    localStorage.setItem('notification-settings', JSON.stringify(settings));
  }, [settings]);

  const playNotificationSound = (customSound?: string) => {
    if (!settings.enabled && !customSound) return;
    
    const soundTypeToPlay = (customSound || settings.soundType) as SoundType;
    if (soundTypeToPlay === 'none') return;

    console.log("Sistema: Emitindo alerta sonoro sintetizado:", soundTypeToPlay);
    try {
      audioSynth.play(soundTypeToPlay, settings.volume);
    } catch (err) {
      console.error("Erro ao emitir som:", err);
    }
  };

  const updateSettings = (newSettings: Partial<NotificationSettings>) => {
    setSettings(prev => ({ ...prev, ...newSettings }));
  };

  return { settings, updateSettings, playNotificationSound };
}
