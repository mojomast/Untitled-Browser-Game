import type { MoodId } from '../render/moods';
import { dbToGain, IntensityTracker, layerGains, vary, type Intensity } from './sound/mix';
import { barEvents, stepSeconds, themeFor, type NoteEvent, type Theme } from './sound/score';

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

const asIntensity = (v: number): Intensity => {
  const n = Math.floor(v);
  return n <= 0 ? 0 : n >= 3 ? 3 : (n as Intensity);
};

const midiToFreq = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

const MOOD_FILTER: Record<MoodId, number> = {
  morning: 1800,
  dusk: 1300,
  moonlit: 900,
  sunshower: 2200,
};

const SFX_VOICE_CAP = 24;

/**
 * Synthesised garden audio: layered adaptive score plus multi-voice foley.
 * Everything is generated in the browser; no sample files are loaded.
 */
export class AudioBus {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private uiBus: GainNode | null = null;
  private worldFilter: BiquadFilterNode | null = null;
  private duckNode: GainNode | null = null;
  private padFilter: BiquadFilterNode | null = null;
  private padGain: GainNode | null = null;
  private bassGain: GainNode | null = null;
  private percGain: GainNode | null = null;
  private leadGain: GainNode | null = null;
  private delay: DelayNode | null = null;
  private noise: AudioBuffer | null = null;

  private started = false;
  private volume = 0.7;
  private musicVolume = 0.8;
  private sfxVolume = 0.8;
  private paused = false;
  private mood: MoodId = 'morning';

  private currentTheme: Theme = themeFor('court');
  private pendingTheme: Theme | null = null;
  private musicSeed = 9173;
  private nextStepTime = 0;
  private globalStep = 0;
  private cachedBar = -1;
  private cachedLevel = -1;
  private cachedThemeId = '';
  private cachedEvents: NoteEvent[] = [];
  private timer: number | null = null;

  private tracker = new IntensityTracker(2.5);
  private targetIntensity: Intensity = 0;
  private renderedLevel = 0;
  private sfxVoices = 0;

  setVolume(volume: number): void {
    this.volume = clamp(volume, 0, 1);
    this.applyMasterVolume();
  }

  setMusicVolume(volume: number): void {
    this.musicVolume = clamp(volume, 0, 1);
    this.applyBusVolumes();
  }

  setSfxVolume(volume: number): void {
    this.sfxVolume = clamp(volume, 0, 1);
    this.applyBusVolumes();
  }

