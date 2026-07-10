import { useState, useEffect, useMemo, useCallback } from 'react';
import { audioSynth, type SoundType } from '@/lib/audio-synth';
import { useCurrentUser } from '@/hooks/use-current-user';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface NotificationSettings {
  soundType: SoundType;
  volume: number;
  enabled: boolean;
}

// Padrão obrigatório do sistema (sirene policial sempre ativa)
const ENFORCED_DEFAULTS: NotificationSettings = {
  soundType: 'police',
  volume: 0.8,
  enabled: true,
};

export function useNotificationSystem() {
  const { user, role } = useCurrentUser();
  // Apenas técnicos e administradores recebem alerta sonoro.
  // Usuários comuns mantêm apenas a notificação visual (toast/sino).
  const isStaff = role === 'administrador' || role === 'tecnico';
  // Apenas administradores podem alterar tipo de som e volume mínimo do alerta crítico.
  const locked = role !== 'administrador';
  // Preferência individual: qualquer usuário pode silenciar a sirene do próprio sino pelo perfil.
  const userSoundEnabled = (user as any)?.notification_sound_enabled !== false;

  const [settings, setSettings] = useState<NotificationSettings>(() => {
    try {
      const saved = localStorage.getItem('notification-settings');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          // Merge com defaults para evitar NaN/undefined em campos novos
          const merged: NotificationSettings = {
            soundType: (parsed.soundType as SoundType) || ENFORCED_DEFAULTS.soundType,
            volume: typeof parsed.volume === 'number' && !Number.isNaN(parsed.volume)
              ? Math.min(1, Math.max(0, parsed.volume))
              : ENFORCED_DEFAULTS.volume,
            enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : ENFORCED_DEFAULTS.enabled,
          };
          return merged;
        }
      }
    } catch (err) {
      console.error("Erro ao carregar configurações de notificação:", err);
    }
    return { ...ENFORCED_DEFAULTS };
  });

  // Garante que usuários não-admin sempre operem com alerta crítico forçado,
  // mas respeita a preferência individual de som (notification_sound_enabled)
  // e bloqueia totalmente o som para usuários finais (somente staff).
  const effectiveSettings = useMemo<NotificationSettings>(() => {
    if (!isStaff) {
      return { soundType: 'none', volume: 0, enabled: false };
    }
    if (locked) {
      return {
        soundType: 'police',
        volume: Math.max(settings.volume ?? 0.8, 0.6),
        enabled: userSoundEnabled,
      };
    }
    return { ...settings, enabled: settings.enabled && userSoundEnabled };
  }, [isStaff, locked, settings, userSoundEnabled]);


  useEffect(() => {
    localStorage.setItem('notification-settings', JSON.stringify(effectiveSettings));
  }, [effectiveSettings]);

  const playNotificationSound = (customSound?: string, continuous: boolean = false) => {
    // Bloqueio absoluto para usuários finais: sem som, só notificação visual.
    if (!isStaff) return;
    if (!effectiveSettings.enabled && !customSound) return;

    const soundTypeToPlay = (customSound || effectiveSettings.soundType) as SoundType;
    if (soundTypeToPlay === 'none') return;

    console.log("Sistema: Emitindo alerta sonoro sintetizado:", soundTypeToPlay, continuous ? "(contínuo)" : "(único)");
    try {
      audioSynth.play(soundTypeToPlay, effectiveSettings.volume, continuous);
    } catch (err) {
      console.error("Erro ao emitir som:", err);
    }
  };


  const stopAllSounds = () => {
    console.log("Sistema: Parando todos os alertas sonoros");
    audioSynth.stopAll();
  };

  const updateSettings = (newSettings: Partial<NotificationSettings>) => {
    if (locked) {
      // Bloqueio de política: usuários comuns não podem desabilitar alertas críticos
      console.warn("Alteração ignorada: alertas críticos são obrigatórios para este perfil.");
      return;
    }
    setSettings(prev => ({ ...prev, ...newSettings }));
  };

  const setSoundEnabled = useCallback(async (enabled: boolean) => {
    if (!user?.id) return;
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ notification_sound_enabled: enabled } as any)
        .eq('id', user.id);
      if (error) throw error;
      if (!enabled) audioSynth.stopAll();

      // Auditoria: registra a mudança da preferência de som para rastreabilidade no backend.
      try {
        await supabase.from('user_audit_logs').insert({
          user_id: user.id,
          created_by: user.id,
          action: enabled ? 'notification_sound_enabled' : 'notification_sound_disabled',
          description: enabled
            ? 'Usuário ativou o som de notificação do chamado.'
            : 'Usuário desativou o som de notificação do chamado.',
        } as any);
      } catch (auditErr) {
        console.warn('Falha ao registrar auditoria de preferência de som:', auditErr);
      }

      toast.success(enabled ? 'Som de notificação ativado.' : 'Som de notificação silenciado.');
      // O hook useCurrentUser reflete na próxima sessão; força refresh leve aqui:
      setTimeout(() => window.dispatchEvent(new Event('profile:refresh')), 100);
    } catch (err: any) {
      console.error('Erro ao salvar preferência de som:', err);
      toast.error('Não foi possível salvar a preferência de som.');
    }
  }, [user?.id]);

  return {
    settings: effectiveSettings,
    updateSettings,
    playNotificationSound,
    stopAllSounds,
    locked,
    soundEnabled: userSoundEnabled,
    setSoundEnabled,
  };
}
