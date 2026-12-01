import type { MoodId } from '../render/moods';

/** Synthesized garden audio bus: mood-aware ambient pad + crisp combat & charm foley. */
export class AudioBus {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private padOscs: OscillatorNode[] = [];
  private started = false;
  /** 0–1. 0.7 restores the original 0.34 master gain. */
  private volume = 0.7;

  setVolume(volume: number): void {
    this.volume = Math.min(1, Math.max(0, volume));
    if (this.master) this.master.gain.value = 0.48 * this.volume;
  }

  unlock(): void {
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return;
    if (!this.ctx) {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.48 * this.volume;
      this.master.connect(this.ctx.destination);
      const n = Math.floor(this.ctx.sampleRate * 0.3);
      this.noise = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    if (!this.started) {
      this.started = true;
      this.startPad();
    }
  }

  private startPad(): void {
    if (!this.ctx || !this.master) return;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.036;
    gain.connect(this.master);
    const notes: [number, OscillatorType][] = [
      [196, 'sine'],
      [246.94, 'sine'],
      [293.66, 'triangle'],
    ];
    for (const [freq, type] of notes) {
      const osc = this.ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.value = 0.35;
      osc.connect(g);
      g.connect(gain);
      osc.start();
      this.padOscs.push(osc);
    }
  }

  setMood(mood: MoodId): void {
    if (!this.ctx || this.padOscs.length < 3) return;
    const chords: Record<MoodId, [number, number, number]> = {
      morning: [196, 246.94, 293.66], // G major warm
      dusk: [174.61, 220, 261.63], // F major golden
      moonlit: [164.81, 196, 246.94], // E minor luminous
      sunshower: [196, 220, 293.66], // G sus2 airy
    };
    const c = chords[mood];
    const t = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      this.padOscs[i].frequency.setTargetAtTime(c[i], t, 0.6);
    }
  }

  private tone(freq: number, dur: number, type: OscillatorType, gain: number, slide = 1, delay = 0): void {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    const wobble = freq * (1 + (Math.random() - 0.5) * 0.06);
    osc.frequency.setValueAtTime(wobble, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, wobble * slide), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  private puff(dur: number, gain: number, freq = 1100): void {
    if (!this.ctx || !this.master || !this.noise) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq + Math.random() * 450;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + dur);
  }

  swing(combo = 0): void {
    this.puff(0.085, 0.11, 950 + combo * 160);
    this.tone(560 + combo * 90, 0.075, 'triangle', 0.05, 0.62);
  }

  dashStrike(): void {
    this.puff(0.11, 0.14, 1500);
    this.tone(760, 0.1, 'triangle', 0.065, 1.35);
  }

  hit(heavy = false): void {
    this.tone(heavy ? 190 : 250, heavy ? 0.12 : 0.085, 'square', heavy ? 0.075 : 0.055, 0.48);
    this.tone(heavy ? 480 : 560, 0.065, 'triangle', 0.045, 1.45);
  }

  split(): void {
    this.tone(480, 0.1, 'sine', 0.06, 1.6);
    this.tone(720, 0.12, 'sine', 0.04, 1.3, 0.04);
  }

  hurt(): void {
    this.tone(155, 0.2, 'sawtooth', 0.058, 0.44);
  }

  dodge(): void {
    this.puff(0.12, 0.1, 1300);
  }

  block(): void {
    this.tone(860, 0.065, 'square', 0.045, 1.15);
  }

  parry(): void {
    this.tone(1046, 0.14, 'triangle', 0.075, 1.25);
    this.tone(1568, 0.22, 'sine', 0.055, 1.0, 0.03);
  }

  deflect(): void {
    this.tone(920, 0.1, 'sine', 0.06, 1.5);
  }

  frost(): void {
    this.tone(1320, 0.14, 'sine', 0.04, 0.82);
    this.tone(1760, 0.16, 'sine', 0.03, 0.9, 0.04);
  }

  lightning(): void {
    this.puff(0.14, 0.15, 2200);
    this.tone(680, 0.12, 'sawtooth', 0.05, 0.35);
  }

