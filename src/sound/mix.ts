export type Intensity = 0 | 1 | 2 | 3;

export type LayerGains = {
  pad: number;
  bass: number;
  perc: number;
  lead: number;
};

export function dbToGain(db: number): number {
  return 10 ** (db / 20);
}

export function gainToDb(gain: number): number {
  if (!Number.isFinite(gain) || gain <= 0) return -100;
  return Math.max(-100, 20 * Math.log10(gain));
}

export function vary(base: number, spread: number, rand: () => number): number {
  return base * (1 + spread * (2 * rand() - 1));
}

export class IntensityTracker {
  private readonly holdDown: number;
  private current: Intensity = 0;
  private belowFor = 0;

  constructor(holdDown = 2.5) {
    this.holdDown = Math.max(0, holdDown);
  }

  get level(): Intensity {
    return this.current;
  }

  update(target: Intensity, dt: number): Intensity {
    if (target > this.current) {
      this.current = target;
      this.belowFor = 0;
      return this.current;
    }
    if (target === this.current) {
      this.belowFor = 0;
      return this.current;
    }
    this.belowFor += Math.max(0, dt);
    if (this.belowFor >= this.holdDown) {
      this.current = target;
      this.belowFor = 0;
    }
    return this.current;
  }
}

const LAYER_GAINS: Record<Intensity, LayerGains> = {
  0: { pad: 0.42, bass: 0.34, perc: 0, lead: 0 },
  1: { pad: 0.5, bass: 0.55, perc: 0.34, lead: 0 },
  2: { pad: 0.6, bass: 0.78, perc: 0.72, lead: 0.46 },
  3: { pad: 0.7, bass: 0.95, perc: 0.95, lead: 0.78 },
};

export function layerGains(level: Intensity): LayerGains {
  return { ...LAYER_GAINS[level] };
}

export function duckGain(depthDb: number, t: number, attack: number, hold: number, release: number): number {
  if (t < 0) return 1;
  const depth = Math.max(0, depthDb);
  const a = Math.max(0, attack);
  const h = Math.max(0, hold);
  const r = Math.max(0, release);
  if (t < a) return dbToGain(-depth * (a === 0 ? 1 : t / a));
  if (t < a + h || r === 0) return t < a + h ? dbToGain(-depth) : 1;
  const progress = Math.min(1, (t - a - h) / r);
  return dbToGain(-depth * (1 - progress));
}
