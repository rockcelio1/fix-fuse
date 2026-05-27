import { useState, useEffect } from 'react';
import { audioSynth, type SoundType } from '@/lib/audio-synth';

interface NotificationSettings {
  soundType: SoundType;
  volume: number;
  enabled: boolean;
}

export function useNotificationSystem() {
  const [settings, setSettings] = useState<NotificationSettings>(() => {
    try {
      const saved = localStorage.getItem('notification-settings');
      if (saved) {
        const parsed = JSON.parse(saved);
        // Validar se os campos básicos existem para evitar crashes após atualizações
        if (parsed && typeof parsed === 'object' && 'enabled' in parsed) {
          return parsed;
        }
      }
    } catch (err) {
      console.error("Erro ao carregar configurações de notificação:", err);
    }
    return { soundType: 'police', volume: 0.5, enabled: true };
  });

  useEffect(() => {
    localStorage.setItem('notification-settings', JSON.stringify(settings));
  }, [settings]);

  const playNotificationSound = (customSound?: string, continuous: boolean = false) => {
    if (!settings.enabled && !customSound) return;
    
    const soundTypeToPlay = (customSound || settings.soundType) as SoundType;
    if (soundTypeToPlay === 'none') return;

    console.log("Sistema: Emitindo alerta sonoro sintetizado:", soundTypeToPlay, continuous ? "(contínuo)" : "(único)");
    try {
      audioSynth.play(soundTypeToPlay, settings.volume, continuous);
    } catch (err) {
      console.error("Erro ao emitir som:", err);
    }
  };

  const stopAllSounds = () => {
    console.log("Sistema: Parando todos os alertas sonoros");
    audioSynth.stopAll();
  };

  const updateSettings = (newSettings: Partial<NotificationSettings>) => {
    setSettings(prev => ({ ...prev, ...newSettings }));
  };

  return { settings, updateSettings, playNotificationSound, stopAllSounds };
}
