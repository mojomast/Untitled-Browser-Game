/** Tiny WebAudio placeholders. No shipped audio files. Unlocks on the first gesture. */
export class AudioBus {
  private ctx: AudioContext | null = null;
  private padStarted = false;

  unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    if (!this.padStarted) {
      this.padStarted = true;
      this.startPad();
    }
  }

  slash(): void { this.blip(220, 0.07, 'triangle', 0.05); }
  dash(): void { this.sweep(320, 90, 0.16, 'sine', 0.05); }
  hit(): void { this.blip(160, 0.06, 'square', 0.04); }
  hurt(): void { this.blip(90, 0.14, 'sawtooth', 0.05); }
  die(): void { this.sweep(180, 40, 0.4, 'triangle', 0.06); }
  win(): void { this.sweep(220, 660, 0.35, 'sine', 0.05); }
  brazier(): void { this.blip(440, 0.12, 'sine', 0.05); }
  gate(): void { this.sweep(80, 40, 0.28, 'square', 0.04); }
  slam(): void { this.blip(50, 0.22, 'sawtooth', 0.07); }
  boon(): void { this.blip(660, 0.1, 'sine', 0.05); }
  roar(): void { this.sweep(140, 60, 0.32, 'sawtooth', 0.05); }

  private startPad(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const g = ctx.createGain();
    g.gain.value = 0.018;
    g.connect(ctx.destination);
    for (const freq of [55, 82.4]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = freq;
      o.connect(g);
      o.start();
    }
  }

  private blip(freq: number, dur: number, type: OscillatorType, gain: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq * (0.97 + Math.random() * 0.06);
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + dur);
  }

  private sweep(from: number, to: number, dur: number, type: OscillatorType, gain: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, to), ctx.currentTime + dur);
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + dur);
  }
}
