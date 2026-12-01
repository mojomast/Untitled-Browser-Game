// Input port for Pixel Knight Neon.
//
// This is the engine-neutral surface the game talks to for player input. The
// browser implementation (src/input.ts, Input: keyboard, mouse, gamepad, touch)
// is one adapter; another engine swaps in its own action map, and headless runs
// use the null source below. Keep this file pure: no value imports, no browser
// globals. Only `import type` is allowed.

import type { Action, Binds } from '../core/actions.ts';
import type { TouchAction } from '../core/types.ts';

/** A snapshot of the one-frame action edges the game reads each tick. */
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

/** A standard-layout pad fed in by headless checks. */
export type PadInject = { buttons: boolean[]; axes: number[] };

/** A single captured key or pad button, for the rebinding flow. */
export type CaptureEvent = { kind: 'key'; code: string } | { kind: 'pad'; index: number };

/** Concrete prompt family: last device's family, or an explicit preference. */
export type GlyphScheme = 'keyboard' | 'xbox' | 'playstation';
export type GlyphPref = 'auto' | GlyphScheme;

/**
 * The slice of a DOM canvas the input adapter touches: pointer events plus the
 * size used to turn mouse pixels into aim. Kept structural so the port imports
 * no DOM types; an HTMLElement satisfies it.
 */
export interface InputCanvas extends EventTarget {
  getBoundingClientRect(): { width: number; height: number };
}

/**
 * Everything the game needs from an input device. An adapter supplies edges,
 * held actions, aim, prompts and haptics; a headless run supplies
 * createNullInput(). Members are the ones src/game.ts actually reads.
 */
export interface InputSource {
  readonly device: 'key' | 'pad';
  readonly mappingStandard: boolean;
  readonly mx: number;
  readonly my: number;
  aimFresh: number;
  readonly gpAimX: number;
  readonly gpAimZ: number;
  gpAimFresh: number;

  attach(canvas: InputCanvas): void;
  setDeadzone(value: number): void;
  setBinds(binds: Record<string, string[]>): void;
  setBinds(binds: Binds): void;
  setGlyphScheme(pref: GlyphPref): void;
  setInjected(pad: PadInject | null): void;
  armCapture(fn: ((event: CaptureEvent) => void) | null): void;
  setStick(x: number, z: number): void;
  pulse(action: TouchAction): void;

  /** True while the action's key or pad button is held (charged heavy). */
  actionDown(action: Action): boolean;
  rumble(strong: number, weak: number, ms: number, enabled: boolean): void;

  /** Wish direction on the ground. +x east, +z south (toward camera). */
  wish(): { x: number; z: number };
  /** Edges since the previous endFrame, combining keyboard, mouse and gamepad. */
  edges(): Buttons;
  endFrame(): void;
  clearHeld(): void;
  canvasSize(): { w: number; h: number };
  gamepadId(): string;
  promptLine(): string;
}

function blankButtons(): Buttons {
  return {
    attack: false, heavy: false, dodge: false, spin: false, javelin: false, swapWeapon: false, interact: false,
    restart: false, grade: false, quality: false, shake: false, mute: false, start: false,
    pick1: false, pick2: false, pick3: false, pick4: false,
    menuLeft: false, menuRight: false, menuUp: false, menuDown: false, menuConfirm: false,
    riposte: false, grapple: false, map: false, pause: false, startBtn: false, journal: false,
  };
}

/** An idle input source for headless runs: nothing pressed, nothing aiming. */
export function createNullInput(): InputSource {
  return {
    device: 'key',
    mappingStandard: false,
    mx: 0,
    my: 0,
    aimFresh: 0,
    gpAimX: 0,
    gpAimZ: 0,
    gpAimFresh: 0,
    attach(): void {},
    setDeadzone(): void {},
    setBinds(): void {},
    setGlyphScheme(): void {},
    setInjected(): void {},
    armCapture(): void {},
    setStick(): void {},
    pulse(): void {},
    actionDown(): boolean { return false; },
    rumble(): void {},
    wish(): { x: number; z: number } { return { x: 0, z: 0 }; },
    edges(): Buttons { return blankButtons(); },
    endFrame(): void {},
    clearHeld(): void {},
    canvasSize(): { w: number; h: number } { return { w: 0, h: 0 }; },
    gamepadId(): string { return ''; },
    promptLine(): string { return ''; },
  };
}
