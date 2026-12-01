/**
 * Pure quality-of-life helpers shared by the HUD and the game loop.
 *
 * This module must stay dependency-free: the approved tests load it directly
 * with `node --experimental-strip-types`, so it has no value imports and no
 * TypeScript-only runtime syntax (no enums, no namespaces). The DOM half lives
 * in `qolui.ts`; this file only holds state machines and lookup tables.
 */

export type DmgKind = 'hit' | 'crit' | 'heal' | 'player';

/** One floating combat number. Position is world-space; the HUD projects it. */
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

/** Internal pool slot: a DamageItem plus the fields the simulation needs. */
type Slot = DamageItem & {
  /** Spawn height, kept so the eased rise can be recomputed from age. */
  baseY: number;
  /** True while this slot is part of the ordered active list. */
  live: boolean;
};

const MERGE_WINDOW = 0.15;
const RISE_RATE = 1.2;
const HIT_LIFE = 0.9;
const CRIT_LIFE = 1.2;

/**
 * Floating damage numbers with a fixed pool.
 *
 * Rapid hits on the same target and kind merge into one number; the pool caps
 * memory and drops the oldest entry first. `update()` is allocation-free and
 * `items()` returns the live slots in spawn order (oldest first).
 */
export class DamageNumbers {
  enabled = true;

  private readonly cap: number;
  private readonly slots: Slot[] = [];
  private readonly active: Slot[] = [];

  constructor(cap = 24) {
    this.cap = Math.max(1, Math.floor(cap));
  }

  spawn(value: number, x: number, y: number, z: number, kind: DmgKind, targetId: string): void {
    if (!this.enabled) return;

    for (let i = this.active.length - 1; i >= 0; i--) {
      const item = this.active[i];
      if (!item) continue;
      if (item.targetId === targetId && item.kind === kind && item.age < MERGE_WINDOW) {
        item.value += value;
        item.age = 0;
        item.x = x;
        item.y = y;
        item.z = z;
        item.baseY = y;
        return;
      }
    }

    let slot: Slot | undefined;
    if (this.active.length >= this.cap) {
      // At the cap: recycle the oldest number so the array never grows.
      const oldest = this.active.shift();
      if (oldest) {
        oldest.live = false;
        slot = oldest;
      }
    } else {
      for (const candidate of this.slots) {
        if (!candidate.live) {
          slot = candidate;
          break;
        }
      }
      if (!slot && this.slots.length < this.cap) {
        slot = { value: 0, x: 0, y: 0, z: 0, kind, age: 0, life: 0, targetId: '', baseY: 0, live: true };
        this.slots.push(slot);
      }
      if (!slot) slot = this.slots[0];
    }
    if (!slot) return;

    slot.live = true;
    slot.value = value;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.baseY = y;
    slot.kind = kind;
    slot.age = 0;
    slot.life = kind === 'crit' ? CRIT_LIFE : HIT_LIFE;
    slot.targetId = targetId;
    this.active.push(slot);
  }

  update(dt: number): void {
    if (!Number.isFinite(dt) || dt <= 0) return;
    for (let i = this.active.length - 1; i >= 0; i--) {
      const item = this.active[i];
      if (!item) continue;
      item.age += dt;
      if (item.age >= item.life) {
        item.live = false;
        this.active.splice(i, 1);
        continue;
      }
      // Ease-out rise: fast at first, settling as the number fades.
      const t = item.age / item.life;
      item.y = item.baseY + RISE_RATE * (t - 0.5 * t * t);
    }
  }

  items(): readonly DamageItem[] {
    return this.active;
  }
}

type GlyphScheme = 'keyboard' | 'xbox' | 'playstation';

/**
 * Keyboard labels for the primary default bind of every `settings.ts` action.
 * Kept as data (not a settings import) so this module stays pure.
 */
const KEYBOARD_GLYPHS: Record<string, string> = {
  attack: 'J',
  heavy: 'K',
  dodge: 'Space',
  spin: 'C',
  javelin: 'E',
  swap: 'Tab',
  riposte: 'Q',
  grapple: 'F',
  interact: 'E',
  map: 'M',
  journal: 'B',
  confirm: 'Enter',
  moveUp: 'W',
  moveDown: 'S',
  moveLeft: 'A',
  moveRight: 'D',
  restart: 'R',
  grade: 'P',
  quality: 'V',
  shake: 'G',
  mute: 'N',
  pick1: '1',
  pick2: '2',
  pick3: '3',
  pick4: '4',
  menuUp: '↑',
  menuDown: '↓',
  menuLeft: '←',
  menuRight: '→',
  pause: 'Esc',
};

