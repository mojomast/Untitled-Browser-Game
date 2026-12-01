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

export function coachText(step: CoachStep): string | null {
  if (step === 'done') return null;
  return COPY[step];
}

export function advanceCoach(step: CoachStep, event: CoachEvent): CoachStep {
  if (step !== event) return step;
  const idx = ORDER.indexOf(step);
  return ORDER[Math.min(ORDER.length - 1, idx + 1)];
}
