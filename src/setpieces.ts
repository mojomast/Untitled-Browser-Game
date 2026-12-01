/**
 * Hand-authored arena encounters for the four elite areas.
 *
 * This module is pure data and a small state machine: it has no DOM
 * access, timers, or renderer dependencies. The wiring layer owns spawning,
 * barriers, hazards, and granting rewards. Item rewards use ids from relics.ts.
 */

import type { SetPiece, Wave } from './content/setpieces.ts';

export { SET_PIECES } from './content/setpieces.ts';
export type { SetPiece, Wave } from './content/setpieces.ts';

export type ArenaEvent =
  | { type: 'intro'; text: string }
  | { type: 'wave'; index: number; foes: Wave['foes'] }
  | { type: 'clear'; text: string; reward: SetPiece['reward'] };

/**
 * Drives one attempt at a set piece. Wave indices are zero-based. The caller
 * reports the current living foe count and applies each wave event before the
 * next update. Only one event is emitted per update, so a newly spawned wave
 * cannot be cleared by the same frame that created it.
 */
export class ArenaRun {
  state: 'idle' | 'running' | 'done' = 'idle';
  sealed = false;

  private readonly setPiece: SetPiece;
  private nextWaveIndex = 0;
  private delayElapsed = 0;

  constructor(sp: SetPiece) {
    this.setPiece = sp;
  }

  /** Starts an idle attempt. A running or completed attempt must be reset first. */
  start(): ArenaEvent[] {
    if (this.state !== 'idle') return [];
    this.state = 'running';
    this.sealed = true;
    this.nextWaveIndex = 0;
    this.delayElapsed = 0;
    return [{ type: 'intro', text: this.setPiece.intro }];
  }

  update(dt: number, alive: number): ArenaEvent[] {
    if (this.state !== 'running') return [];

    if (alive !== 0) {
      this.delayElapsed = 0;
      return [];
    }
    if (dt > 0) this.delayElapsed += dt;

    const wave = this.setPiece.waves[this.nextWaveIndex];
    if (wave === undefined) {
      this.state = 'done';
      this.sealed = false;
      this.delayElapsed = 0;
      return [{ type: 'clear', text: this.setPiece.outro, reward: this.setPiece.reward }];
    }

    if (this.delayElapsed < wave.delay) return [];

    const index = this.nextWaveIndex;
    this.nextWaveIndex += 1;
    this.delayElapsed = 0;
    return [{ type: 'wave', index, foes: wave.foes }];
  }

  /** Abandons the attempt and drops the barrier, ready for a fresh start. */
  reset(): void {
    this.state = 'idle';
    this.sealed = false;
    this.nextWaveIndex = 0;
    this.delayElapsed = 0;
  }
}
