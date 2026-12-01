/**
 * Standard-layout gamepad helpers. Bindings live in localStorage.
 * Placeholder defaults, not locked in SPEC.md.
 */

import { defaultBinds, type Binds } from './core/actions.ts';
import { localStore } from './adapters/storage-local.ts';
import type { KeyValueStore } from './ports/storage.ts';

export { ACTIONS, ACTION_LABEL, defaultBinds, actionGlyph, keyGlyph, padGlyph } from './core/actions.ts';
export type { Action, Binds } from './core/actions.ts';

const BIND_KEY = 'pixel_knight_neon_binds_v2';

export function loadBinds(store: KeyValueStore = localStore): Binds {
  const base = defaultBinds();
  try {
    const raw = store.getItem(BIND_KEY);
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

export function saveBinds(binds: Binds, store: KeyValueStore): void {
  try {
    store.setItem(BIND_KEY, JSON.stringify(binds));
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
