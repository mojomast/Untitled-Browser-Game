/**
 * Import-free settings model. Keep this module pure: approved tests load it
 * directly with Node's type stripping, without Vite or a browser.
 */

/** Every keyboard-driven gameplay action currently consumed by input.ts. */
export const ACTIONS = [
  'moveUp',
  'moveDown',
  'moveLeft',
  'moveRight',
  'attack',
  'heavy',
  'dodge',
  'block',
  'pounce',
  'burrow',
  'sight',
  'glide',
  'interact',
  'map',
  'journal',
  'questTracker',
  'questPing',
  'restart',
  'shake',
  'mood',
  'pause',
] as const;

export type Action = (typeof ACTIONS)[number];
export type Palette = 'default' | 'deuteranopia' | 'protanopia' | 'tritanopia';
export type TextSize = 'small' | 'normal' | 'large' | 'xl';
export type GlyphScheme = 'auto' | 'keyboard' | 'xbox' | 'playstation';

export type Settings = {
  v: 1;
  master: number;
  music: number;
  sfx: number;
  shake: boolean;
  palette: Palette;
  textSize: TextSize;
  damageNumbers: boolean;
  questTracker: boolean;
  glyphs: GlyphScheme;
  holdToSkip: boolean;
  reducedMotion: boolean;
  /** KeyboardEvent.code values; index zero is the primary binding. */
  binds: Record<Action, string[]>;
};

const PALETTE_IDS: readonly Palette[] = ['default', 'deuteranopia', 'protanopia', 'tritanopia'];
const TEXT_SIZES: readonly TextSize[] = ['small', 'normal', 'large', 'xl'];
const GLYPH_SCHEMES: readonly GlyphScheme[] = ['auto', 'keyboard', 'xbox', 'playstation'];

