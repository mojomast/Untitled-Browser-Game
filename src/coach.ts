/** Contextual, replayable hints. One line at a time; dismissed by doing the thing. */

const KEY = 'pixel_knight_neon_coach_v1';

export type CoachStep = 'move' | 'dodge' | 'strike' | 'riposte' | 'gate' | 'done';

const ORDER: readonly CoachStep[] = ['move', 'dodge', 'strike', 'riposte', 'gate', 'done'];

const COPY: Record<Exclude<CoachStep, 'done'>, string> = {
  move: 'Move with WASD, arrows, or the left stick. Aim with the mouse or the right stick.',
  dodge: 'Lanes and discs mark attacks. Dodge with Space. A perfect dodge slows time — the shape tells you where, not only the color.',
  strike: 'Click or J swings a 3-hit combo. Right click spins. E throws a javelin. Tab swaps Broadsword and Halberd.',
  riposte: 'Hits fill RIPOSTE. At full, press Q (or the Q button) to stagger nearby foes. Taking a hit drains the meter.',
  gate: 'Clear the room, take the reward, then step into a north gate. The label shows the next room before you commit.',
};

export type CoachEvent = 'move' | 'dodge' | 'strike' | 'riposte' | 'gate';

export function loadCoach(): CoachStep {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw && (ORDER as readonly string[]).includes(raw)) return raw as CoachStep;
  } catch {
    // Ignore unreadable storage.
  }
  return 'move';
}

export function saveCoach(step: CoachStep): void {
  try {
    localStorage.setItem(KEY, step);
  } catch {
    // Ignore private-mode / quota failures.
  }
}

export function coachText(
  step: CoachStep,
  glyph?: { move: string; dodge: string; attack: string; spin: string; javelin: string; swap: string; riposte: string; grapple: string },
): string | null {
  if (step === 'done') return null;
  if (!glyph) return COPY[step];
  if (step === 'move') return `Move with ${glyph.move}. Aim with the mouse or the right stick.`;
  if (step === 'dodge') return `Lanes and discs mark attacks. Dodge with ${glyph.dodge}. A perfect dodge slows time — the shape tells you where, not only the color.`;
  if (step === 'strike') return `${glyph.attack} swings a 3-hit combo. ${glyph.spin} spins. ${glyph.javelin} throws a javelin. ${glyph.swap} swaps Broadsword and Halberd.`;
  if (step === 'riposte') return `Hits fill RIPOSTE. At full, ${glyph.riposte} staggers nearby foes. Taking a hit drains the meter.`;
  return 'Open doors are walked. Cyan curtains want a dash. Green walls want a climb. Gold rings want the hook.';
}

export function advanceCoach(step: CoachStep, event: CoachEvent): CoachStep {
  if (step !== event) return step;
  const idx = ORDER.indexOf(step);
  return ORDER[Math.min(ORDER.length - 1, idx + 1)];
}
