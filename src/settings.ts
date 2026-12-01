export const ACTIONS = [
  'attack',
  'heavy',
  'dodge',
  'spin',
  'javelin',
  'swap',
  'riposte',
  'grapple',
  'interact',
  'map',
  'journal',
  'confirm',
  'moveUp',
  'moveDown',
  'moveLeft',
  'moveRight',
  'restart',
  'grade',
  'quality',
  'shake',
  'mute',
  'pick1',
  'pick2',
  'pick3',
  'pick4',
  'menuUp',
  'menuDown',
  'menuLeft',
  'menuRight',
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
  binds: Record<Action, string[]>;
};

const DEFAULT_BINDS: Record<Action, readonly string[]> = {
  attack: ['KeyJ'],
  heavy: ['KeyK'],
  dodge: ['Space', 'ShiftLeft', 'ShiftRight'],
  spin: ['KeyC'],
  javelin: ['KeyE', 'KeyL'],
  swap: ['Tab', 'KeyC'],
  riposte: ['KeyQ'],
  grapple: ['KeyF'],
  interact: ['KeyE', 'Enter'],
  map: ['KeyM'],
  journal: ['KeyB'],
  confirm: ['Enter', 'Space'],
  moveUp: ['KeyW', 'ArrowUp'],
  moveDown: ['KeyS', 'ArrowDown'],
  moveLeft: ['KeyA', 'ArrowLeft'],
  moveRight: ['KeyD', 'ArrowRight'],
  restart: ['KeyR'],
  grade: ['KeyP'],
  quality: ['KeyV'],
  shake: ['KeyG'],
  mute: ['KeyN'],
  pick1: ['Digit1'],
  pick2: ['Digit2'],
  pick3: ['Digit3'],
  pick4: ['Digit4'],
  menuUp: ['ArrowUp'],
  menuDown: ['ArrowDown'],
  menuLeft: ['ArrowLeft'],
  menuRight: ['ArrowRight'],
  pause: ['Escape'],
};

function cloneBinds(binds: Record<Action, readonly string[]>): Record<Action, string[]> {
  const copy = {} as Record<Action, string[]>;
  for (const action of ACTIONS) copy[action] = [...binds[action]];
  return copy;
}

/** Returns a completely independent settings object, including every bind array. */
export function defaultSettings(): Settings {
  return {
    v: 1,
    master: 0.85,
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
    binds: cloneBinds(DEFAULT_BINDS),
  };
}

function recordValue(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function volumeValue(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || Number.isNaN(value)) return fallback;
  return Math.max(0, Math.min(1, value));
}

