
export type SoundType = 'police' | 'ambulance' | 'notification' | 'none';

class AudioSynth {
  private context: AudioContext | null = null;
  private activeOscillators: { osc: OscillatorNode; gain: GainNode }[] = [];
  private loopInterval: any = null;

  private getContext() {
    if (!this.context) {
      this.context = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    return this.context;
  }

  stopAll() {
    if (this.loopInterval) {
      clearInterval(this.loopInterval);
      this.loopInterval = null;
    }
    this.activeOscillators.forEach(({ osc, gain }) => {
      try {
        osc.stop();
        osc.disconnect();
        gain.disconnect();
      } catch (e) {
        // Already stopped
      }
    });
    this.activeOscillators = [];
  }

  async playPoliceSiren(volume: number = 0.5, continuous: boolean = false) {
    const ctx = this.getContext();
    if (ctx.state === 'suspended') await ctx.resume();

    const playCycle = () => {
      const duration = 1.0;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'square';
      const now = ctx.currentTime;
      
      // Alternating high-low
      osc.frequency.setValueAtTime(600, now);
      osc.frequency.setValueAtTime(900, now + 0.5);

      gain.gain.setValueAtTime(volume * 0.1, now);
      gain.gain.setValueAtTime(volume * 0.1, now + 0.9);
      gain.gain.linearRampToValueAtTime(0, now + 1.0);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(now + 1.0);
      
      const item = { osc, gain };
      this.activeOscillators.push(item);
      setTimeout(() => {
        this.activeOscillators = this.activeOscillators.filter(i => i !== item);
      }, 1100);
    };

    if (continuous) {
      this.stopAll();
      playCycle();
      this.loopInterval = setInterval(playCycle, 1000);
    } else {
      playCycle();
    }
  }

  async playAmbulanceSiren(volume: number = 0.5, continuous: boolean = false) {
    const ctx = this.getContext();
    if (ctx.state === 'suspended') await ctx.resume();

    const playCycle = () => {
      const duration = 2.0;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      const now = ctx.currentTime;
      
      osc.frequency.setValueAtTime(400, now);
      osc.frequency.exponentialRampToValueAtTime(800, now + 1.0);
      osc.frequency.exponentialRampToValueAtTime(400, now + 2.0);

      gain.gain.setValueAtTime(volume * 0.3, now);
      gain.gain.setValueAtTime(volume * 0.3, now + 1.8);
      gain.gain.linearRampToValueAtTime(0, now + 2.0);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(now + 2.0);
      
      const item = { osc, gain };
      this.activeOscillators.push(item);
      setTimeout(() => {
        this.activeOscillators = this.activeOscillators.filter(i => i !== item);
      }, 2100);
    };

    if (continuous) {
      this.stopAll();
      playCycle();
      this.loopInterval = setInterval(playCycle, 2000);
    } else {
      playCycle();
    }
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

  play(type: SoundType, volume: number = 0.5, continuous: boolean = false) {
    switch (type) {
      case 'police':
        this.playPoliceSiren(volume, continuous);
        break;
      case 'ambulance':
        this.playAmbulanceSiren(volume, continuous);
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
