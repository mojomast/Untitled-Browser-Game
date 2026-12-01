// Pure mix math for the Little Fox Neon audio bus. No imports, no side effects.

/** Convert decibels to a linear gain. */
export function dbToGain(db: number): number {
  return Math.pow(10, db / 20);
}

/** Convert a linear gain to decibels; silence maps to a finite -120 dB. */
export function gainToDb(g: number): number {
  if (!(g > 0) || !Number.isFinite(g)) return -120;
  const db = 20 * Math.log10(g);
  return Number.isFinite(db) ? db : -120;
}

/** Randomised variation: base * (1 + spread * (2 * rand() - 1)). */
export function vary(base: number, spread: number, rand: () => number): number {
  return base * (1 + spread * (2 * rand() - 1));
}

export type Intensity = 0 | 1 | 2 | 3;

/** Debounced intensity state: rises at once, falls only after a hold. */
export class IntensityTracker {
  level: Intensity = 0;
  holdDown: number;
  private lowFor = 0;

  constructor(holdDown = 2.5) {
    this.holdDown = holdDown;
  }

  update(target: Intensity, dt: number): Intensity {
    if (target >= this.level) {
      this.level = target;
      this.lowFor = 0;
      return this.level;
    }
    this.lowFor += Math.max(0, dt);
    if (this.lowFor >= this.holdDown) {
      this.level = target;
      this.lowFor = 0;
    }
    return this.level;
  }
}

export type LayerGains = { pad: number; bass: number; perc: number; lead: number };

const LAYER_TABLE: readonly LayerGains[] = [
  { pad: 0.5, bass: 0.4, perc: 0, lead: 0 },
  { pad: 0.55, bass: 0.55, perc: 0.35, lead: 0 },
  { pad: 0.6, bass: 0.7, perc: 0.7, lead: 0.5 },
  { pad: 0.65, bass: 0.95, perc: 0.95, lead: 0.6 },
];

/** Per-layer target gains for an intensity level (monotonic, 0..1). */
export function layerGains(level: Intensity): LayerGains {
  const idx = Math.max(0, Math.min(3, Math.floor(level)));
  return { ...LAYER_TABLE[idx] };
}

/**
 * Ducking envelope. Returns 1 before t=0, falls linearly in dB to
 * dbToGain(-depth) at t=attack, holds, then returns to exactly 1 after release.
 */
export function duckGain(depthDb: number, t: number, attack: number, hold: number, release: number): number {
  if (t < 0) return 1;
  const depth = Math.max(0, depthDb);
  const floor = dbToGain(-depth);
  const a = Math.max(1e-6, attack);
  const h = Math.max(0, hold);
  const r = Math.max(1e-6, release);

  if (t < a) return dbToGain(-depth * (t / a));
  if (t < a + h) return floor;
  if (t < a + h + r) return dbToGain(-depth * (1 - (t - a - h) / r));
  return 1;
}