function booleanValue(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function enumValue<T extends string>(value: unknown, choices: readonly T[], fallback: T): T {
  return typeof value === 'string' && choices.includes(value as T) ? value as T : fallback;
}

/** Parses persisted JSON or an object, discarding malformed values without throwing. */
export function parseSettings(raw: unknown): Settings {
  const base = defaultSettings();
  let decoded: unknown = raw;
  if (typeof raw === 'string') {
    try {
      decoded = JSON.parse(raw) as unknown;
    } catch {
      return base;
    }
  }
  const value = recordValue(decoded);
  if (!value) return base;

  base.master = volumeValue(value.master, base.master);
  base.music = volumeValue(value.music, base.music);
  base.sfx = volumeValue(value.sfx, base.sfx);
  base.shake = booleanValue(value.shake, base.shake);
  base.palette = enumValue(value.palette, ['default', 'deuteranopia', 'protanopia', 'tritanopia'], base.palette);
  base.textSize = enumValue(value.textSize, ['small', 'normal', 'large', 'xl'], base.textSize);
  base.damageNumbers = booleanValue(value.damageNumbers, base.damageNumbers);
  base.questTracker = booleanValue(value.questTracker, base.questTracker);
  base.glyphs = enumValue(value.glyphs, ['auto', 'keyboard', 'xbox', 'playstation'], base.glyphs);
  base.holdToSkip = booleanValue(value.holdToSkip, base.holdToSkip);
  base.reducedMotion = booleanValue(value.reducedMotion, base.reducedMotion);

  const savedBinds = recordValue(value.binds);
  if (savedBinds) {
    for (const action of ACTIONS) {
      if (action === 'pause') continue;
      const candidate = savedBinds[action];
      if (!Array.isArray(candidate)) continue;
      const codes = [...new Set(candidate.filter((code): code is string => (
        typeof code === 'string' && code.length > 0 && code !== 'Escape'
      )))];
      if (codes.length > 0) base.binds[action] = codes;
    }
  }
  base.binds.pause = ['Escape'];
  return base;
}

export function serializeSettings(settings: Settings): string {
  return JSON.stringify(settings);
}

export type RebindResult = {
  ok: boolean;
  settings: Settings;
  conflict?: Action;
  reason?: 'reserved' | 'unknown';
};

/**
 * Makes a code primary without mutating the input. Any other action using that
 * code receives the old primary, so a conflict becomes a visible key swap.
 */
export function rebind(settings: Settings, action: Action, code: string): RebindResult {
  if (!ACTIONS.includes(action) || typeof code !== 'string' || code.length === 0) {
    return { ok: false, settings, reason: 'unknown' };
  }
  if (action === 'pause' || code === 'Escape') {
    return { ok: false, settings, reason: 'reserved' };
  }

  const source = settings.binds[action] ?? DEFAULT_BINDS[action];
  if (source[0] === code) {
    return { ok: true, settings: { ...settings, binds: cloneBinds(settings.binds) } };
  }

  const oldPrimary = source[0] ?? DEFAULT_BINDS[action][0] ?? 'Unassigned';
  const conflicts = ACTIONS.filter((other) => other !== action && settings.binds[other]?.includes(code));
  const next: Settings = { ...settings, binds: cloneBinds(settings.binds) };
  next.binds[action] = [
    code,
    ...source.filter((existing, index) => index > 0 && existing !== code && existing !== oldPrimary),
  ];
  for (const conflict of conflicts) {
    next.binds[conflict] = [
      oldPrimary,
      ...settings.binds[conflict].filter((existing) => existing !== code && existing !== oldPrimary),
    ];
  }
  return { ok: true, settings: next, conflict: conflicts[0] };
}

export function resetBinds(settings: Settings): Settings {
  return { ...settings, binds: cloneBinds(DEFAULT_BINDS) };
}

/** Short, display-ready names for KeyboardEvent.code values. */
export function keyLabel(code: string): string {
  const labels: Record<string, string> = {
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
    ShiftLeft: 'Shift',
    ShiftRight: 'Shift',
    ControlLeft: 'Ctrl',
    ControlRight: 'Ctrl',
    AltLeft: 'Alt',
    AltRight: 'Alt',
    MetaLeft: 'Meta',
    MetaRight: 'Meta',
    Space: 'Space',
    Tab: 'Tab',
    Enter: 'Enter',
    Escape: 'Esc',
    Backspace: 'Backspace',
    Delete: 'Delete',
    Home: 'Home',
    End: 'End',
    PageUp: 'Page up',
    PageDown: 'Page down',
  };
  const known = labels[code];
  if (known) return known;
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  return code;
}

export const PALETTES: Record<Palette, {
  danger: string;
  ally: string;
  pickup: string;
  telegraph: string;
  quest: string;
}> = {
  default: {
    danger: '#ff5a4a',
    ally: '#7ce8ff',
    pickup: '#ffd966',
    telegraph: '#ffb15a',
    quest: '#7cffd6',
  },
  deuteranopia: {
    danger: '#e68632',
    ally: '#4db8ff',
    pickup: '#ffe066',
    telegraph: '#e78ad9',
    quest: '#c7b9ff',
  },
  protanopia: {
    danger: '#f28e2b',
    ally: '#2ba6de',
    pickup: '#ffe45e',
    telegraph: '#d65db1',
    quest: '#f2f5ff',
  },
  tritanopia: {
    danger: '#ef476f',
    ally: '#06d6a0',
    pickup: '#ffd166',
    telegraph: '#ff8fc7',
    quest: '#f8edeb',
  },
};

export const TEXT_SCALE: Record<TextSize, number> = {
  small: 0.9,
  normal: 1,
  large: 1.2,
  xl: 1.45,
};