  steam(): void {
    this.puff(0.22, 0.16, 1600);
    this.tone(360, 0.18, 'triangle', 0.07, 1.8);
  }

  shatter(): void {
    this.puff(0.22, 0.15, 700);
    this.tone(180, 0.16, 'square', 0.06, 0.42);
    this.tone(320, 0.12, 'triangle', 0.04, 0.6, 0.05);
  }

  shard(): void {
    this.tone(880, 0.08, 'sine', 0.04, 1.25);
  }

  relic(): void {
    this.tone(587, 0.16, 'sine', 0.055, 1.0);
    this.tone(784, 0.18, 'sine', 0.05, 1.0, 0.08);
    this.tone(1175, 0.28, 'triangle', 0.055, 1.0, 0.16);
  }

  charm(): void {
    this.tone(440, 0.14, 'triangle', 0.05, 1.0);
    this.tone(554, 0.16, 'triangle', 0.05, 1.0, 0.07);
    this.tone(659, 0.24, 'sine', 0.055, 1.0, 0.14);
  }

  synergy(): void {
    this.tone(523, 0.2, 'triangle', 0.06, 1.0);
    this.tone(659, 0.22, 'triangle', 0.055, 1.0, 0.07);
    this.tone(784, 0.26, 'sine', 0.06, 1.0, 0.14);
    this.tone(1046, 0.38, 'sine', 0.06, 1.0, 0.22);
  }

  plate(): void {
    this.tone(330, 0.14, 'sine', 0.065, 0.82);
    this.tone(495, 0.16, 'triangle', 0.04, 1.0, 0.05);
  }

  gate(): void {
    this.tone(220, 0.4, 'triangle', 0.065, 1.85);
  }

  page(): void {
    this.tone(660, 0.14, 'sine', 0.05, 1.25);
    this.tone(880, 0.18, 'sine', 0.035, 1);
  }

  heal(): void {
    this.tone(523, 0.12, 'sine', 0.05, 1);
    this.tone(659, 0.16, 'sine', 0.045, 1, 0.06);
    this.tone(784, 0.24, 'sine', 0.04, 1, 0.12);
  }

  stun(): void {
    this.tone(300, 0.14, 'square', 0.055, 0.55);
    this.tone(510, 0.18, 'sine', 0.04, 0.72, 0.04);
  }

  die(): void {
    this.tone(300, 0.45, 'triangle', 0.07, 0.34);
  }

  win(): void {
    this.tone(392, 0.2, 'sine', 0.055, 1);
    this.tone(494, 0.24, 'sine', 0.05, 1, 0.1);
    this.tone(587, 0.32, 'sine', 0.05, 1, 0.2);
    this.tone(784, 0.45, 'triangle', 0.055, 1, 0.32);
  }

  roar(): void {
    this.tone(86, 0.5, 'sawtooth', 0.058, 0.68);
    this.puff(0.35, 0.09, 600);
  }

  pounce(): void {
    this.puff(0.12, 0.12, 1700);
    this.tone(640, 0.12, 'sine', 0.05, 1.55);
  }

  pounceLand(): void {
    this.puff(0.16, 0.14, 420);
    this.tone(220, 0.14, 'triangle', 0.06, 0.7);
  }

  brazier(): void {
    this.tone(392, 0.16, 'sine', 0.05, 1.1);
    this.tone(523, 0.22, 'triangle', 0.04, 1, 0.06);
  }

  bell(): void {
    this.tone(698, 0.28, 'sine', 0.06, 1);
    this.tone(1046, 0.36, 'sine', 0.035, 1, 0.04);
  }

  quest(): void {
    this.tone(440, 0.16, 'sine', 0.05, 1);
    this.tone(554, 0.18, 'sine', 0.045, 1, 0.08);
    this.tone(659, 0.22, 'triangle', 0.045, 1, 0.16);
    this.tone(880, 0.32, 'sine', 0.04, 1, 0.24);
  }

  ability(): void {
    this.tone(392, 0.12, 'triangle', 0.045, 1);
    this.tone(523, 0.16, 'sine', 0.04, 1, 0.07);
    this.tone(784, 0.28, 'sine', 0.035, 1, 0.14);
  }
}

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}
