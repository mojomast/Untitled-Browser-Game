/** Procedural Web Audio synth cues with mute toggle and dynamic combat feedback. */

export class AudioBus {
  private ctx: AudioContext | null = null;
  private drone: OscillatorNode[] = [];
  private masterGain: GainNode | null = null;
  muted = false;
  volume = 0.85;

  unlock(): void {
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyGain();
  }

  /** Linear master volume, 0–1. Mute still forces silence. */
  setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    this.applyGain();
  }

  private applyGain(): void {
    if (this.masterGain) this.masterGain.gain.value = this.muted ? 0 : this.volume;
  }

  private env(duration: number, gain: number, freq: number, type: OscillatorType, slide = 0, delay = 0): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || this.muted) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + duration);
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(amp);
    amp.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  private noise(duration: number, gain: number, hp = 400): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || this.muted) return;
    const t = ctx.currentTime;
    const count = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, count, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < count; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = hp;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(filter);
    filter.connect(amp);
    amp.connect(this.masterGain);
    src.start(t);
    src.stop(t + duration + 0.02);
  }

  swing(heavy = false): void {
    this.noise(heavy ? 0.13 : 0.085, heavy ? 0.1 : 0.075, heavy ? 550 : 920);
    this.env(heavy ? 0.11 : 0.075, 0.045, heavy ? 340 : 540, 'square', heavy ? -190 : -300);
  }

  spin(): void {
    this.noise(0.16, 0.1, 600);
    this.env(0.18, 0.055, 290, 'sawtooth', 240);
  }

  javelin(): void {
    this.noise(0.1, 0.06, 1600);
    this.env(0.14, 0.06, 980, 'triangle', -420);
    this.env(0.1, 0.04, 1420, 'sine', 220);
  }

  deflect(): void {
    this.env(0.14, 0.09, 1180, 'triangle', 480);
    this.env(0.18, 0.06, 1760, 'sine', -240, 0.03);
  }

  hit(): void {
    this.noise(0.065, 0.11, 220);
    this.env(0.085, 0.07, 185 + Math.random() * 45, 'square', -80);
  }

  crit(): void {
    this.noise(0.08, 0.13, 450);
    this.env(0.12, 0.085, 680, 'triangle', 320);
    this.env(0.16, 0.06, 1020, 'sine', 180, 0.025);
  }

  shatter(): void {
    this.noise(0.16, 0.14, 1200);
    this.env(0.18, 0.09, 880, 'sawtooth', -520);
    this.env(0.22, 0.07, 1320, 'triangle', -680, 0.03);
  }

  bolt(): void {
    this.noise(0.09, 0.08, 2100);
    this.env(0.1, 0.065, 1100, 'sawtooth', -720);
  }

  hurt(): void {
    this.env(0.16, 0.085, 140, 'sawtooth', -90);
  }

  shieldBlock(): void {
    this.env(0.14, 0.08, 520, 'triangle', 260);
    this.env(0.18, 0.06, 780, 'sine', -120, 0.03);
  }

  dodge(): void {
    this.noise(0.095, 0.055, 540);
  }

  perfectDodge(): void {
    this.env(0.16, 0.075, 740, 'sine', 420);
    this.env(0.18, 0.055, 1110, 'triangle', 220, 0.04);
  }

  push(): void {
    this.noise(0.12, 0.06, 120);
  }

  key(): void {
    this.env(0.12, 0.065, 660, 'square');
    this.env(0.16, 0.055, 880, 'square', 0, 0.07);
  }

  relic(): void {
    this.env(0.14, 0.065, 523, 'triangle');
    this.env(0.16, 0.06, 659, 'triangle', 0, 0.07);
    this.env(0.24, 0.065, 784, 'triangle', 0, 0.14);
    this.env(0.32, 0.06, 1046, 'sine', 0, 0.21);
  }

  heal(): void {
    this.env(0.16, 0.06, 440, 'sine', 220);
    this.env(0.22, 0.05, 660, 'sine', 220, 0.07);
  }

  door(): void {
    this.env(0.3, 0.06, 110, 'triangle', 40);
    this.noise(0.2, 0.05, 80);
  }

  riposte(): void {
    this.noise(0.12, 0.12, 700);
    this.env(0.16, 0.08, 420, 'triangle', 380);
    this.env(0.22, 0.06, 880, 'sine', 220, 0.04);
  }

  roar(): void {
    this.env(0.45, 0.08, 72, 'sawtooth', -32);
    this.env(0.35, 0.05, 112, 'square', -45, 0.05);
  }

  die(): void {
    this.env(0.35, 0.08, 200, 'sawtooth', -160);
  }

  win(): void {
    this.env(0.2, 0.065, 523, 'triangle');
    this.env(0.24, 0.06, 659, 'triangle', 0, 0.11);
    this.env(0.28, 0.06, 784, 'triangle', 0, 0.22);
    this.env(0.45, 0.07, 1046, 'triangle', 0, 0.34);
  }

  startDrone(): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || this.drone.length) return;
    for (const freq of [98, 146.8]) {
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      amp.gain.value = 0.011;
      osc.connect(amp);
      amp.connect(this.masterGain);
      osc.start();
      this.drone.push(osc);
    }
  }
}