/** Xbox-family labels matching the standard button indices in `input.ts`/`pad.ts`. */
const XBOX_GLYPHS: Record<string, string> = {
  attack: 'RT',
  heavy: 'RB',
  dodge: 'LB',
  spin: 'B',
  javelin: 'Y',
  swap: 'L3',
  riposte: 'LT',
  grapple: 'X',
  interact: 'A',
  map: 'View',
  journal: 'R3',
  confirm: 'A',
  moveUp: 'Stick',
  moveDown: 'Stick',
  moveLeft: 'Stick',
  moveRight: 'Stick',
  restart: 'Menu',
  grade: 'View',
  quality: 'View',
  shake: 'View',
  mute: 'View',
  pick1: 'A',
  pick2: 'B',
  pick3: 'X',
  pick4: 'Y',
  menuUp: 'D-pad ↑',
  menuDown: 'D-pad ↓',
  menuLeft: 'D-pad ←',
  menuRight: 'D-pad →',
  pause: 'Menu',
};

/** PlayStation-family labels for the same standard indices. */
const PLAYSTATION_GLYPHS: Record<string, string> = {
  attack: 'R2',
  heavy: 'R1',
  dodge: 'L1',
  spin: '○',
  javelin: '△',
  swap: 'L3',
  riposte: 'L2',
  grapple: '□',
  interact: '✕',
  map: 'Create',
  journal: 'R3',
  confirm: '✕',
  moveUp: 'Stick',
  moveDown: 'Stick',
  moveLeft: 'Stick',
  moveRight: 'Stick',
  restart: 'Options',
  grade: 'Create',
  quality: 'Create',
  shake: 'Create',
  mute: 'Create',
  pick1: '✕',
  pick2: '○',
  pick3: '□',
  pick4: '△',
  menuUp: 'D-pad ↑',
  menuDown: 'D-pad ↓',
  menuLeft: 'D-pad ←',
  menuRight: 'D-pad →',
  pause: 'Options',
};

const GLYPHS: Record<GlyphScheme, Record<string, string>> = {
  keyboard: KEYBOARD_GLYPHS,
  xbox: XBOX_GLYPHS,
  playstation: PLAYSTATION_GLYPHS,
};

/** Returns the prompt label for an action under a concrete input scheme. */
export function glyphFor(action: string, scheme: GlyphScheme): string {
  return GLYPHS[scheme][action] ?? '?';
}

/**
 * Guesses a prompt scheme from a Gamepad API id. Empty means the player is on
 * keyboard; otherwise anything familiar as a Sony pad is PlayStation, and all
 * other standard pads use the Xbox naming the rest of the UI already uses.
 */
export function detectScheme(gamepadId: string): GlyphScheme {
  if (!gamepadId) return 'keyboard';
  if (/dualsense|dualshock|playstation|054c/i.test(gamepadId)) return 'playstation';
  return 'xbox';
}

const IMMEDIATE_REASONS = new Set(['quest', 'boss', 'checkpoint', 'shop', 'travel']);

/**
 * Throttled autosave gate.
 *
 * `mark()` records that state changed. `tick()` reports whether it is time to
 * write: the first dirty tick always saves, later saves respect `minInterval`
 * seconds, and milestone reasons bypass the throttle. A `true` result clears
 * the dirty flag so a caller can save exactly once per decision.
 */
export class AutoSave {
  private readonly minInterval: number;
  private dirty = false;
  private force = false;
  private lastSave = Number.NEGATIVE_INFINITY;

  constructor(minInterval = 20) {
    this.minInterval = Math.max(0, minInterval);
  }

  mark(reason: string): void {
    this.dirty = true;
    if (IMMEDIATE_REASONS.has(reason)) this.force = true;
  }

  tick(now: number): boolean {
    if (!this.dirty) return false;
    if (this.force || now - this.lastSave >= this.minInterval) {
      this.dirty = false;
      this.force = false;
      this.lastSave = now;
      return true;
    }
    return false;
  }
}

/**
 * Hold-to-skip progress for cutscenes and dialogue.
 *
 * Returns true exactly once when the hold completes; the caller must release
 * the input before another completion can fire. Releasing early resets.
 */
export class HoldSkip {
  progress = 0;

  private readonly hold: number;
  private fired = false;

  constructor(hold = 1) {
    this.hold = Math.max(0.001, hold);
  }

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
      this.fired = true;
      return true;
    }
    return false;
  }
}
