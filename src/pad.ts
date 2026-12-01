/**
 * Standard-layout gamepad helpers. Bindings live in localStorage.
 * Placeholder defaults, not locked in SPEC.md.
 */

const BIND_KEY = 'pixel_knight_neon_binds_v2';

export type Action =
  | 'attack'
  | 'heavy'
  | 'dodge'
  | 'spin'
  | 'javelin'
  | 'swap'
  | 'riposte'
  | 'grapple'
  | 'map'
  | 'pause'
  | 'confirm';

export type Binds = {
  keys: Record<Action, string>;
  pads: Record<Action, number>;
};

export const ACTIONS: readonly Action[] = [
  'attack', 'heavy', 'dodge', 'spin', 'javelin', 'swap', 'riposte', 'grapple', 'map', 'pause', 'confirm',
];

export const ACTION_LABEL: Record<Action, string> = {
  attack: 'Light attack',
  heavy: 'Heavy attack',
  dodge: 'Dodge',
  spin: 'Spin',
  javelin: 'Javelin',
  swap: 'Swap weapon',
  riposte: 'Riposte',
  grapple: 'Grapple',
  map: 'Map',
  pause: 'Pause',
  confirm: 'Confirm',
};

export function defaultBinds(): Binds {
  return {
    keys: {
      attack: 'KeyJ',
      heavy: 'KeyK',
      dodge: 'Space',
      spin: 'KeyC',
      javelin: 'KeyE',
      swap: 'Tab',
      riposte: 'KeyQ',
      grapple: 'KeyF',
      map: 'KeyM',
      pause: 'Escape',
      confirm: 'Enter',
    },
    pads: {
      // Shoulders carry the verbs you hit every second. Face buttons are the rest.
      attack: 7, // RT light
      heavy: 5, // RB heavy, hold to charge
      dodge: 4, // LB
      riposte: 6, // LT
      spin: 1, // B
      javelin: 3, // Y
      grapple: 2, // X
      confirm: 0, // A
      swap: 10, // L3
      map: 8, // View
      pause: 9, // Menu
    },
  };
}

export function loadBinds(): Binds {
  const base = defaultBinds();
  try {
    const raw = localStorage.getItem(BIND_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<Binds>;
    return {
      keys: { ...base.keys, ...(parsed.keys ?? {}) },
      pads: { ...base.pads, ...(parsed.pads ?? {}) },
    };
  } catch {
    return base;
  }
}

export function saveBinds(binds: Binds): void {
  try {
    localStorage.setItem(BIND_KEY, JSON.stringify(binds));
  } catch {
    // Ignore private-mode quota failures.
  }
}

/** Scaled radial dead zone. Values inside `dead` are zero; the rest rescale to 0–1. */
export function radial(x: number, y: number, dead: number): { x: number; y: number } {
  const mag = Math.hypot(x, y);
  if (mag <= dead || mag === 0) return { x: 0, y: 0 };
  const scaled = (Math.min(mag, 1) - dead) / (1 - dead) / mag;
  return { x: x * scaled, y: y * scaled };
}

const PAD_GLYPH = [
  'A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', 'Up', 'Down', 'Left', 'Right',
];

export function keyGlyph(code: string): string {
  if (code === 'Space') return 'Space';
  if (code === 'Escape') return 'Esc';
  if (code === 'Enter') return 'Enter';
  if (code === 'Tab') return 'Tab';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  return code;
}

export function padGlyph(index: number, standard: boolean): string {
  if (!standard) return `Btn ${index}`;
  return PAD_GLYPH[index] ?? `Btn ${index}`;
}

export function actionGlyph(action: Action, device: 'key' | 'pad', standard: boolean, binds: Binds): string {
  if (device === 'pad') return padGlyph(binds.pads[action], standard);
  return keyGlyph(binds.keys[action]);
}

type HapticActuator = {
  playEffect?: (type: string, params: Record<string, number>) => Promise<unknown>;
  effects?: readonly string[];
};

/** dual-rumble where the pad advertises it. Silent when the actuator is missing. */
export function pulseRumble(
  pad: Gamepad | null,
  strong: number,
  weak: number,
  ms: number,
  enabled: boolean,
): void {
  if (!pad || !enabled) return;
  const actuator = (pad as Gamepad & { vibrationActuator?: HapticActuator }).vibrationActuator;
  if (!actuator?.playEffect) return;
  if (actuator.effects && !actuator.effects.includes('dual-rumble')) return;
  void actuator.playEffect('dual-rumble', {
    startDelay: 0,
    duration: ms,
    strongMagnitude: Math.max(0, Math.min(1, strong)),
    weakMagnitude: Math.max(0, Math.min(1, weak)),
  }).catch(() => undefined);
}
