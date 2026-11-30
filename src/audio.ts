/** Tiny synthesized cues. The sprite library has no audio; these are placeholders. */

export class AudioBus {
  private ctx: AudioContext | null = null;
  private drone: OscillatorNode[] = [];

  unlock(): void {
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctx();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  private env(duration: number, gain: number, freq: number, type: OscillatorType, slide = 0): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + duration);
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  private noise(duration: number, gain: number, hp = 400): void {
    const ctx = this.ctx;
    if (!ctx) return;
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
    amp.connect(ctx.destination);
    src.start(t);
    src.stop(t + duration + 0.02);
  }

  swing(): void {
    this.noise(0.09, 0.08, 900);
    this.env(0.08, 0.04, 520, 'square', -300);
  }

  spin(): void {
    this.noise(0.16, 0.1, 600);
    this.env(0.18, 0.05, 280, 'sawtooth', 220);
  }

  hit(): void {
    this.noise(0.07, 0.12, 200);
    this.env(0.09, 0.07, 180 + Math.random() * 40, 'square', -80);
  }

  hurt(): void {
    this.env(0.16, 0.08, 140, 'sawtooth', -90);
  }

  dodge(): void {
    this.noise(0.1, 0.05, 500);
  }

  push(): void {
    this.noise(0.12, 0.06, 120);
  }

  key(): void {
    this.env(0.12, 0.06, 660, 'square');
    this.env(0.16, 0.05, 880, 'square');
  }

  door(): void {
    this.env(0.3, 0.06, 110, 'triangle', 40);
    this.noise(0.2, 0.05, 80);
  }

  roar(): void {
    this.env(0.4, 0.07, 70, 'sawtooth', -30);
  }

  die(): void {
    this.env(0.35, 0.08, 200, 'sawtooth', -160);
  }

  win(): void {
    this.env(0.2, 0.06, 523, 'triangle');
    this.env(0.28, 0.05, 659, 'triangle');
    this.env(0.4, 0.05, 784, 'triangle');
  }

  startDrone(): void {
    const ctx = this.ctx;
    if (!ctx || this.drone.length) return;
    for (const freq of [98, 146]) {
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      amp.gain.value = 0.012;
      osc.connect(amp);
      amp.connect(ctx.destination);
      osc.start();
      this.drone.push(osc);
    }
  }
}
