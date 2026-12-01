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
