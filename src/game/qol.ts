/**
 * Quality-of-life helpers: floating damage numbers, input glyphs, throttled
 * autosave and hold-to-skip progress.
 *
 * This module is intentionally PURE: it has no imports at all, so the approved
 * tests can load it with Node's type stripping. Everything it needs (the
 * default keyboard bindings and the standard gamepad button map below) is
 * hard-coded to match `settings.ts` and `input.ts`.
 *
 * A later pass wires these helpers into `game.ts` / `hud.ts`; this file owns no
 * DOM and no renderer state.
 */

/** Visual category for a floating combat number. */
export type DmgKind = 'hit' | 'crit' | 'heal' | 'player';

/**
 * One pooled floating number. `age` and `life` are seconds; `y` is the eased
 * world-space height (the consumer adds the number's own offset if it wants).
 */
export type DamageItem = {
  value: number;
  x: number;
  y: number;
  z: number;
  kind: DmgKind;
  age: number;
  life: number;
  targetId: string;
};

/** Seconds during which hits of the same kind on the same target merge. */
const MERGE_WINDOW = 0.15;
const HIT_LIFE = 0.9;
const CRIT_LIFE = 1.2;
/** Approximate upward drift in world units per second at spawn. */
const RISE_SPEED = 1.2;

/**
 * Pooled floating damage numbers.
 *
 * Numbers rise and fade over their lifetime. A hit on the same target within
 * `MERGE_WINDOW` of the previous one is added to it instead of creating a
 * second number, and the live set never exceeds `cap`.
 */
export class DamageNumbers {
  enabled = true;

  private readonly cap: number;
  private readonly live: DamageItem[] = [];
  private readonly free: DamageItem[] = [];

  constructor(cap = 24) {
    this.cap = Math.max(1, Math.floor(cap));
  }

  /**
   * Adds a number. Merges with a recent live number for the same
   * `targetId` + `kind`; otherwise reuses a pooled object.
   */
  spawn(value: number, x: number, y: number, z: number, kind: DmgKind, targetId: string): void {
    if (!this.enabled || !Number.isFinite(value)) return;

    for (let i = 0; i < this.live.length; i++) {
      const item = this.live[i];
      if (item.targetId === targetId && item.kind === kind && item.age < MERGE_WINDOW) {
        item.value += value;
        return;
      }
    }

    let item = this.free.pop();
    if (!item) {
      if (this.live.length >= this.cap) {
        // Drop the oldest live number and recycle its object.
        item = this.live.shift();
      }
      if (!item) item = { value: 0, x: 0, y: 0, z: 0, kind, age: 0, life: 0, targetId: '' };
    }

    item.value = value;
    item.x = x;
    item.y = y;
    item.z = z;
    item.kind = kind;
    item.age = 0;
    item.life = kind === 'crit' ? CRIT_LIFE : HIT_LIFE;
    item.targetId = targetId;
    this.live.push(item);
  }

  /**
   * Advances every live number. Eases the rise out so numbers pop fast then
   * slow down, and retires anything past its lifetime.
   */
  update(dt: number): void {
    const step = Number.isFinite(dt) && dt > 0 ? dt : 0;
    if (step === 0) return;

    let write = 0;
    for (let read = 0; read < this.live.length; read++) {
      const item = this.live[read];
      item.age += step;
      if (item.age >= item.life) {
        this.free.push(item);
        continue;
      }

      const t = Math.min(1, item.age / item.life);
      // Integrated ease-out velocity: starts at 1.2 u/s, ends near 0.8 u/s.
      item.y += step * RISE_SPEED * (1 - 0.3 * t);
      this.live[write++] = item;
    }
    this.live.length = write;
  }

  /** Live numbers in spawn order; the array is reused, so do not mutate it. */
  items(): readonly DamageItem[] {
    return this.live;
  }
}

/* --------------------------------------------------------------------------
 * Input glyphs
 * ----------------------------------------------------------------------- */

export type GlyphSchemeName = 'keyboard' | 'xbox' | 'playstation';

/**
 * Primary default keyboard binding per action, mirroring
 * `defaultSettings().binds[action][0]` in settings.ts.
 */
const DEFAULT_KEYS: Record<string, string> = {
  moveUp: 'W',
  moveDown: 'S',
  moveLeft: 'A',
  moveRight: 'D',
  attack: 'J',
  heavy: 'H',
  dodge: 'Space',
  block: 'L',
  pounce: 'Q',
  burrow: 'C',
  sight: 'G',
  glide: 'Z',
  interact: 'E',
  map: 'Tab',
  journal: 'B',
  questTracker: 'O',
  questPing: 'P',
  restart: 'R',
  shake: 'V',
  mood: 'M',
  pause: 'Escape',
};

