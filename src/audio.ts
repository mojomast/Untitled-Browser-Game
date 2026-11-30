/**
 * Placeholder Web Audio cues. No sample files. The context stays locked until
 * the first key or click, which is what browsers allow.
 */
export class AudioBus {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private droneStarted = false;

  unlock(): void {
    if (!this.ctx) {
      const ctx = new AudioContext();
      const master = ctx.createGain();
      master.gain.value = 0.2;
      master.connect(ctx.destination);
      this.ctx = ctx;
      this.master = master;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    if (!this.droneStarted) this.startDrone();
  }

  private startDrone(): void {
    if (!this.ctx || !this.master) return;
    this.droneStarted = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 240;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.045;
    filter.connect(gain);
    gain.connect(this.master);
    for (const [freq, type] of [[55, 'sine'], [82.4, 'triangle'], [110, 'sine']] as const) {
      const osc = this.ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      osc.connect(filter);
      osc.start();
    }
  }

  swing(): void {
    this.noise(0.07, 0.12, 900);
    this.tone(240, 0.08, 'triangle', 0.04, 140);
  }

  spark(): void {
    this.tone(680, 0.09, 'sine', 0.05, 320);
    this.noise(0.06, 0.06, 1200);
  }

  hit(): void {
    this.noise(0.09, 0.2, 400);
    this.tone(180, 0.1, 'square', 0.05, 70);
  }

  block(): void {
    this.tone(520, 0.07, 'square', 0.05, 220);
    this.tone(190, 0.12, 'triangle', 0.04, 90);
  }

  hurt(): void {
    this.tone(160, 0.16, 'sawtooth', 0.06, 60);
  }

  dodge(): void {
    this.noise(0.12, 0.1, 600);
  }

  ignite(): void {
    this.tone(330, 0.18, 'triangle', 0.06, 520);
    this.tone(495, 0.22, 'sine', 0.04, 660);
  }

  gate(): void {
    this.tone(70, 0.5, 'sawtooth', 0.07, 40);
    this.noise(0.35, 0.08, 120);
  }

  telegraph(): void {
    this.tone(140, 0.16, 'sine', 0.04, 90);
  }

  roar(): void {
    this.tone(90, 0.45, 'sawtooth', 0.07, 50);
    this.noise(0.3, 0.06, 200);
  }

  death(): void {
    this.tone(110, 0.6, 'triangle', 0.07, 40);
  }

  win(): void {
    this.tone(330, 0.2, 'sine', 0.05, 330);
    window.setTimeout(() => this.tone(415, 0.22, 'sine', 0.05, 415), 160);
    window.setTimeout(() => this.tone(495, 0.4, 'sine', 0.06, 660), 320);
  }

  step(): void {
    this.noise(0.04, 0.035, 200);
  }

  private tone(freq: number, dur: number, type: OscillatorType, gain: number, freq2: number): void {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const spread = 0.96 + Math.random() * 0.08;
    osc.type = type;
    osc.frequency.setValueAtTime(freq * spread, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq2 * spread), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private noise(dur: number, gain: number, hp: number): void {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const length = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = hp;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.02);
  }
}