  unlock(): void {
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return;
    if (!this.ctx) {
      this.ctx = new AC();
      this.buildGraph(this.ctx);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    if (!this.started) {
      this.started = true;
      if (this.pendingTheme) {
        this.currentTheme = this.pendingTheme;
        this.pendingTheme = null;
      }
      this.applyMood();
      this.renderedLevel = this.tracker.level;
      this.applyLayerGains(0);
      this.cachedBar = -1;
      this.nextStepTime = this.ctx.currentTime + 0.1;
      this.globalStep = 0;
      if (this.timer !== null) window.clearInterval(this.timer);
      this.timer = window.setInterval(() => this.scheduler(), 25);
    }
  }

  private buildGraph(ctx: AudioContext): void {
    const master = ctx.createGain();
    master.gain.value = 0.5 * this.volume;
    this.master = master;

    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -3;
    limiter.ratio.value = 20;
    limiter.knee.value = 0;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.1;

    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    const drive = 1.6;
    const norm = Math.tanh(drive);
    for (let i = 0; i < curve.length; i++) {
      const x = (i / (curve.length - 1)) * 2 - 1;
      curve[i] = Math.tanh(x * drive) / norm;
    }
    shaper.curve = curve;
    shaper.oversample = '2x';

    const makeUp = ctx.createGain();
    makeUp.gain.value = 1.6;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 4;
    comp.knee.value = 10;
    comp.attack.value = 0.004;
    comp.release.value = 0.2;

    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 35;
    highpass.Q.value = 0.7;

    const world = ctx.createBiquadFilter();
    world.type = 'lowpass';
    world.frequency.value = this.paused ? 650 : 20000;
    world.Q.value = 0.6;
    this.worldFilter = world;

    const music = ctx.createGain();
    music.gain.value = this.musicVolume;
    this.musicBus = music;

    const sfx = ctx.createGain();
    sfx.gain.value = this.sfxVolume;
    this.sfxBus = sfx;

    const ui = ctx.createGain();
    ui.gain.value = this.sfxVolume;
    this.uiBus = ui;

    const duckNode = ctx.createGain();
    duckNode.gain.value = 1;
    this.duckNode = duckNode;

    music.connect(duckNode);
    duckNode.connect(world);
    sfx.connect(world);
    world.connect(highpass);
    ui.connect(highpass);
    highpass.connect(comp);
    comp.connect(makeUp);
    makeUp.connect(master);
    master.connect(limiter);
    limiter.connect(shaper);
    shaper.connect(ctx.destination);

    const n = Math.max(1, Math.floor(ctx.sampleRate * 0.35));
    const noise = ctx.createBuffer(1, n, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
    this.noise = noise;

    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = MOOD_FILTER[this.mood];
    padFilter.Q.value = 0.8;
    this.padFilter = padFilter;

    this.padGain = ctx.createGain();
    this.bassGain = ctx.createGain();
    this.percGain = ctx.createGain();
    this.leadGain = ctx.createGain();
    this.padGain.gain.value = 0;
    this.bassGain.gain.value = 0;
    this.percGain.gain.value = 0;
    this.leadGain.gain.value = 0;

    padFilter.connect(this.padGain);
    this.padGain.connect(music);
    this.bassGain.connect(music);
    this.percGain.connect(music);
    this.leadGain.connect(music);

    const delay = ctx.createDelay(0.9);
    delay.delayTime.value = 0.28;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.32;
    const wet = ctx.createGain();
    wet.gain.value = 0.3;
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(wet);
    wet.connect(music);
    this.delay = delay;
  }

  private applyMasterVolume(): void {
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(0.5 * this.volume, this.ctx.currentTime, 0.03);
    }
  }

  private applyBusVolumes(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (this.musicBus) this.musicBus.gain.setTargetAtTime(this.musicVolume, t, 0.03);
    if (this.sfxBus) this.sfxBus.gain.setTargetAtTime(this.sfxVolume, t, 0.03);
    if (this.uiBus) this.uiBus.gain.setTargetAtTime(this.sfxVolume, t, 0.03);
  }

  private rampParam(param: AudioParam, value: number, t: number, seconds: number): void {
    param.cancelScheduledValues(t);
    param.setValueAtTime(param.value, t);
    if (seconds <= 0) param.setValueAtTime(value, t);
    else param.linearRampToValueAtTime(value, t + seconds);
  }

  private applyLayerGains(fade: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const target = layerGains(this.tracker.level);
    if (this.padGain) this.rampParam(this.padGain.gain, target.pad, t, fade);
    if (this.bassGain) this.rampParam(this.bassGain.gain, target.bass, t, fade);
    if (this.percGain) this.rampParam(this.percGain.gain, target.perc, t, fade);
    if (this.leadGain) this.rampParam(this.leadGain.gain, target.lead, t, fade);
  }

  setMood(mood: MoodId): void {
    this.mood = mood;
    if (this.ctx && this.padFilter) {
      this.padFilter.frequency.setTargetAtTime(MOOD_FILTER[mood], this.ctx.currentTime, 0.6);
    }
  }

  private applyMood(): void {
    if (this.ctx && this.padFilter) {
      this.padFilter.frequency.setValueAtTime(MOOD_FILTER[this.mood], this.ctx.currentTime);
    }
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (this.ctx && this.worldFilter) {
      const target = paused ? 650 : 20000;
      this.worldFilter.frequency.setTargetAtTime(target, this.ctx.currentTime, 0.05);
    }
  }

  setZone(id: string): void {
    const theme = themeFor(id);
    if (theme.id === this.currentTheme.id && !this.pendingTheme) return;
    if (!this.started) {
      this.currentTheme = theme;
      this.pendingTheme = null;
      return;
    }
    this.pendingTheme = theme;
  }

  setIntensity(level: number): void {
    this.targetIntensity = asIntensity(level);
  }

  tick(dt: number): void {
    const before = this.tracker.level;
    const level = this.tracker.update(this.targetIntensity, Math.max(0, dt));
    if (level !== before || level !== this.renderedLevel) {
      this.renderedLevel = level;
      this.applyLayerGains(1.5);
    }
  }

  duck(depthDb = 8): void {
    if (!this.ctx || !this.duckNode) return;
    const t = this.ctx.currentTime;
    const g = this.duckNode.gain;
    const floor = dbToGain(-Math.max(0, depthDb));
    g.cancelScheduledValues(t);
    g.setValueAtTime(1, t);
    g.linearRampToValueAtTime(floor, t + 0.02);
    g.setValueAtTime(floor, t + 0.1);
    g.linearRampToValueAtTime(1, t + 0.7);
  }

  private scheduler(): void {
    const ctx = this.ctx;
    if (!ctx || !this.started) return;
    if (this.nextStepTime < ctx.currentTime - 1) this.nextStepTime = ctx.currentTime + 0.05;
    const horizon = ctx.currentTime + 0.12;
    let guard = 0;
    while (this.nextStepTime < horizon && guard < 32) {
      this.scheduleStep(this.globalStep, this.nextStepTime);
      this.globalStep += 1;
      this.nextStepTime += stepSeconds(this.currentTheme.bpm);
      guard += 1;
    }
  }

  private scheduleStep(globalStep: number, time: number): void {
    const step = globalStep % 16;
    const bar = Math.floor(globalStep / 16);
    if (step === 0) this.commitBar();
    const level = this.tracker.level;
    if (this.cachedBar !== bar || this.cachedLevel !== level || this.cachedThemeId !== this.currentTheme.id) {
      this.cachedEvents = barEvents(this.currentTheme, bar, level, this.musicSeed);
      this.cachedBar = bar;
      this.cachedLevel = level;
      this.cachedThemeId = this.currentTheme.id;
    }
    const spb = stepSeconds(this.currentTheme.bpm);
    for (const ev of this.cachedEvents) {
      if (ev.step === step) this.playEvent(ev, time, spb);
    }
  }

  private commitBar(): void {
    if (!this.pendingTheme || !this.ctx) return;
    this.currentTheme = this.pendingTheme;
    this.pendingTheme = null;
    this.cachedBar = -1;
    this.cachedThemeId = '';
    const t = this.ctx.currentTime;
    if (this.duckNode) {
      const g = this.duckNode.gain;
      g.cancelScheduledValues(t);
      g.setValueAtTime(g.value, t);
      g.linearRampToValueAtTime(0.35, t + 0.5);
      g.linearRampToValueAtTime(1, t + 2);
    }
    this.applyLayerGains(1.8);
  }

  private playEvent(ev: NoteEvent, time: number, spb: number): void {
    if (ev.layer === 'pad') this.padVoice(ev, time, spb);
    else if (ev.layer === 'bass') this.bassVoice(ev, time, spb);
    else if (ev.layer === 'perc') this.percVoice(ev, time);
    else this.leadVoice(ev, time, spb);
  }

  private padVoice(ev: NoteEvent, time: number, spb: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.padFilter) return;
    const dur = Math.max(0.25, ev.dur * spb);
    const freq = midiToFreq(ev.midi);
    const g = ctx.createGain();
    const peak = Math.max(0.0001, ev.vel * 0.07);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(peak, time + Math.min(0.6, dur * 0.3));
    g.gain.setValueAtTime(peak, time + dur * 0.65);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    g.connect(this.padFilter);
    const oscs: OscillatorNode[] = [];
    const voices: ReadonlyArray<[OscillatorType, number]> = [
      ['sawtooth', -7],
      ['triangle', 5],
    ];
    for (const [type, detune] of voices) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      osc.detune.value = detune;
      osc.connect(g);
      osc.start(time);
      osc.stop(time + dur + 0.05);
      oscs.push(osc);
    }
    const first = oscs[0];
    if (first) {
      first.onended = () => {
        for (const osc of oscs) osc.disconnect();
        g.disconnect();
      };
    }
  }

  private bassVoice(ev: NoteEvent, time: number, spb: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.bassGain) return;
    const dur = Math.max(0.12, ev.dur * spb);
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = midiToFreq(ev.midi);
    const g = ctx.createGain();
    const peak = Math.max(0.0001, ev.vel * 0.16);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(peak, time + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(g);
    g.connect(this.bassGain);
    osc.start(time);
    osc.stop(time + dur + 0.03);
    osc.onended = () => {
      osc.disconnect();
      g.disconnect();
    };
  }

  private percVoice(ev: NoteEvent, time: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.percGain) return;
    if (ev.midi === 38) {
      this.noiseHit(time, 0.16, ev.vel * 0.28, 1700, 0.9, 'bandpass', this.percGain);
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(210, time);
      osc.frequency.exponentialRampToValueAtTime(140, time + 0.1);
      const g = ctx.createGain();
      const peak = Math.max(0.0001, ev.vel * 0.09);
      g.gain.setValueAtTime(peak, time);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);
      osc.connect(g);
      g.connect(this.percGain);
      osc.start(time);
      osc.stop(time + 0.16);
      osc.onended = () => {
        osc.disconnect();
        g.disconnect();
      };
    } else if (ev.midi === 42) {
      this.noiseHit(time, 0.05, ev.vel * 0.12, 7200, 0.8, 'highpass', this.percGain);
    } else {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(140, time);
      osc.frequency.exponentialRampToValueAtTime(45, time + 0.18);
      const g = ctx.createGain();
      const peak = Math.max(0.0001, ev.vel * 0.32);
      g.gain.setValueAtTime(peak, time);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.22);
      osc.connect(g);
      g.connect(this.percGain);
      osc.start(time);
      osc.stop(time + 0.24);
      osc.onended = () => {
        osc.disconnect();
        g.disconnect();
      };
    }
  }

  private leadVoice(ev: NoteEvent, time: number, spb: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.leadGain) return;
    const dur = Math.max(0.12, ev.dur * spb);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 2800;
    filter.Q.value = 1.1;
    const g = ctx.createGain();
    const peak = Math.max(0.0001, ev.vel * 0.1);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(peak, time + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    filter.connect(g);
    g.connect(this.leadGain);
    let send: GainNode | null = null;
    if (this.delay) {
      send = ctx.createGain();
      send.gain.value = 0.28;
      g.connect(send);
      send.connect(this.delay);
    }
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = midiToFreq(ev.midi);
    osc.detune.value = -3;
    osc.connect(filter);
    osc.start(time);
    osc.stop(time + dur + 0.04);
    osc.onended = () => {
      osc.disconnect();
      filter.disconnect();
      g.disconnect();
      if (send) send.disconnect();
    };
  }

  private noiseHit(
    time: number,
    dur: number,
    gain: number,
    freq: number,
    q: number,
    kind: BiquadFilterType,
    dest: AudioNode,
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.noise) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = kind;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const g = ctx.createGain();
    const peak = Math.max(0.0001, gain);
    g.gain.setValueAtTime(peak, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(dest);
    src.start(time);
    src.stop(time + dur + 0.02);
    src.onended = () => {
      src.disconnect();
      filter.disconnect();
      g.disconnect();
    };
  }

  private beginSfx(): boolean {
    if (!this.ctx || !this.sfxBus) return false;
    if (this.sfxVoices >= SFX_VOICE_CAP) return false;
    this.sfxVoices += 1;
    return true;
  }

  private endSfx(): void {
    this.sfxVoices = Math.max(0, this.sfxVoices - 1);
  }

  private fxTone(
    freq: number,
    dur: number,
    type: OscillatorType,
    gain: number,
    slide = 1,
    delay = 0,
    cutoff = 0,
  ): void {
    const ctx = this.ctx;
    const bus = this.sfxBus;
    if (!ctx || !bus) return;
    if (!this.beginSfx()) return;
    const t = ctx.currentTime + delay;
    const f = vary(freq, 0.08, Math.random);
    const d = Math.max(0.03, vary(dur, 0.08, Math.random));
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, f), t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f * slide), t + d);
    const g = ctx.createGain();
    const peak = Math.max(0.0001, vary(gain, 0.08, Math.random));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    osc.connect(g);
    let tail: AudioNode = g;
    let filter: BiquadFilterNode | null = null;
    if (cutoff > 0) {
      filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = cutoff;
      filter.Q.value = 0.7;
      g.connect(filter);
      tail = filter;
    }
    tail.connect(bus);
    osc.start(t);
    osc.stop(t + d + 0.05);
    osc.onended = () => {
      osc.disconnect();
      g.disconnect();
      if (filter) filter.disconnect();
      this.endSfx();
    };
  }

  private fxNoise(
    dur: number,
    gain: number,
    freq: number,
    q = 1,
    delay = 0,
    kind: BiquadFilterType = 'bandpass',
  ): void {
    const ctx = this.ctx;
    const bus = this.sfxBus;
    const noise = this.noise;
    if (!ctx || !bus || !noise) return;
    if (!this.beginSfx()) return;
    const t = ctx.currentTime + delay;
    const d = Math.max(0.03, vary(dur, 0.08, Math.random));
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = kind;
    filter.frequency.value = Math.max(40, vary(freq, 0.08, Math.random));
    filter.Q.value = q;
    const g = ctx.createGain();
    const peak = Math.max(0.0001, vary(gain, 0.08, Math.random));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    src.connect(filter);
    filter.connect(g);
    g.connect(bus);
    src.start(t);
    src.stop(t + d + 0.02);
    src.onended = () => {
      src.disconnect();
      filter.disconnect();
      g.disconnect();
      this.endSfx();
    };
  }

  private playUi(freq: number, dur: number, type: OscillatorType, gain: number, delay = 0): void {
    const ctx = this.ctx;
    if (!ctx || !this.uiBus) return;
    const t = ctx.currentTime + delay;
    const d = Math.max(0.03, vary(dur, 0.08, Math.random));
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = vary(freq, 0.08, Math.random);
    const g = ctx.createGain();
    const peak = Math.max(0.0001, vary(gain, 0.08, Math.random));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    osc.connect(g);
    g.connect(this.uiBus);
    osc.start(t);
    osc.stop(t + d + 0.03);
    osc.onended = () => {
      osc.disconnect();
      g.disconnect();
    };
  }

  uiMove(): void {
    this.playUi(620, 0.045, 'sine', 0.022);
  }

  uiConfirm(): void {
    this.playUi(740, 0.07, 'triangle', 0.032);
    this.playUi(990, 0.08, 'sine', 0.022, 0.035);
  }

  uiBack(): void {
    this.playUi(420, 0.075, 'triangle', 0.028);
  }

  swing(combo = 0): void {
    this.fxNoise(0.09, 0.09, 900 + combo * 180, 1.4);
    this.fxTone(520 + combo * 80, 0.08, 'triangle', 0.05, 0.6);
    this.fxNoise(0.14, 0.03, 2600, 2, 0, 'highpass');
  }

  dashStrike(): void {
    this.fxNoise(0.12, 0.11, 1600, 1.2);
    this.fxTone(760, 0.1, 'triangle', 0.06, 1.4);
    this.fxNoise(0.2, 0.04, 600, 0.7, 0.02, 'lowpass');
  }

  hit(heavy = false): void {
    this.fxTone(heavy ? 95 : 120, 0.2, 'sine', heavy ? 0.2 : 0.12, 0.4);
    this.fxTone(heavy ? 430 : 540, 0.08, 'triangle', 0.05, 1.35);
    this.fxNoise(heavy ? 0.18 : 0.12, heavy ? 0.12 : 0.08, heavy ? 900 : 1500, 1.1);
    if (heavy) this.duck(7);
  }

  split(): void {
    this.fxTone(480, 0.1, 'sine', 0.06, 1.6);
    this.fxTone(720, 0.12, 'sine', 0.045, 1.3, 0.04);
    this.fxNoise(0.12, 0.03, 3000, 2, 0, 'highpass');
  }

  hurt(): void {
    this.fxTone(150, 0.22, 'sawtooth', 0.09, 0.5);
    this.fxTone(90, 0.26, 'sine', 0.12, 0.7);
    this.fxNoise(0.18, 0.07, 700, 1);
    this.duck(6);
  }

  dodge(): void {
    this.fxNoise(0.14, 0.08, 1200, 1.2);
    this.fxTone(420, 0.1, 'sine', 0.03, 0.6);
  }

  block(): void {
    this.fxTone(860, 0.08, 'square', 0.045, 1.1);
    this.fxNoise(0.06, 0.06, 2400, 3);
    this.fxTone(160, 0.1, 'sine', 0.08, 0.7);
  }

  parry(): void {
    this.fxTone(1046, 0.16, 'triangle', 0.07, 1.2);
    this.fxTone(1568, 0.22, 'sine', 0.05, 1, 0.03);
    this.fxNoise(0.12, 0.04, 4200, 2);
  }

  deflect(): void {
    this.fxTone(920, 0.1, 'sine', 0.06, 1.5);
    this.fxNoise(0.08, 0.04, 3000, 2);
  }

  frost(): void {
    this.fxTone(1320, 0.15, 'sine', 0.04, 0.85);
    this.fxTone(1760, 0.16, 'sine', 0.03, 0.9, 0.04);
    this.fxNoise(0.2, 0.03, 5200, 1.5, 0, 'highpass');
  }

  lightning(): void {
    this.fxNoise(0.16, 0.16, 2200, 1);
    this.fxTone(700, 0.14, 'sawtooth', 0.07, 0.35);
    this.fxNoise(0.35, 0.08, 400, 0.8, 0.05, 'lowpass');
    this.duck(8);
  }

  steam(): void {
    this.fxNoise(0.35, 0.13, 1600, 0.7);
    this.fxTone(360, 0.2, 'triangle', 0.06, 1.8);
    this.fxNoise(0.4, 0.05, 900, 0.7, 0.05, 'lowpass');
  }

  shatter(): void {
    this.fxNoise(0.24, 0.14, 800, 0.8);
    this.fxTone(170, 0.18, 'square', 0.08, 0.4);
    this.fxTone(330, 0.12, 'triangle', 0.04, 0.6, 0.05);
    this.fxNoise(0.3, 0.05, 500, 0.6, 0.08, 'lowpass');
  }

  shard(): void {
    this.fxTone(880, 0.09, 'sine', 0.045, 1.25);
    this.fxTone(1320, 0.12, 'sine', 0.025, 1.1, 0.03);
  }

  relic(): void {
    this.fxTone(587, 0.16, 'sine', 0.05, 1);
    this.fxTone(784, 0.18, 'sine', 0.05, 1, 0.08);
    this.fxTone(1175, 0.28, 'triangle', 0.05, 1, 0.16);
    this.fxNoise(0.35, 0.03, 3600, 1.5, 0.12, 'highpass');
  }

  charm(): void {
    this.playUi(440, 0.14, 'triangle', 0.05);
    this.playUi(554, 0.16, 'triangle', 0.05, 0.07);
    this.playUi(659, 0.24, 'sine', 0.05, 0.14);
  }

  synergy(): void {
    this.playUi(523, 0.2, 'triangle', 0.05);
    this.playUi(659, 0.22, 'triangle', 0.05, 0.07);
    this.playUi(784, 0.26, 'sine', 0.05, 0.14);
    this.playUi(1046, 0.38, 'sine', 0.05, 0.22);
    this.fxNoise(0.3, 0.03, 3200, 1.6, 0.16, 'highpass');
  }

  plate(): void {
    this.fxTone(330, 0.15, 'sine', 0.07, 0.82);
    this.fxTone(495, 0.16, 'triangle', 0.04, 1, 0.05);
    this.fxNoise(0.1, 0.04, 1800, 1.4);
  }

  gate(): void {
    this.fxTone(220, 0.45, 'triangle', 0.06, 1.85);
    this.fxNoise(0.5, 0.05, 700, 0.6, 0.05, 'lowpass');
  }

  page(): void {
    this.fxTone(660, 0.15, 'sine', 0.05, 1.25);
    this.fxTone(880, 0.18, 'sine', 0.035, 1, 0.06);
    this.fxNoise(0.1, 0.02, 3000, 2, 0, 'highpass');
  }

  heal(): void {
    this.playUi(523, 0.12, 'sine', 0.05);
    this.playUi(659, 0.16, 'sine', 0.045, 0.06);
    this.playUi(784, 0.24, 'sine', 0.04, 0.12);
  }

  stun(): void {
    this.fxTone(300, 0.15, 'square', 0.055, 0.55);
    this.fxTone(510, 0.18, 'sine', 0.04, 0.72, 0.04);
    this.fxNoise(0.12, 0.04, 1200, 1.5);
  }

  die(): void {
    this.fxTone(300, 0.5, 'triangle', 0.07, 0.34);
    this.fxTone(150, 0.6, 'sine', 0.09, 0.5);
    this.fxNoise(0.4, 0.05, 600, 0.6, 0.1, 'lowpass');
  }

  win(): void {
    this.fxTone(392, 0.2, 'sine', 0.055, 1);
    this.fxTone(494, 0.24, 'sine', 0.05, 1, 0.1);
    this.fxTone(587, 0.32, 'sine', 0.05, 1, 0.2);
    this.fxTone(784, 0.45, 'triangle', 0.055, 1, 0.32);
    this.fxNoise(0.45, 0.03, 3400, 1.5, 0.28, 'highpass');
  }

  roar(): void {
    this.fxTone(86, 0.55, 'sawtooth', 0.08, 0.68);
    this.fxNoise(0.4, 0.09, 600, 0.7);
    this.fxTone(60, 0.5, 'sine', 0.12, 0.8);
    this.duck(9);
  }

  pounce(): void {
    this.fxNoise(0.12, 0.1, 1700, 1.2);
    this.fxTone(640, 0.12, 'sine', 0.05, 1.55);
  }

  pounceLand(): void {
    this.fxNoise(0.16, 0.12, 420, 0.9);
    this.fxTone(220, 0.15, 'triangle', 0.07, 0.7);
    this.fxTone(90, 0.2, 'sine', 0.1, 0.6);
  }

  brazier(): void {
    this.fxTone(392, 0.18, 'sine', 0.05, 1.1);
    this.fxTone(523, 0.22, 'triangle', 0.04, 1, 0.06);
    this.fxNoise(0.4, 0.03, 900, 0.8, 0.05, 'lowpass');
  }

  bell(): void {
    this.fxTone(698, 0.3, 'sine', 0.06, 1);
    this.fxTone(1046, 0.36, 'sine', 0.035, 1, 0.04);
    this.fxTone(1568, 0.2, 'sine', 0.02, 1, 0.02);
  }

  quest(): void {
    this.fxTone(440, 0.16, 'sine', 0.05, 1);
    this.fxTone(554, 0.18, 'sine', 0.045, 1, 0.08);
    this.fxTone(659, 0.22, 'triangle', 0.045, 1, 0.16);
    this.fxTone(880, 0.32, 'sine', 0.04, 1, 0.24);
  }

  ability(): void {
    this.fxTone(392, 0.12, 'triangle', 0.045, 1);
    this.fxTone(523, 0.16, 'sine', 0.04, 1, 0.07);
    this.fxTone(784, 0.28, 'sine', 0.035, 1, 0.14);
    this.fxNoise(0.3, 0.03, 3600, 1.5, 0.12, 'highpass');
  }

  stinger(kind: 'clear' | 'secret' | 'ability' | 'boss' | 'death'): void {
    switch (kind) {
      case 'clear':
        this.fxTone(523, 0.22, 'triangle', 0.055, 1);
        this.fxTone(784, 0.28, 'triangle', 0.05, 1, 0.08);
        this.fxTone(1046, 0.42, 'sine', 0.05, 1, 0.16);
        this.fxNoise(0.4, 0.04, 3600, 1.5, 0.12, 'highpass');
        this.duck(4);
        break;
      case 'secret':
        this.fxTone(880, 0.18, 'sine', 0.04, 0.8);
        this.fxTone(1175, 0.24, 'sine', 0.035, 0.85, 0.06);
        this.fxTone(1568, 0.4, 'triangle', 0.03, 0.9, 0.12);
        this.fxNoise(0.5, 0.03, 2600, 1.2, 0.1, 'bandpass');
        this.duck(5);
        break;
      case 'ability':
        this.fxTone(392, 0.14, 'triangle', 0.045, 1);
        this.fxTone(587, 0.2, 'triangle', 0.04, 1, 0.08);
        this.fxTone(880, 0.36, 'sine', 0.04, 1, 0.16);
        this.fxNoise(0.32, 0.03, 3800, 1.6, 0.12, 'highpass');
        this.duck(3);
        break;
      case 'boss':
        this.fxTone(70, 0.7, 'sawtooth', 0.1, 0.6);
        this.fxTone(45, 0.8, 'sine', 0.14, 0.8);
        this.fxNoise(0.7, 0.1, 500, 0.6, 0, 'lowpass');
        this.duck(10);
        break;
      case 'death':
        this.fxTone(330, 0.6, 'triangle', 0.07, 0.3);
        this.fxTone(165, 0.8, 'sine', 0.1, 0.5, 0.05);
        this.fxNoise(0.7, 0.06, 600, 0.6, 0.08, 'lowpass');
        this.duck(10);
        break;
    }
  }
}

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}
