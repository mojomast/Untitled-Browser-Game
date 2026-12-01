import { duckGain, gainToDb, IntensityTracker, layerGains, vary } from './sound/mix';
import type { Intensity } from './sound/mix';
import type { AudioCues } from './ports/audio.ts';
import { barEvents, stepSeconds, themeFor } from './sound/score';
import type { NoteEvent, Theme } from './sound/score';

const LAYERS = ['pad', 'bass', 'perc', 'lead'] as const;
const MAX_SFX_VOICES = 24;
const LOOKAHEAD_SECONDS = 0.12;
const SCHEDULER_MS = 25;

type Layer = (typeof LAYERS)[number];
type BusKind = 'sfx' | 'ui';
type ScheduledSource = OscillatorNode | AudioBufferSourceNode;
type StingerKind = 'clear' | 'secret' | 'grant' | 'boss' | 'death';

type SfxVoice = {
  source: ScheduledSource;
  nodes: AudioNode[];
};

type MusicChain = {
  theme: Theme;
  output: GainNode;
  layers: Record<Layer, GainNode>;
  leadSend: GainNode;
  nodes: AudioNode[];
};

type RetiringChain = {
  chain: MusicChain;
  end: number;
};

const STINGERS: Record<StingerKind, readonly number[]> = {
  clear: [60, 64, 67, 72],
  secret: [67, 70, 74, 79],
  grant: [55, 60, 64, 67, 72],
  boss: [38, 41, 42, 49],
  death: [48, 45, 41, 36],
};

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function midiToFrequency(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

export class AudioBus implements AudioCues {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private uiBus: GainNode | null = null;
  private musicDuck: GainNode | null = null;
  private pauseFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private activeChain: MusicChain | null = null;
  private retiringChains: RetiringChain[] = [];
  private currentTheme: Theme = themeFor('courtyard');
  private pendingTheme: Theme | null = null;
  private currentBarEvents: NoteEvent[] = [];
  private readonly intensity = new IntensityTracker();
  private targetIntensity: Intensity = 0;
  private readonly activeSfx = new Set<SfxVoice>();
  private schedulerId: number | null = null;
  private musicStarted = false;
  private nextStepTime = 0;
  private step = 0;
  private bar = 0;
  private readonly scoreSeed = 0x4b1d;
  private musicVolume = 0.72;
  private sfxVolume = 0.9;
  private paused = false;
  muted = false;
  volume = 0.85;

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      let ctx: AudioContext;
      try {
        ctx = new Ctx();
      } catch {
        return;
      }
      this.ctx = ctx;
      this.buildGraph(ctx);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyGain();
  }

  setVolume(volume: number): void {
    this.volume = clamp01(volume);
    this.applyGain();
  }

  setMusicVolume(volume: number): void {
    this.musicVolume = clamp01(volume);
    const ctx = this.ctx;
    if (!ctx || !this.musicBus) return;
    this.musicBus.gain.setTargetAtTime(this.musicVolume, ctx.currentTime, 0.025);
  }

  setSfxVolume(volume: number): void {
    this.sfxVolume = clamp01(volume);
    const ctx = this.ctx;
    if (!ctx) return;
    if (this.sfxBus) this.sfxBus.gain.setTargetAtTime(this.sfxVolume, ctx.currentTime, 0.025);
    if (this.uiBus) this.uiBus.gain.setTargetAtTime(this.sfxVolume, ctx.currentTime, 0.025);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    const ctx = this.ctx;
    if (!ctx || !this.pauseFilter) return;
    const now = ctx.currentTime;
    this.pauseFilter.frequency.cancelScheduledValues(now);
    this.pauseFilter.frequency.setTargetAtTime(paused ? 720 : 18000, now, 0.035);
  }

  setArea(areaId: string): void {
    const next = themeFor(areaId);
    if (!this.musicStarted) {
      this.currentTheme = next;
      this.pendingTheme = null;
      return;
    }
    this.pendingTheme = next.id === this.currentTheme.id ? null : next;
  }

  setIntensity(level: number): void {
    this.targetIntensity = Math.max(0, Math.min(3, Math.round(level))) as Intensity;
  }

  tick(dt: number): void {
    const previous = this.intensity.level;
    const next = this.intensity.update(this.targetIntensity, dt);
    if (next !== previous) this.applyLayerGains();
  }

  stinger(kind: StingerKind): void {
    const notes = STINGERS[kind];
    const dark = kind === 'boss' || kind === 'death';
    this.duck(kind === 'boss' ? 12 : kind === 'death' ? 10 : 6);
    for (let i = 0; i < notes.length; i += 1) {
      this.tone(
        midiToFrequency(notes[i]),
        dark ? 0.42 : 0.26,
        dark ? 0.065 : 0.052,
        dark ? 'sawtooth' : 'triangle',
        dark ? -12 : 0,
        i * (dark ? 0.14 : 0.085),
        'ui',
        0.006,
      );
    }
    if (dark) this.noise(0.38, 0.055, kind === 'boss' ? 420 : 280, 'lowpass', 0, 0.8, 'ui');
  }

  duck(depthDb = 8): void {
    const ctx = this.ctx;
    const param = this.musicDuck?.gain;
    if (!ctx || !param) return;
    const now = ctx.currentTime;
    const attack = 0.02;
    const hold = 0.09;
    const release = 0.6;
    const startValue = Math.max(0.0001, Math.min(1, param.value));
    const depth = Math.max(0, depthDb, -gainToDb(startValue));
    param.cancelScheduledValues(now);
    param.setValueAtTime(startValue, now);
    for (let i = 1; i <= 4; i += 1) {
      const elapsed = (attack * i) / 4;
      param.linearRampToValueAtTime(Math.min(startValue, duckGain(depth, elapsed, attack, hold, release)), now + elapsed);
    }
    const floor = duckGain(depth, attack, attack, hold, release);
    param.setValueAtTime(floor, now + attack + hold);
    for (let i = 1; i <= 12; i += 1) {
      const elapsed = attack + hold + (release * i) / 12;
      param.linearRampToValueAtTime(duckGain(depth, elapsed, attack, hold, release), now + elapsed);
    }
  }

  private buildGraph(ctx: AudioContext): void {
    const music = ctx.createGain();
    const sfx = ctx.createGain();
    const ui = ctx.createGain();
    const duck = ctx.createGain();
    const pause = ctx.createBiquadFilter();
    const highPass = ctx.createBiquadFilter();
    const compressor = ctx.createDynamicsCompressor();
    const makeUp = ctx.createGain();
    const master = ctx.createGain();
    const limiter = ctx.createDynamicsCompressor();
    const softClip = ctx.createWaveShaper();

    music.gain.value = this.musicVolume;
    sfx.gain.value = this.sfxVolume;
    ui.gain.value = this.sfxVolume;
    duck.gain.value = 1;
    pause.type = 'lowpass';
    pause.frequency.value = this.paused ? 720 : 18000;
    pause.Q.value = 0.7;
    highPass.type = 'highpass';
    highPass.frequency.value = 35;
    highPass.Q.value = 0.7;
    compressor.threshold.value = -16;
    compressor.knee.value = 10;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.2;
    makeUp.gain.value = 1.35;
    master.gain.value = this.muted ? 0 : this.volume;
    limiter.threshold.value = -3;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.12;

    const curve = new Float32Array(2048);
    const drive = 1.35;
    for (let i = 0; i < curve.length; i += 1) {
      const x = (i / (curve.length - 1)) * 2 - 1;
      curve[i] = Math.tanh(x * drive) / Math.tanh(drive);
    }
    softClip.curve = curve;
    softClip.oversample = '2x';

    music.connect(duck);
    duck.connect(pause);
    sfx.connect(pause);
    pause.connect(highPass);
    ui.connect(highPass);
    highPass.connect(compressor);
    compressor.connect(makeUp);
    makeUp.connect(master);
    master.connect(limiter);
    limiter.connect(softClip);
    softClip.connect(ctx.destination);

    this.musicBus = music;
    this.sfxBus = sfx;
    this.uiBus = ui;
    this.musicDuck = duck;
    this.pauseFilter = pause;
    this.masterGain = master;

    const frameCount = Math.floor(ctx.sampleRate * 2);
    const noise = ctx.createBuffer(1, frameCount, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = noise;
  }

  private applyGain(): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain) return;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, ctx.currentTime, 0.012);
  }

  private destination(kind: BusKind): GainNode | null {
    return kind === 'ui' ? this.uiBus : this.sfxBus;
  }

  private trackSfx(source: ScheduledSource, nodes: AudioNode[]): void {
    while (this.activeSfx.size >= MAX_SFX_VOICES) {
      const oldest = this.activeSfx.values().next().value as SfxVoice | undefined;
      if (!oldest) break;
      this.releaseSfx(oldest, true);
    }
    const voice: SfxVoice = { source, nodes };
    this.activeSfx.add(voice);
    source.onended = () => this.releaseSfx(voice, false);
  }

  private releaseSfx(voice: SfxVoice, stop: boolean): void {
    this.activeSfx.delete(voice);
    voice.source.onended = null;
    if (stop) {
      try {
        voice.source.stop();
      } catch {
      }
    }
    for (const node of voice.nodes) node.disconnect();
  }

  private autoEnd(source: ScheduledSource, nodes: AudioNode[]): void {
    source.onended = () => {
      source.onended = null;
      for (const node of nodes) node.disconnect();
    };
  }

  private tone(
    baseFrequency: number,
    baseDuration: number,
    baseGain: number,
    type: OscillatorType,
    slide = 0,
    delay = 0,
    bus: BusKind = 'sfx',
    variation = 0.08,
  ): void {
    const ctx = this.ctx;
    const output = this.destination(bus);
    if (!ctx || !output || this.muted || this.sfxVolume <= 0) return;
    const start = ctx.currentTime + Math.max(0, vary(delay, 0.08, Math.random));
    const duration = Math.max(0.025, vary(baseDuration, 0.08, Math.random));
    const frequency = Math.max(25, vary(baseFrequency, variation, Math.random));
    const level = Math.max(0.0001, vary(baseGain, 0.08, Math.random));
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, start);
    if (slide !== 0) {
      const target = Math.max(30, vary(baseFrequency + slide, variation, Math.random));
      osc.frequency.exponentialRampToValueAtTime(target, start + duration);
    }
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.linearRampToValueAtTime(level, start + Math.min(0.012, duration * 0.25));
    amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(amp);
    amp.connect(output);
    this.trackSfx(osc, [osc, amp]);
    osc.start(start);
    osc.stop(start + duration + 0.025);
  }

  private noise(
    baseDuration: number,
    baseGain: number,
    baseFrequency: number,
    filterType: BiquadFilterType = 'bandpass',
    delay = 0,
    q = 0.8,
    bus: BusKind = 'sfx',
  ): void {
    const ctx = this.ctx;
    const output = this.destination(bus);
    const buffer = this.noiseBuffer;
    if (!ctx || !output || !buffer || this.muted || this.sfxVolume <= 0) return;
    const start = ctx.currentTime + Math.max(0, vary(delay, 0.08, Math.random));
    const duration = Math.max(0.02, vary(baseDuration, 0.08, Math.random));
    const level = Math.max(0.0001, vary(baseGain, 0.08, Math.random));
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const amp = ctx.createGain();
    source.buffer = buffer;
    source.loop = true;
    filter.type = filterType;
    filter.frequency.value = Math.max(30, Math.min(18000, vary(baseFrequency, 0.08, Math.random)));
    filter.Q.value = q;
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.linearRampToValueAtTime(level, start + Math.min(0.006, duration * 0.2));
    amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter);
    filter.connect(amp);
    amp.connect(output);
    this.trackSfx(source, [source, filter, amp]);
    source.start(start, Math.random() * buffer.duration);
    source.stop(start + duration + 0.025);
  }

  swing(heavy = false): void {
    if (heavy) this.duck(4.5);
    this.noise(heavy ? 0.15 : 0.09, heavy ? 0.11 : 0.075, heavy ? 650 : 1100, 'bandpass', 0, 0.75);
    this.tone(heavy ? 330 : 540, heavy ? 0.13 : 0.08, heavy ? 0.055 : 0.04, 'square', heavy ? -210 : -320);
    this.noise(0.045, heavy ? 0.05 : 0.032, heavy ? 2800 : 4200, 'highpass', 0.008, 0.7);
    if (heavy) this.tone(82, 0.17, 0.075, 'sine', -34);
  }

  spin(): void {
    this.noise(0.17, 0.095, 760, 'bandpass', 0, 0.65);
    this.tone(290, 0.19, 0.052, 'sawtooth', 250);
    this.noise(0.1, 0.035, 3400, 'highpass', 0.025);
  }

  javelin(): void {
    this.noise(0.105, 0.06, 1800, 'bandpass', 0, 1.1);
    this.tone(980, 0.14, 0.055, 'triangle', -430);
    this.tone(1420, 0.11, 0.035, 'sine', 230, 0.012);
  }

  deflect(): void {
    this.tone(1180, 0.15, 0.08, 'triangle', 480);
    this.tone(1760, 0.19, 0.052, 'sine', -240, 0.025);
    this.noise(0.075, 0.055, 3600, 'bandpass', 0, 1.8);
  }

  hit(): void {
    this.tone(92, 0.1, 0.075, 'sine', -38);
    this.tone(205, 0.085, 0.055, 'square', -85);
    this.noise(0.07, 0.105, 520, 'bandpass', 0, 0.75);
  }

  crit(): void {
    this.duck(7);
    this.tone(76, 0.17, 0.09, 'sine', -32);
    this.noise(0.09, 0.125, 900, 'bandpass', 0, 0.9);
    this.tone(680, 0.13, 0.075, 'triangle', 330);
    this.tone(1020, 0.17, 0.052, 'sine', 180, 0.025);
  }

  shatter(): void {
    this.duck(5);
    this.noise(0.17, 0.13, 1500, 'bandpass', 0, 1.25);
    this.tone(880, 0.18, 0.075, 'sawtooth', -530);
    this.tone(1320, 0.23, 0.058, 'triangle', -680, 0.025);
    this.noise(0.22, 0.05, 4800, 'highpass', 0.035);
  }

  bolt(): void {
    this.noise(0.095, 0.075, 2300, 'bandpass', 0, 1.4);
    this.tone(1100, 0.11, 0.06, 'sawtooth', -730);
    this.tone(1640, 0.08, 0.028, 'sine', -420, 0.012);
  }

  hurt(): void {
    this.duck(8);
    this.tone(68, 0.19, 0.09, 'sine', -28);
    this.tone(145, 0.17, 0.072, 'sawtooth', -92);
    this.noise(0.12, 0.065, 340, 'lowpass');
  }

  shieldBlock(): void {
    this.tone(520, 0.15, 0.072, 'triangle', 260);
    this.tone(780, 0.19, 0.052, 'sine', -120, 0.025);
    this.noise(0.08, 0.07, 1200, 'bandpass', 0, 1.5);
  }

  dodge(): void {
    this.noise(0.1, 0.055, 720, 'bandpass', 0, 0.65);
    this.tone(260, 0.085, 0.025, 'sine', 180);
  }

  perfectDodge(): void {
    this.tone(740, 0.17, 0.065, 'sine', 420);
    this.tone(1110, 0.19, 0.048, 'triangle', 220, 0.035);
    this.noise(0.12, 0.032, 5200, 'highpass', 0.015);
  }

  push(): void {
    this.noise(0.13, 0.06, 150, 'lowpass');
    this.tone(74, 0.14, 0.045, 'sine', -18);
  }

  key(): void {
    this.tone(660, 0.13, 0.055, 'square', 0, 0, 'sfx', 0.012);
    this.tone(880, 0.17, 0.048, 'square', 0, 0.065, 'sfx', 0.012);
    this.tone(1320, 0.22, 0.035, 'sine', 0, 0.13, 'sfx', 0.008);
  }

  /** Tiny menu tick for moving focus. Routed through the UI bus, no files. */
  uiMove(): void {
    this.tone(540, 0.045, 0.032, 'square', 70, 0, 'ui', 0.018);
  }

  /** Short rising pair for accepting a menu choice. */
  uiConfirm(): void {
    this.tone(620, 0.06, 0.038, 'triangle', 140, 0, 'ui', 0.018);
    this.tone(930, 0.09, 0.03, 'sine', 60, 0.045, 'ui', 0.016);
  }

  /** Falling pair for backing out of a menu. */
  uiBack(): void {
    this.tone(430, 0.075, 0.036, 'triangle', -150, 0, 'ui', 0.018);
    this.tone(260, 0.1, 0.026, 'sine', -60, 0.045, 'ui', 0.016);
  }

  relic(): void {
    this.tone(523, 0.15, 0.055, 'triangle', 0, 0, 'sfx', 0.01);
    this.tone(659, 0.17, 0.05, 'triangle', 0, 0.065, 'sfx', 0.01);
    this.tone(784, 0.25, 0.055, 'triangle', 0, 0.13, 'sfx', 0.01);
    this.tone(1046, 0.34, 0.052, 'sine', 0, 0.2, 'sfx', 0.008);
  }

  heal(): void {
    this.tone(440, 0.17, 0.052, 'sine', 220, 0, 'sfx', 0.012);
    this.tone(660, 0.23, 0.044, 'triangle', 220, 0.065, 'sfx', 0.012);
    this.tone(880, 0.28, 0.035, 'sine', 110, 0.13, 'sfx', 0.01);
  }

  door(): void {
    this.tone(110, 0.31, 0.055, 'triangle', 40);
    this.noise(0.22, 0.05, 130, 'lowpass');
    this.tone(58, 0.34, 0.05, 'sine', -12, 0.02);
  }

  riposte(): void {
    this.duck(7);
    this.noise(0.13, 0.11, 1100, 'bandpass', 0, 1.1);
    this.tone(82, 0.18, 0.075, 'sine', -30);
    this.tone(420, 0.17, 0.07, 'triangle', 380);
    this.tone(880, 0.23, 0.052, 'sine', 220, 0.035);
  }

  roar(): void {
    this.duck(6);
    this.tone(48, 0.48, 0.085, 'sine', -16);
    this.tone(72, 0.46, 0.07, 'sawtooth', -32);
    this.tone(112, 0.36, 0.045, 'square', -45, 0.04);
    this.noise(0.4, 0.055, 260, 'lowpass', 0.015);
  }

  die(): void {
    this.duck(9);
    this.tone(200, 0.36, 0.07, 'sawtooth', -160);
    this.tone(82, 0.48, 0.075, 'sine', -46, 0.035);
    this.noise(0.32, 0.05, 240, 'lowpass', 0.02);
  }

  win(): void {
    this.tone(523, 0.21, 0.055, 'triangle', 0, 0, 'ui', 0.008);
    this.tone(659, 0.25, 0.05, 'triangle', 0, 0.105, 'ui', 0.008);
    this.tone(784, 0.29, 0.05, 'triangle', 0, 0.21, 'ui', 0.008);
    this.tone(1046, 0.46, 0.06, 'sine', 0, 0.325, 'ui', 0.006);
  }

  startDrone(): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus || this.musicStarted) return;
    const chain = this.activeChain ?? this.createMusicChain(this.currentTheme, ctx.currentTime, 1);
    if (!chain) return;
    this.activeChain = chain;
    this.currentTheme = chain.theme;
    this.musicStarted = true;
    this.nextStepTime = ctx.currentTime + 0.05;
    this.step = 0;
    this.bar = 0;
    this.currentBarEvents = [];
    this.scheduleMusic();
    this.schedulerId = window.setInterval(() => this.scheduleMusic(), SCHEDULER_MS);
  }

  private applyLayerGains(): void {
    const ctx = this.ctx;
    const chain = this.activeChain;
    if (!ctx || !chain) return;
    const now = ctx.currentTime;
    const gains = layerGains(this.intensity.level);
    for (const layer of LAYERS) {
      const param = chain.layers[layer].gain;
      param.cancelScheduledValues(now);
      param.setValueAtTime(param.value, now);
      param.linearRampToValueAtTime(gains[layer], now + 1.5);
    }
  }

  private createMusicChain(theme: Theme, when: number, initialGain: number): MusicChain | null {
    const ctx = this.ctx;
    const outputBus = this.musicBus;
    if (!ctx || !outputBus) return null;
    const output = ctx.createGain();
    const leadSend = ctx.createGain();
    const delay = ctx.createDelay(1);
    const delayFilter = ctx.createBiquadFilter();
    const feedback = ctx.createGain();
    const layers = {} as Record<Layer, GainNode>;
    const gains = layerGains(this.intensity.level);
    const nodes: AudioNode[] = [output, leadSend, delay, delayFilter, feedback];

    output.gain.setValueAtTime(initialGain, when);
    output.connect(outputBus);
    leadSend.gain.value = 0.22;
    delay.delayTime.value = stepSeconds(theme.bpm) * 3;
    delayFilter.type = 'lowpass';
    delayFilter.frequency.value = 3200;
    delayFilter.Q.value = 0.6;
    feedback.gain.value = 0.27;
    leadSend.connect(delay);
    delay.connect(delayFilter);
    delayFilter.connect(feedback);
    feedback.connect(delay);

    for (const layer of LAYERS) {
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(gains[layer], when);
      gain.connect(output);
      layers[layer] = gain;
      nodes.push(gain);
    }
    delayFilter.connect(layers.lead);
    return { theme, output, layers, leadSend, nodes };
  }

  private beginAreaCrossfade(when: number): void {
    const next = this.pendingTheme;
    if (!next) return;
    this.pendingTheme = null;
    const previous = this.activeChain;
    if (!previous) {
      const chain = this.createMusicChain(next, when, 1);
      if (chain) {
        this.activeChain = chain;
        this.currentTheme = next;
      }
      return;
    }
    if (previous.theme.id === next.id) {
      this.currentTheme = next;
      return;
    }
    const chain = this.createMusicChain(next, when, 0);
    if (!chain) return;
    chain.output.gain.linearRampToValueAtTime(1, when + 2);
    previous.output.gain.cancelScheduledValues(when);
    previous.output.gain.setValueAtTime(previous.output.gain.value, when);
    previous.output.gain.linearRampToValueAtTime(0, when + 2);
    this.retiringChains.push({ chain: previous, end: when + 2.1 });
    this.activeChain = chain;
    this.currentTheme = next;
  }

  private disposeChain(chain: MusicChain): void {
    for (const node of chain.nodes) node.disconnect();
  }

  private cleanupRetiringChains(now: number): void {
    for (let i = this.retiringChains.length - 1; i >= 0; i -= 1) {
      if (this.retiringChains[i].end > now) continue;
      this.disposeChain(this.retiringChains[i].chain);
      this.retiringChains.splice(i, 1);
    }
  }

  private scheduleMusic(): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicStarted) return;
    if (ctx.state === 'closed') {
      if (this.schedulerId !== null) window.clearInterval(this.schedulerId);
      this.schedulerId = null;
      this.musicStarted = false;
      return;
    }
    const now = ctx.currentTime;
    this.cleanupRetiringChains(now);
    if (this.nextStepTime < now - 0.25) this.nextStepTime = now + 0.03;
    let scheduled = 0;
    while (this.nextStepTime < now + LOOKAHEAD_SECONDS && scheduled < 32) {
      if (this.step === 0) this.beginAreaCrossfade(this.nextStepTime);
      const chain = this.activeChain;
      if (!chain) break;
      if (this.step === 0) {
        this.currentBarEvents = barEvents(chain.theme, this.bar, this.intensity.level, this.scoreSeed);
      }
      const when = this.nextStepTime;
      for (const event of this.currentBarEvents) {
        if (event.step === this.step) this.playMusicEvent(event, when, chain);
      }
      this.nextStepTime += stepSeconds(chain.theme.bpm);
      if (this.step === 15) {
        this.step = 0;
        this.bar += 1;
      } else {
        this.step += 1;
      }
      scheduled += 1;
    }
  }

  private playMusicEvent(event: NoteEvent, when: number, chain: MusicChain): void {
    if (this.muted || this.musicVolume <= 0) return;
    const duration = Math.max(0.025, event.dur * stepSeconds(chain.theme.bpm));
    if (event.layer === 'pad') this.playPad(event, when, duration, chain);
    else if (event.layer === 'bass') this.playBass(event, when, duration, chain);
    else if (event.layer === 'lead') this.playLead(event, when, duration, chain);
    else this.playDrum(event, when, duration, chain);
  }

  private playPad(event: NoteEvent, when: number, duration: number, chain: MusicChain): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const end = when + duration;
    const filter = ctx.createBiquadFilter();
    const amp = ctx.createGain();
    const first = ctx.createOscillator();
    const second = ctx.createOscillator();
    const frequency = midiToFrequency(event.midi);
    const level = event.vel * 0.055;
    const attack = Math.min(0.35, duration * 0.25);
    const releaseStart = Math.max(when + attack, end - Math.min(0.8, duration * 0.35));
    filter.type = 'lowpass';
    filter.frequency.value = vary(1050 + this.intensity.level * 260, 0.08, Math.random);
    filter.Q.value = 0.65;
    first.type = 'sawtooth';
    second.type = 'sawtooth';
    first.frequency.value = frequency;
    second.frequency.value = frequency;
    first.detune.value = vary(-6, 0.08, Math.random);
    second.detune.value = vary(6, 0.08, Math.random);
    amp.gain.setValueAtTime(0.0001, when);
    amp.gain.linearRampToValueAtTime(level, when + attack);
    amp.gain.setValueAtTime(level, releaseStart);
    amp.gain.exponentialRampToValueAtTime(0.0001, end);
    first.connect(filter);
    second.connect(filter);
    filter.connect(amp);
    amp.connect(chain.layers.pad);
    first.start(when);
    second.start(when);
    first.stop(end + 0.04);
    second.stop(end + 0.04);
    this.autoEnd(second, [first, second, filter, amp]);
  }

  private playBass(event: NoteEvent, when: number, duration: number, chain: MusicChain): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const end = when + duration;
    const frequency = midiToFrequency(event.midi);
    const filter = ctx.createBiquadFilter();
    const amp = ctx.createGain();
    const sine = ctx.createOscillator();
    const triangle = ctx.createOscillator();
    filter.type = 'lowpass';
    filter.frequency.value = 620;
    filter.Q.value = 0.7;
    sine.type = 'sine';
    triangle.type = 'triangle';
    sine.frequency.value = frequency;
    triangle.frequency.value = frequency;
    amp.gain.setValueAtTime(0.0001, when);
    amp.gain.linearRampToValueAtTime(event.vel * 0.105, when + Math.min(0.012, duration * 0.2));
    amp.gain.exponentialRampToValueAtTime(0.0001, end);
    sine.connect(filter);
    triangle.connect(filter);
    filter.connect(amp);
    amp.connect(chain.layers.bass);
    sine.start(when);
    triangle.start(when);
    sine.stop(end + 0.025);
    triangle.stop(end + 0.025);
    this.autoEnd(triangle, [sine, triangle, filter, amp]);
  }

  private playLead(event: NoteEvent, when: number, duration: number, chain: MusicChain): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const end = when + duration;
    const frequency = midiToFrequency(event.midi);
    const filter = ctx.createBiquadFilter();
    const amp = ctx.createGain();
    const square = ctx.createOscillator();
    const triangle = ctx.createOscillator();
    filter.type = 'lowpass';
    filter.frequency.value = 2800;
    filter.Q.value = 0.85;
    square.type = 'square';
    triangle.type = 'triangle';
    square.frequency.value = frequency;
    triangle.frequency.value = frequency * 2;
    square.detune.value = -3;
    triangle.detune.value = 3;
    amp.gain.setValueAtTime(0.0001, when);
    amp.gain.linearRampToValueAtTime(event.vel * 0.035, when + Math.min(0.01, duration * 0.2));
    amp.gain.exponentialRampToValueAtTime(0.0001, end);
    square.connect(filter);
    triangle.connect(filter);
    filter.connect(amp);
    amp.connect(chain.layers.lead);
    amp.connect(chain.leadSend);
    square.start(when);
    triangle.start(when);
    square.stop(end + 0.025);
    triangle.stop(end + 0.025);
    this.autoEnd(triangle, [square, triangle, filter, amp]);
  }

  private playDrum(event: NoteEvent, when: number, duration: number, chain: MusicChain): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const output = chain.layers.perc;
    if (event.midi === 36) {
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      const end = when + Math.min(0.32, Math.max(0.14, duration));
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, when);
      osc.frequency.exponentialRampToValueAtTime(44, when + 0.12);
      amp.gain.setValueAtTime(0.0001, when);
      amp.gain.linearRampToValueAtTime(event.vel * 0.18, when + 0.003);
      amp.gain.exponentialRampToValueAtTime(0.0001, end);
      osc.connect(amp);
      amp.connect(output);
      osc.start(when);
      osc.stop(end + 0.02);
      this.autoEnd(osc, [osc, amp]);
      return;
    }
    if (event.midi === 38) {
      this.musicNoise(when, Math.min(0.2, duration), event.vel * 0.105, 'bandpass', 1750, output);
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      const end = when + Math.min(0.16, duration);
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(190, when);
      osc.frequency.exponentialRampToValueAtTime(115, end);
      amp.gain.setValueAtTime(0.0001, when);
      amp.gain.linearRampToValueAtTime(event.vel * 0.065, when + 0.003);
      amp.gain.exponentialRampToValueAtTime(0.0001, end);
      osc.connect(amp);
      amp.connect(output);
      osc.start(when);
      osc.stop(end + 0.02);
      this.autoEnd(osc, [osc, amp]);
      return;
    }
    this.musicNoise(when, Math.min(0.075, duration), event.vel * 0.06, 'highpass', 6200, output);
  }

  private musicNoise(
    when: number,
    duration: number,
    gain: number,
    type: BiquadFilterType,
    frequency: number,
    output: GainNode,
  ): void {
    const ctx = this.ctx;
    const buffer = this.noiseBuffer;
    if (!ctx || !buffer) return;
    const end = when + Math.max(0.025, duration);
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const amp = ctx.createGain();
    source.buffer = buffer;
    source.loop = true;
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = type === 'bandpass' ? 0.9 : 0.7;
    amp.gain.setValueAtTime(0.0001, when);
    amp.gain.linearRampToValueAtTime(gain, when + 0.002);
    amp.gain.exponentialRampToValueAtTime(0.0001, end);
    source.connect(filter);
    filter.connect(amp);
    amp.connect(output);
    source.start(when, Math.random() * buffer.duration);
    source.stop(end + 0.02);
    this.autoEnd(source, [source, filter, amp]);
  }
}
