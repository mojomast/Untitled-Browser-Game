/** Keyboard + mouse + HTML5 Gamepad API (twin-stick aiming & menu navigation). */

import { loadBinds, pulseRumble, radial, type Action, type Binds } from './pad';
import type { TouchAction } from './core/types.ts';
import { detectScheme, glyphFor } from './qol';

type GlyphScheme = 'keyboard' | 'xbox' | 'playstation';
type GlyphPref = 'auto' | GlyphScheme;

const DEFAULT_KEY_BINDS: Record<string, string[]> = {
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

function isBinds(value: Binds | Record<string, string[]>): value is Binds {
  const maybe = value as Partial<Binds>;
  return typeof maybe.keys === 'object' && maybe.keys !== null
    && typeof maybe.pads === 'object' && maybe.pads !== null;
}

export type PadInject = { buttons: boolean[]; axes: number[] };
export type CaptureEvent = { kind: 'key'; code: string } | { kind: 'pad'; index: number };

export type Buttons = {
  attack: boolean;
  heavy: boolean;
  dodge: boolean;
  spin: boolean;
  javelin: boolean;
  swapWeapon: boolean;
  interact: boolean;
  restart: boolean;
  grade: boolean;
  quality: boolean;
  shake: boolean;
  mute: boolean;
  start: boolean;
  pick1: boolean;
  pick2: boolean;
  pick3: boolean;
  menuLeft: boolean;
  menuRight: boolean;
  menuConfirm: boolean;
  menuUp: boolean;
  menuDown: boolean;
  riposte: boolean;
  grapple: boolean;
  map: boolean;
  pause: boolean;
  /** Gamepad Start, separate from Escape so the title screen can begin a run. */
  startBtn: boolean;
  pick4: boolean;
  journal: boolean;
};

export type { TouchAction } from './core/types.ts';

export class Input {
  private held = new Set<string>();
  private pressed = new Set<string>();
  private canvas: HTMLElement | null = null;
  private prevGpButtons: boolean[] = [];
  private prevAxisX = 0;
  private prevAxisY = 0;
  private binds: Binds = loadBinds();
  private keyBinds: Record<string, string[]> = { ...DEFAULT_KEY_BINDS };
  private deadzone = 0.18;
  private glyphPref: GlyphPref = 'auto';
  private padScheme: GlyphScheme = 'keyboard';
  private injected: PadInject | null = null;
  private capture: ((event: CaptureEvent) => void) | null = null;
  device: 'key' | 'pad' = 'key';
  mappingStandard = true;
  private livePad: Gamepad | null = null;

  mx = 0;
  my = 0;
  aimFresh = 0;
  leftEdge = false;
  rightEdge = false;
  rightHeld = false;
  midEdge = false;
  gamepadConnected = false;
  gpAimX = 0;
  gpAimZ = 0;
  gpAimFresh = 0;

  private virt = {
    attack: false,
    heavy: false,
    dodge: false,
    spin: false,
    javelin: false,
    riposte: false,
    pause: false,
    wishX: 0,
    wishZ: 0,
  };

  /** On-screen stick. x east, z south, each about −1…1. */
  setStick(x: number, z: number): void {
    this.virt.wishX = x;
    this.virt.wishZ = z;
  }

  setBinds(binds: Record<string, string[]>): void;
  setBinds(binds: Binds): void;
  setBinds(binds: Binds | Record<string, string[]>): void {
    if (isBinds(binds)) {
      this.binds = binds;
      const merged: Record<string, string[]> = { ...this.keyBinds };
      for (const action of Object.keys(binds.keys) as Action[]) {
        const code = binds.keys[action];
        if (code) merged[action] = [code];
      }
      this.keyBinds = merged;
      return;
    }
    const merged: Record<string, string[]> = { ...DEFAULT_KEY_BINDS };
    for (const [action, codes] of Object.entries(binds)) {
      if (!Array.isArray(codes)) continue;
      const valid = codes.filter((code) => typeof code === 'string' && code.length > 0);
      if (valid.length > 0) merged[action] = valid;
    }
    this.keyBinds = merged;
    const keys = { ...this.binds.keys };
    for (const action of Object.keys(keys) as Action[]) {
      const code = this.keyBinds[action]?.[0];
      if (code) keys[action] = code;
    }
    this.binds = { ...this.binds, keys };
  }

  setGlyphScheme(pref: GlyphPref): void {
    this.glyphPref = pref;
  }

  /** Concrete prompt scheme: explicit preference, else last device's family. */
  glyphScheme(): GlyphScheme {
    if (this.glyphPref !== 'auto') return this.glyphPref;
    return this.device === 'pad' ? this.padScheme : 'keyboard';
  }

  glyph(action: string): string {
    return glyphFor(action, this.glyphScheme());
  }

  gamepadId(): string {
    return this.livePad?.id ?? '';
  }

  private keyDown(action: string, fallback?: string): boolean {
    const codes = this.keyBinds[action];
    if (codes) {
      for (const code of codes) if (this.held.has(code)) return true;
    }
    return fallback !== undefined && this.held.has(fallback);
  }

  private keyEdge(action: string, fallback?: string): boolean {
    const codes = this.keyBinds[action];
    if (codes) {
      for (const code of codes) if (this.pressed.has(code)) return true;
    }
    return fallback !== undefined && this.pressed.has(fallback);
  }

  setDeadzone(value: number): void {
    this.deadzone = Math.max(0.05, Math.min(0.45, value));
  }

  /** Headless checks feed a standard-layout pad here. A real pad wins when present. */
  setInjected(pad: PadInject | null): void {
    this.injected = pad;
  }

  armCapture(fn: ((event: CaptureEvent) => void) | null): void {
    this.capture = fn;
  }

  promptLine(): string {
    const g = (action: string) => this.glyph(action);
    if (this.device === 'pad') {
      return `Stick move · Right stick aim · ${g('attack')} light · ${g('heavy')} heavy (hold) · ${g('dodge')} dodge · ${g('riposte')} riposte · ${g('spin')} spin · ${g('javelin')} javelin · ${g('grapple')} grapple · ${g('map')} map · ${g('journal')} journal · ${g('pause')} pause`;
    }
    return `${g('moveUp')}${g('moveLeft')}${g('moveDown')}${g('moveRight')} move · Mouse aim · Click / ${g('attack')} light · Right click / ${g('heavy')} heavy · ${g('dodge')} dodge · ${g('riposte')} riposte · ${g('spin')} spin · ${g('javelin')} javelin · ${g('grapple')} grapple · ${g('map')} map · ${g('journal')} journal · ${g('pause')} pause`;
  }

  /** True while the bound key or pad button is held. Used for the charged heavy. */
  actionDown(action: Action): boolean {
    if (this.keyDown(action)) return true;
    if (action === 'heavy' && (this.rightHeld || this.rightEdge)) return true;
    const pad = this.activePad();
    const idx = this.binds.pads[action];
    return Boolean(pad?.buttons[idx]?.pressed);
  }

  rumble(strong: number, weak: number, ms: number, enabled: boolean): void {
    pulseRumble(this.livePad, strong, weak, ms, enabled);
  }

  pulse(action: TouchAction): void {
    if (action === 'attack') this.virt.attack = true;
    else if (action === 'heavy') this.virt.heavy = true;
    else if (action === 'dodge') this.virt.dodge = true;
    else if (action === 'spin') this.virt.spin = true;
    else if (action === 'javelin') this.virt.javelin = true;
    else if (action === 'riposte') this.virt.riposte = true;
    else this.virt.pause = true;
  }

  attach(canvas: HTMLElement): void {
    this.canvas = canvas;
    window.addEventListener('keydown', (e) => {
      // Allow typing in the seed input field without hijacking keys
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement
        || (e.target instanceof HTMLSelectElement && e.code !== 'Escape')) return;
      if (this.capture && e.code !== 'Escape') {
        e.preventDefault();
        const fn = this.capture;
        this.capture = null;
        fn({ kind: 'key', code: e.code });
        return;
      }
      if (e.code === 'Escape' && this.capture) this.capture = null;
      if (e.code === 'Space' || e.code === 'Tab' || e.code.startsWith('Arrow')) e.preventDefault();
      if (!this.held.has(e.code)) this.pressed.add(e.code);
      this.held.add(e.code);
      this.device = 'key';
    });
    window.addEventListener('keyup', (e) => this.held.delete(e.code));
    window.addEventListener('blur', () => {
      this.held.clear();
      this.pressed.clear();
    });
    window.addEventListener('mousemove', (e) => {
      this.mx = e.clientX;
      this.my = e.clientY;
      this.aimFresh = 1.6;
    });
    canvas.addEventListener('mousedown', (e) => {
      this.mx = e.clientX;
      this.my = e.clientY;
      this.aimFresh = 1.6;
      if (e.button === 0) this.leftEdge = true;
      if (e.button === 1) {
        e.preventDefault();
        this.midEdge = true;
      }
      if (e.button === 2) {
        this.rightEdge = true;
        this.rightHeld = true;
      }
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 2) this.rightHeld = false;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('gamepadconnected', () => {
      this.gamepadConnected = true;
    });
    window.addEventListener('gamepaddisconnected', () => {
      this.gamepadConnected = false;
    });
  }

  private activePad(): Gamepad | null {
    const pads = navigator.getGamepads?.() ?? [];
    for (const p of pads) {
      if (p && p.connected) {
        this.gamepadConnected = true;
        this.mappingStandard = p.mapping === 'standard';
        this.padScheme = detectScheme(p.id);
        this.livePad = p;
        return p;
      }
    }
    if (this.injected) {
      this.gamepadConnected = true;
      this.mappingStandard = true;
      this.padScheme = detectScheme('virtual-standard');
      const fake = {
        id: 'virtual-standard',
        index: 0,
        connected: true,
        mapping: 'standard',
        timestamp: performance.now(),
        axes: this.injected.axes.slice(),
        buttons: this.injected.buttons.map((pressed) => ({ pressed, touched: pressed, value: pressed ? 1 : 0 })),
        hapticActuators: [],
      } as unknown as Gamepad;
      this.livePad = fake;
      return fake;
    }
    this.livePad = null;
    return null;
  }

  isDown(code: string): boolean {
    return this.held.has(code);
  }

  /** Wish direction on the ground. +x east, +z south (toward camera). */
  wish(): { x: number; z: number } {
    const keyX = (this.keyDown('moveRight') ? 1 : 0) - (this.keyDown('moveLeft') ? 1 : 0);
    const keyZ = (this.keyDown('moveDown') ? 1 : 0) - (this.keyDown('moveUp') ? 1 : 0);
    if (keyX !== 0 || keyZ !== 0) this.device = 'key';

    let x = 0;
    let z = 0;
    const pad = this.activePad();
    let stickX = 0;
    let stickZ = 0;
    if (pad) {
      const moved = radial(pad.axes[0] ?? 0, pad.axes[1] ?? 0, this.deadzone);
      stickX = moved.x;
      stickZ = moved.y;
      if (stickX !== 0 || stickZ !== 0) this.device = 'pad';
      else {
        if (pad.buttons[14]?.pressed) stickX = -1;
        if (pad.buttons[15]?.pressed) stickX = 1;
        if (pad.buttons[12]?.pressed) stickZ = -1;
        if (pad.buttons[13]?.pressed) stickZ = 1;
        if (stickX !== 0 || stickZ !== 0) this.device = 'pad';
      }
      const aim = radial(pad.axes[2] ?? 0, pad.axes[3] ?? 0, Math.max(0.12, this.deadzone));
      if (aim.x !== 0 || aim.y !== 0) {
        const len = Math.hypot(aim.x, aim.y) || 1;
        this.gpAimX = aim.x / len;
        this.gpAimZ = aim.y / len;
        this.gpAimFresh = 1.4;
        this.device = 'pad';
      }
    }
    if (this.device === 'pad') {
      x = stickX;
      z = stickZ;
    } else {
      x = keyX;
      z = keyZ;
    }
    if (x === 0 && z === 0 && Math.hypot(this.virt.wishX, this.virt.wishZ) > 0.16) {
      x = this.virt.wishX;
      z = this.virt.wishZ;
    }
    const mag = Math.hypot(x, z);
    if (mag > 1) return { x: x / mag, z: z / mag };
    return { x, z };
  }

  /** Edges since previous endFrame, combining keyboard, mouse, and gamepad. */
  edges(): Buttons {
    const pad = this.activePad();
    const prevButtons = this.prevGpButtons;
    const gpEdge = (idx: number): boolean => {
      if (!pad) return false;
      const cur = Boolean(pad.buttons[idx]?.pressed);
      const prev = Boolean(prevButtons[idx]);
      return cur && !prev;
    };

    if (this.capture && pad) {
      for (let i = 0; i < pad.buttons.length; i++) {
        if (gpEdge(i)) {
          const fn = this.capture;
          this.capture = null;
          this.prevGpButtons = pad.buttons.map((b) => Boolean(b.pressed));
          fn({ kind: 'pad', index: i });
          return this.blank();
        }
      }
    }

    let gpAxisLeft = false;
    let gpAxisRight = false;
    let gpAxisUp = false;
    let gpAxisDown = false;
    if (pad) {
      const ax = pad.axes[0] ?? 0;
      const ay = pad.axes[1] ?? 0;
      const dirX = ax < -0.55 ? -1 : ax > 0.55 ? 1 : 0;
      const dirY = ay < -0.55 ? -1 : ay > 0.55 ? 1 : 0;
      if (dirX !== 0 && dirX !== this.prevAxisX) {
        if (dirX < 0) gpAxisLeft = true;
        else gpAxisRight = true;
      }
      if (dirY !== 0 && dirY !== this.prevAxisY) {
        if (dirY < 0) gpAxisUp = true;
        else gpAxisDown = true;
      }
      this.prevAxisX = dirX;
      this.prevAxisY = dirY;
      if (gpEdge(0) || gpEdge(1) || gpEdge(2) || gpEdge(3) || gpEdge(11) || dirX !== 0 || dirY !== 0) this.device = 'pad';
    } else {
      this.prevAxisX = 0;
      this.prevAxisY = 0;
    }

    const boundKey = (action: string) => this.keyEdge(action);
    const boundPad = (action: Action) => gpEdge(this.binds.pads[action]);

    const attack = this.leftEdge || boundKey('attack') || boundPad('attack') || this.virt.attack;
    const heavy = this.rightEdge || boundKey('heavy') || boundPad('heavy') || this.virt.heavy;
    const spin = boundKey('spin') || boundPad('spin') || this.virt.spin;
    const dodge = boundKey('dodge') || boundPad('dodge') || this.virt.dodge;
    const javelin = this.midEdge || boundKey('javelin') || boundPad('javelin') || this.virt.javelin;
    const swapWeapon = boundKey('swap') || boundPad('swap');
    const interact = boundKey('interact') || gpEdge(0);
    const gpAnyStart = gpEdge(0) || gpEdge(2) || gpEdge(9);

    if (pad) {
      this.prevGpButtons = pad.buttons.map((b) => Boolean(b.pressed));
    } else {
      this.prevGpButtons = [];
    }

    const start = this.pressed.size > 0 || this.leftEdge || this.rightEdge || gpAnyStart;
    return {
      attack,
      heavy,
      dodge,
      spin,
      javelin,
      swapWeapon,
      interact,
      restart: boundKey('restart'),
      grade: boundKey('grade'),
      quality: boundKey('quality'),
      shake: boundKey('shake'),
      mute: boundKey('mute'),
      start,
      pick1: boundKey('pick1'),
      pick2: boundKey('pick2'),
      pick3: boundKey('pick3'),
      pick4: boundKey('pick4'),
      menuLeft: boundKey('menuLeft') || gpEdge(14) || gpAxisLeft,
      menuRight: boundKey('menuRight') || gpEdge(15) || gpAxisRight,
      menuUp: boundKey('menuUp') || gpEdge(12) || gpAxisUp,
      menuDown: boundKey('menuDown') || gpEdge(13) || gpAxisDown,
      menuConfirm: boundKey('confirm') || boundPad('confirm'),
      riposte: boundKey('riposte') || boundPad('riposte') || this.virt.riposte,
      grapple: boundKey('grapple') || boundPad('grapple'),
      map: boundKey('map') || boundPad('map'),
      pause: boundKey('pause') || boundPad('pause') || this.virt.pause,
      startBtn: gpEdge(9),
      journal: boundKey('journal') || gpEdge(11),
    };
  }

  private blank(): Buttons {
    return {
      attack: false, heavy: false, dodge: false, spin: false, javelin: false, swapWeapon: false, interact: false,
      restart: false, grade: false, quality: false, shake: false, mute: false, start: false,
      pick1: false, pick2: false, pick3: false, pick4: false,
      menuLeft: false, menuRight: false, menuUp: false, menuDown: false, menuConfirm: false,
      riposte: false, grapple: false, map: false, pause: false, startBtn: false, journal: false,
    };
  }

  endFrame(): void {
    this.pressed.clear();
    this.leftEdge = false;
    this.rightEdge = false;
    this.midEdge = false;
    this.virt.attack = false;
    this.virt.heavy = false;
    this.virt.dodge = false;
    this.virt.spin = false;
    this.virt.javelin = false;
    this.virt.riposte = false;
    this.virt.pause = false;
  }

  clearHeld(): void {
    this.held.clear();
    this.pressed.clear();
    this.leftEdge = false;
    this.rightEdge = false;
    this.midEdge = false;
  }

  canvasSize(): { w: number; h: number } {
    const r = this.canvas?.getBoundingClientRect();
    return { w: r?.width || window.innerWidth, h: r?.height || window.innerHeight };
  }
}
