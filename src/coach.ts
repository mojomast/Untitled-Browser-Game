/** Contextual, replayable hints. One line at a time; dismissed by doing the thing. */

import type { KeyValueStore } from './ports/storage.ts';

const KEY = 'pixel_knight_neon_coach_v1';

export type CoachStep = 'move' | 'dodge' | 'strike' | 'riposte' | 'gate' | 'done';

const ORDER: readonly CoachStep[] = ['move', 'dodge', 'strike', 'riposte', 'gate', 'done'];

const COPY: Record<Exclude<CoachStep, 'done'>, string> = {
  move: 'Move with WASD, arrows, or the left stick. Aim with the mouse or the right stick.',
  dodge: 'Lanes and discs mark attacks. Dodge with Space. A perfect dodge slows time — the shape tells you where, not only the color.',
  strike: 'Click or J is a light string. Right click or K is the heavy. Hold the heavy to charge. C spins. Space cancels a swing.',
  riposte: 'Hits fill RIPOSTE. At full, Q cancels your swing and breaks poise. Taking a hit drains the meter.',
  gate: 'Clear the room, take the reward, then step into a north gate. The label shows the next room before you commit.',
};

export type CoachEvent = 'move' | 'dodge' | 'strike' | 'riposte' | 'gate';

export function loadCoach(store: KeyValueStore): CoachStep {
  try {
    const raw = store.getItem(KEY);
    if (raw && (ORDER as readonly string[]).includes(raw)) return raw as CoachStep;
  } catch {
    // Ignore unreadable storage.
  }
  return 'move';
}

export function saveCoach(step: CoachStep, store: KeyValueStore): void {
  try {
    store.setItem(KEY, step);
  } catch {
    // Ignore private-mode / quota failures.
  }
}

export function coachText(
  step: CoachStep,
  glyph?: { move: string; dodge: string; attack: string; heavy: string; spin: string; javelin: string; swap: string; riposte: string; grapple: string },
): string | null {
  if (step === 'done') return null;
  if (!glyph) return COPY[step];
  if (step === 'move') return `Move with ${glyph.move}. Aim with the mouse or the right stick.`;
  if (step === 'dodge') return `Lanes and discs mark attacks. Dodge with ${glyph.dodge}. A perfect dodge slows time — the shape tells you where, not only the color.`;
  if (step === 'strike') return `${glyph.attack} is a light string. ${glyph.heavy} is the heavy, hold it to charge. ${glyph.spin} spins. ${glyph.dodge} cancels a swing.`;
  if (step === 'riposte') return `Hits fill RIPOSTE. At full, ${glyph.riposte} cancels your swing, breaks poise, and staggers nearby foes.`;
  return 'Open doors are walked. Cyan curtains want a dash. Green walls want a climb. Gold rings want the hook.';
}

export function advanceCoach(step: CoachStep, event: CoachEvent): CoachStep {
  if (step !== event) return step;
  const idx = ORDER.indexOf(step);
  return ORDER[Math.min(ORDER.length - 1, idx + 1)];
}