/**
 * Standard-mapping pad glyphs. Garden layout (the default) is
 * A/RT light, RB heavy, B dodge, LB block, X burrow, Y sight, LT glide,
 * right-stick click pounce; View/Menu and the D-pad carry menus.
 */
const XBOX_GLYPHS: Record<string, string> = {
  moveUp: 'D-pad ↑',
  moveDown: 'D-pad ↓',
  moveLeft: 'D-pad ←',
  moveRight: 'D-pad →',
  attack: 'RT',
  heavy: 'RB',
  dodge: 'B',
  block: 'LB',
  pounce: 'RS',
  burrow: 'X',
  sight: 'Y',
  glide: 'LT',
  interact: 'A',
  map: 'View',
  journal: 'D-pad ↑',
  questTracker: 'D-pad ↓',
  questPing: 'LS',
  restart: '—',
  shake: '—',
  mood: '—',
  pause: 'Menu',
};

const PLAYSTATION_GLYPHS: Record<string, string> = {
  moveUp: 'D-pad ↑',
  moveDown: 'D-pad ↓',
  moveLeft: 'D-pad ←',
  moveRight: 'D-pad →',
  attack: 'R2',
  heavy: 'R1',
  dodge: '○',
  block: 'L1',
  pounce: 'R3',
  burrow: '□',
  sight: '△',
  glide: 'L2',
  interact: '✕',
  map: 'Create',
  journal: 'D-pad ↑',
  questTracker: 'D-pad ↓',
  questPing: 'L3',
  restart: '—',
  shake: '—',
  mood: '—',
  pause: 'Options',
};

/** Human-readable prompt for one action on one input scheme. */
export function glyphFor(action: string, scheme: GlyphSchemeName): string {
  if (scheme === 'keyboard') return DEFAULT_KEYS[action] ?? '?';
  if (scheme === 'playstation') return PLAYSTATION_GLYPHS[action] ?? '—';
  return XBOX_GLYPHS[action] ?? '—';
}

/**
 * Picks a prompt scheme from a Gamepad `id` string. No pad (empty string)
 * falls back to keyboard; any Sony pad id reports PlayStation, everything
 * else (including generic pads) reports Xbox.
 */
export function detectScheme(gamepadId: string): GlyphSchemeName {
  const id = typeof gamepadId === 'string' ? gamepadId.trim() : '';
  if (id === '') return 'keyboard';
  if (/dualsense|dualshock|playstation|054c/i.test(id)) return 'playstation';
  return 'xbox';
}

/* --------------------------------------------------------------------------
 * Autosave
 * ----------------------------------------------------------------------- */

const URGENT_REASONS = new Set(['quest', 'boss', 'checkpoint', 'shop', 'travel']);

/**
 * Throttled autosave gate. Mark the world dirty as things change and call
 * `tick` each frame; quest/boss/checkpoint/shop/travel reasons bypass the
 * throttle, and the very first dirty tick always saves.
 */
export class AutoSave {
  private readonly minInterval: number;
  private dirty = false;
  private urgent = false;
  private lastSave = Number.NEGATIVE_INFINITY;

  constructor(minInterval = 20) {
    this.minInterval = Number.isFinite(minInterval) ? Math.max(0, minInterval) : 20;
  }

  /** Marks the save dirty; an important reason asks for an immediate save. */
  mark(reason: string): void {
    this.dirty = true;
    if (URGENT_REASONS.has(reason)) this.urgent = true;
  }

  /** Returns true exactly when the caller should write a save now. */
  tick(now: number): boolean {
    if (!this.dirty) return false;
    const time = Number.isFinite(now) ? now : 0;
    const first = this.lastSave === Number.NEGATIVE_INFINITY;
    if (!first && !this.urgent && time - this.lastSave < this.minInterval) return false;
    this.dirty = false;
    this.urgent = false;
    this.lastSave = time;
    return true;
  }
}

/* --------------------------------------------------------------------------
 * Hold to skip
 * ----------------------------------------------------------------------- */

/**
 * Cutscene skip that needs a held button, so a stray press cannot skip.
 * `progress` is 0..1; releasing resets it and re-arms the one-shot fire.
 */
export class HoldSkip {
  progress = 0;

  private readonly hold: number;
  private fired = false;

  constructor(hold = 1) {
    this.hold = Number.isFinite(hold) && hold > 0 ? hold : 1;
  }

  /** Returns true once per hold when the bar reaches full. */
  update(dt: number, held: boolean): boolean {
    if (!held) {
      this.progress = 0;
      this.fired = false;
      return false;
    }
    if (this.fired) {
      this.progress = 1;
      return false;
    }
    const step = Number.isFinite(dt) && dt > 0 ? dt : 0;
    this.progress = Math.min(1, this.progress + step / this.hold);
    if (this.progress >= 1) {
      this.progress = 1;
      this.fired = true;
      return true;
    }
    return false;
  }
}
