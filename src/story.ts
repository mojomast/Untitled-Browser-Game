/**
 * Story content and timing rules for Pixel Knight Neon.
 *
 * The data tables live in ./content/story.ts; this module re-exports them and
 * keeps the timing rules. It has no browser side effects, so the game,
 * dialogue UI, and Node test runner can all use it without a renderer or DOM.
 */

import { BARKS } from './content/story.ts';

export { BARKS };
export { SPEAKERS, SCRIPTS, AREA_CARDS, BARK_SPOTS } from './content/story.ts';
export type { Mood, Line, Speaker, AreaCard, BarkSpot } from './content/story.ts';

export const TEXT_SPEEDS = { slow: 30, normal: 45, fast: 60, instant: Infinity };

export type TextSpeed = keyof typeof TEXT_SPEEDS;

function punctuationPause(character: string): number {
  if (character === ',' || character === ';' || character === ':') return 0.12;
  if (character === '.' || character === '!' || character === '?') return 0.3;
  return 0;
}

/**
 * Seconds needed to reveal the whole string, including punctuation pauses.
 * Terminal punctuation has no following character, so it adds no extra pause.
 */
export function revealTime(text: string, cps: number): number {
  if (text.length === 0 || cps === Infinity) return 0;
  if (!Number.isFinite(cps) || cps <= 0) return Infinity;

  let time = 0;
  for (let i = 0; i < text.length; i += 1) {
    time += 1 / cps;
    if (i < text.length - 1) time += punctuationPause(text.charAt(i));
  }
  return time;
}

/**
 * Number of characters visible at an elapsed time. This walks the same
 * cumulative timeline as revealTime, so punctuation holds are monotonic and
 * revealCount(text, revealTime(text, cps), cps) is always text.length.
 */
export function revealCount(text: string, elapsed: number, cps: number): number {
  if (text.length === 0) return 0;
  if (cps === Infinity) return text.length;
  if (elapsed <= 0 || Number.isNaN(elapsed) || !Number.isFinite(cps) || cps <= 0) return 0;

  const timeSoFar = Number.isFinite(elapsed) ? elapsed : Infinity;
  let time = 0;
  for (let i = 0; i < text.length; i += 1) {
    time += 1 / cps;
    if (timeSoFar < time) return i;
    if (i < text.length - 1) time += punctuationPause(text.charAt(i));
  }
  return text.length;
}

type BarkState = {
  nextIndex: number;
  lastPickedAt: number | null;
  quiet: boolean;
};

/** Cycles each speaker's lines independently, with no random or shared timers. */
export class BarkScheduler {
  readonly cooldown: number;
  private readonly states = new Map<string, BarkState>();

  constructor(cooldown = 6) {
    this.cooldown = Math.max(0, cooldown);
  }

  pick(speaker: string, now: number): string | null {
    const lines = BARKS[speaker];
    if (!lines || lines.length === 0) return null;

    let state = this.states.get(speaker);
    if (!state) {
      state = { nextIndex: 0, lastPickedAt: null, quiet: false };
      this.states.set(speaker, state);
    }
    if (state.quiet) return null;
    if (state.lastPickedAt !== null && now - state.lastPickedAt < this.cooldown) return null;

    const line = lines[state.nextIndex]!;
    state.nextIndex = (state.nextIndex + 1) % lines.length;
    state.lastPickedAt = now;
    return line;
  }

  quiet(speaker: string): void {
    let state = this.states.get(speaker);
    if (!state) {
      state = { nextIndex: 0, lastPickedAt: null, quiet: false };
      this.states.set(speaker, state);
    }
    state.quiet = true;
  }
}
