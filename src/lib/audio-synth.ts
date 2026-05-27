
export type SoundType = 'police' | 'ambulance' | 'notification' | 'none';

class AudioSynth {
  private context: AudioContext | null = null;

  private getContext() {
    if (!this.context) {
      this.context = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    return this.context;
  }

  async playPoliceSiren(volume: number = 0.5) {
    const ctx = this.getContext();
    if (ctx.state === 'suspended') await ctx.resume();

    const duration = 2.0;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'square';
    
    // Police siren effect (alternating frequencies)
    const now = ctx.currentTime;
    osc.frequency.setValueAtTime(440, now);
    for (let i = 0; i < duration * 2; i++) {
      osc.frequency.setValueAtTime(i % 2 === 0 ? 600 : 900, now + i * 0.5);
    }

    gain.gain.setValueAtTime(volume * 0.2, now); // Square waves are loud
    gain.gain.exponentialRampToValueAtTime(0.01, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    console.log("AudioSynth: Iniciando sirene de polícia");
    osc.start();
    osc.stop(now + duration);
  }

  async playAmbulanceSiren(volume: number = 0.5) {
    const ctx = this.getContext();
    if (ctx.state === 'suspended') await ctx.resume();

    const duration = 2.0;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    
    // Ambulance siren effect (sliding frequencies)
    const now = ctx.currentTime;
    for (let i = 0; i < duration; i++) {
      osc.frequency.setValueAtTime(400, now + i);
      osc.frequency.exponentialRampToValueAtTime(800, now + i + 0.5);
      osc.frequency.exponentialRampToValueAtTime(400, now + i + 1.0);
    }

    gain.gain.setValueAtTime(volume * 0.5, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start();
    osc.stop(now + duration);
  }

  async playNotificationBeep(volume: number = 0.5) {
    const ctx = this.getContext();
    if (ctx.state === 'suspended') await ctx.resume();

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(440, now + 0.2);

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start();
    osc.stop(now + 0.3);
  }

  play(type: SoundType, volume: number = 0.5) {
    switch (type) {
      case 'police':
        this.playPoliceSiren(volume);
        break;
      case 'ambulance':
        this.playAmbulanceSiren(volume);
        break;
      case 'notification':
        this.playNotificationBeep(volume);
        break;
      default:
        break;
    }
  }
}

export const audioSynth = new AudioSynth();