/** Returns a completely independent settings object, including binding arrays. */
export function defaultSettings(): Settings {
  return {
    v: 1,
    master: 0.7,
    music: 0.8,
    sfx: 0.8,
    shake: true,
    palette: 'default',
    textSize: 'normal',
    damageNumbers: true,
    questTracker: true,
    glyphs: 'auto',
    holdToSkip: true,
    reducedMotion: false,
    binds: {
      moveUp: ['KeyW', 'ArrowUp'],
      moveDown: ['KeyS', 'ArrowDown'],
      moveLeft: ['KeyA', 'ArrowLeft'],
      moveRight: ['KeyD', 'ArrowRight'],
      attack: ['KeyJ'],
      heavy: ['KeyH'],
      dodge: ['Space', 'ShiftLeft', 'ShiftRight', 'KeyK'],
      block: ['KeyL'],
      pounce: ['KeyQ', 'KeyF'],
      burrow: ['KeyC'],
      sight: ['KeyG'],
      glide: ['KeyZ'],
      interact: ['KeyE'],
      map: ['Tab'],
      journal: ['KeyB'],
      questTracker: ['KeyO'],
      questPing: ['KeyP'],
      restart: ['KeyR'],
      shake: ['KeyV'],
      mood: ['KeyM'],
      pause: ['Escape'],
    },
  };
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function volume(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback;
}

function booleanValue(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function enumValue<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && allowed.includes(value as T) ? (value as T) : fallback;
}

function copyBinds(source: Record<Action, string[]>): Record<Action, string[]> {
  const binds = {} as Record<Action, string[]>;
  for (const action of ACTIONS) binds[action] = [...source[action]];
  return binds;
}

function cloneSettings(settings: Settings): Settings {
  return { ...settings, binds: copyBinds(settings.binds) };
}

/**
 * Parses either a JSON string or an already-parsed value. Invalid fields fall
 * back independently, volumes clamp to 0..1, and unknown actions are omitted.
 */
export function parseSettings(raw: unknown): Settings {
  const defaults = defaultSettings();
  let candidate: unknown = raw;
  if (typeof raw === 'string') {
    try {
      candidate = JSON.parse(raw) as unknown;
    } catch {
      return defaults;
    }
  }
  const source = record(candidate);
  if (!source) return defaults;

  const rawBinds = record(source.binds);
  const binds = {} as Record<Action, string[]>;
  for (const action of ACTIONS) {
    if (action === 'pause') {
      binds.pause = [...defaults.binds.pause];
      continue;
    }
    const incoming = rawBinds?.[action];
    if (!Array.isArray(incoming)) {
      binds[action] = [...defaults.binds[action]];
      continue;
    }
    const codes: string[] = [];
    for (const code of incoming) {
      if (typeof code !== 'string' || code.length === 0 || code === 'Escape' || codes.includes(code)) continue;
      codes.push(code);
    }
    binds[action] = codes.length > 0 ? codes : [...defaults.binds[action]];
  }

  return {
    v: 1,
    master: volume(source.master, defaults.master),
    music: volume(source.music, defaults.music),
    sfx: volume(source.sfx, defaults.sfx),
    shake: booleanValue(source.shake, defaults.shake),
    palette: enumValue(source.palette, PALETTE_IDS, defaults.palette),
    textSize: enumValue(source.textSize, TEXT_SIZES, defaults.textSize),
    damageNumbers: booleanValue(source.damageNumbers, defaults.damageNumbers),
    questTracker: booleanValue(source.questTracker, defaults.questTracker),
    glyphs: enumValue(source.glyphs, GLYPH_SCHEMES, defaults.glyphs),
    holdToSkip: booleanValue(source.holdToSkip, defaults.holdToSkip),
    reducedMotion: booleanValue(source.reducedMotion, defaults.reducedMotion),
    binds,
  };
}

/** Serializes the versioned save payload; parseSettings is its tolerant reader. */
export function serializeSettings(settings: Settings): string {
  return JSON.stringify(settings);
}

/**
 * Changes an action's primary key without mutating the input. A collision swaps
 * the old primary key to the conflicting action and preserves other shortcuts.
 */
export function rebind(
  settings: Settings,
  action: Action,
  code: string,
): { ok: boolean; settings: Settings; conflict?: Action; reason?: 'reserved' | 'unknown' } {
  if (!ACTIONS.includes(action) || typeof code !== 'string' || code.length === 0) {
    return { ok: false, settings: cloneSettings(settings), reason: 'unknown' };
  }
  if (action === 'pause' || code === 'Escape') {
    return { ok: false, settings: cloneSettings(settings), reason: 'reserved' };
  }

  const binds = copyBinds(settings.binds);
  const oldPrimary = binds[action][0] ?? defaultSettings().binds[action][0];
  const conflict = ACTIONS.find((other) => other !== action && binds[other].includes(code));
  binds[action] = [code, ...binds[action].slice(1).filter((oldCode) => oldCode !== code && oldCode !== oldPrimary)];

  if (conflict) {
    binds[conflict] = [
      oldPrimary,
      ...binds[conflict].filter((oldCode) => oldCode !== code && oldCode !== oldPrimary),
    ];
  }

  return conflict
    ? { ok: true, settings: { ...settings, binds }, conflict }
    : { ok: true, settings: { ...settings, binds } };
}

/** Restores only keyboard bindings, leaving audio and accessibility choices intact. */
export function resetBinds(settings: Settings): Settings {
  return { ...settings, binds: copyBinds(defaultSettings().binds) };
}

/** Converts KeyboardEvent.code values into concise text suitable for prompts. */
export function keyLabel(code: string): string {
  const arrows: Record<string, string> = {
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
  };
  if (arrows[code]) return arrows[code];
  if (code === 'ShiftLeft' || code === 'ShiftRight') return 'Shift';
  if (code === 'ControlLeft' || code === 'ControlRight') return 'Ctrl';
  if (code === 'AltLeft' || code === 'AltRight') return 'Alt';
  if (code === 'MetaLeft' || code === 'MetaRight') return 'Meta';
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^Numpad[0-9]$/.test(code)) return `Num ${code.slice(6)}`;
  return code;
}

/**
 * Gameplay-critical colours. Non-default palettes favour luminance and hue
 * contrasts that remain distinguishable for the named colour-vision type.
 */
export const PALETTES: Record<Palette, { danger: string; ally: string; pickup: string; telegraph: string; quest: string }> = {
  default: {
    danger: '#e36a6e',
    ally: '#4fb890',
    pickup: '#eab954',
    telegraph: '#ff8866',
    quest: '#f2cd78',
  },
  deuteranopia: {
    danger: '#d55e00',
    ally: '#0072b2',
    pickup: '#f0e442',
    telegraph: '#cc79a7',
    quest: '#56b4e9',
  },
  protanopia: {
    danger: '#e69f00',
    ally: '#0072b2',
    pickup: '#f0e442',
    telegraph: '#cc79a7',
    quest: '#56b4e9',
  },
  tritanopia: {
    danger: '#d7301f',
    ally: '#007f7b',
    pickup: '#f5f5f5',
    telegraph: '#e7298a',
    quest: '#66c2a5',
  },
};

export const TEXT_SCALE: Record<TextSize, number> = { small: 0.9, normal: 1, large: 1.2, xl: 1.45 };
