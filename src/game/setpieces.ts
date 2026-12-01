// Set-piece arena data and the wave machine for the Little Fox Neon run.
//
// This module is deliberately PURE: it imports nothing (the approved arena
// test loads it directly with `node --experimental-strip-types`). Every area
// id, foe kind and charm id is hard-coded here and must stay in sync with
// `zones.ts` ZONES and `bestiary.ts` BESTIARY.
//
// Each set piece is a small combat story: a short intro, three escalating
// waves that ask different questions (ranged + tank, swarm, flankers), and a
// clear beat with a reward. Arenas sit on the rising part of the pacing curve
// (`pacing.ts` INTENSITY >= 0.4), never in a rest room and never in the final
// boss room. `hazard` is an optional short key the wiring layer may map to a
// room effect (roots, wind, tide, gust); the data itself stays effect-free.
//
// `ArenaRun` is the wiring-facing state machine. The caller reports how many
// foes are alive; the run emits each wave once, then the clear event, and
// drops the barrier. `reset()` puts it back to idle for a death retry.

export type Wave = {
  foes: { kind: string; count: number }[];
  delay: number;
};

export type SetPiece = {
  id: string;
  area: string;
  title: string;
  intro: string;
  outro: string;
  waves: Wave[];
  reward: { shards: number; item?: string };
  hazard?: string;
};

export type ArenaEvent =
  | { type: 'intro'; text: string }
  | { type: 'wave'; index: number; foes: Wave['foes'] }
  | { type: 'clear'; text: string; reward: SetPiece['reward'] };

export const SET_PIECES: readonly SetPiece[] = [
  {
    id: 'warren-uprising',
    area: 'burrows',
    title: 'Warren of the Soil Snapper',
    intro: 'The burrow door seals behind you. Soil Snappers rise, and something armored waits below.',
    outro: 'The warren settles. A warm shard-pouch and a thornbloom heart are yours.',
    waves: [
      {
        foes: [
          { kind: 'mole', count: 3 },
          { kind: 'sprite', count: 2 },
        ],
        delay: 0.5,
      },
      {
        foes: [
          { kind: 'snapper', count: 2 },
          { kind: 'sprite', count: 3 },
        ],
        delay: 1.5,
      },
      {
        foes: [
          { kind: 'snapper', count: 2 },
          { kind: 'mole', count: 2 },
          { kind: 'sprite', count: 1 },
          { kind: 'beetle', count: 1 },
        ],
        delay: 2.5,
      },
    ],
    reward: { shards: 40, item: 'thornbloom' },
    hazard: 'roots',
  },
  {
    id: 'gale-span-ambush',
    area: 'gale',
    title: 'Ambush on the Gale Span',
    intro: 'Wind pins the kite ribbon flat. Wisps gather at the gaps and moths dive from the sun.',
    outro: 'The wind falls quiet. A gale ribbon and a fistful of shards drift down to the stone.',
    waves: [
      {
        foes: [
          { kind: 'wisp', count: 2 },
          { kind: 'moth', count: 2 },
        ],
        delay: 0.8,
      },
      {
        foes: [
          { kind: 'wisp', count: 3 },
          { kind: 'lurker', count: 2 },
        ],
        delay: 1.8,
      },
      {
        foes: [
          { kind: 'moth', count: 4 },
          { kind: 'wisp', count: 2 },
          { kind: 'beetle', count: 1 },
        ],
        delay: 3,
      },
    ],
    reward: { shards: 55, item: 'gale' },
    hazard: 'wind',
  },
  {
    id: 'mire-starfall',
    area: 'mire',
    title: 'Starfall in the Mire',
    intro: 'The peat pools flare like struck mirrors. Snappers surface as glowcaps bloom.',
    outro: 'The constellations steady. Shards and a mirror buckler rise from the black water.',
    waves: [
      {
        foes: [
          { kind: 'thornling', count: 2 },
          { kind: 'mole', count: 2 },
        ],
        delay: 1,
      },
      {
        foes: [
          { kind: 'sprite', count: 3 },
          { kind: 'snapper', count: 2 },
        ],
        delay: 2,
      },
      {
        foes: [
          { kind: 'glowcap', count: 2 },
          { kind: 'thornling', count: 3 },
          { kind: 'snapper', count: 2 },
          { kind: 'beetle', count: 1 },
        ],
        delay: 3,
      },
    ],
    reward: { shards: 70, item: 'mirror' },
    hazard: 'tide',
  },
  {
    id: 'kite-cliff-stand',
    area: 'cliffs',
    title: 'Stand at Kite Cliff',
    intro: 'Bells ring along the ribbon. Stags lower their antlers while the wind carries wisps.',
    outro: 'The kite turns free again. A whirlwind fang and shards tumble onto the high ledge.',
    waves: [
      {
        foes: [
          { kind: 'moth', count: 3 },
          { kind: 'wisp', count: 2 },
        ],
        delay: 0.75,
      },
      {
        foes: [
          { kind: 'stag', count: 1 },
          { kind: 'wisp', count: 2 },
          { kind: 'moth', count: 1 },
        ],
        delay: 1.75,
      },
      {
        foes: [
          { kind: 'stag', count: 2 },
          { kind: 'moth', count: 3 },
          { kind: 'beetle', count: 1 },
        ],
        delay: 3.25,
      },
    ],
    reward: { shards: 90, item: 'whirlwind' },
    hazard: 'gust',
  },
];

export class ArenaRun {
  state: 'idle' | 'running' | 'done' = 'idle';
  sealed = false;

  intro: string;
  outro: string;
  reward: SetPiece['reward'];
  waves: Wave[];

  // Index of the next wave to spawn, and seconds waited since the arena
  // became empty (or since start for the opening wave).
  next: number;
  wait: number;

  constructor(sp: SetPiece) {
    this.intro = sp.intro;
    this.outro = sp.outro;
    this.reward = sp.reward;
    this.waves = sp.waves.slice();
    this.next = 0;
    this.wait = 0;
  }

  /** Seal the arena and return the intro beat. Starting while running is a no-op. */
  start(): ArenaEvent[] {
    if (this.state === 'running') return [];
    this.state = 'running';
    this.sealed = true;
    this.next = 0;
    this.wait = 0;
    return [{ type: 'intro', text: this.intro }];
  }

  /**
   * Advance the wave machine. `alive` is the current foe count reported by the
   * wiring layer. While any foe lives the delay clock stays reset; once the
   * arena is empty the next wave's delay ticks down and the wave spawns once.
   * After the last wave, an empty arena emits the clear and drops the barrier.
   */
  update(dt: number, alive: number): ArenaEvent[] {
    if (this.state !== 'running') return [];
    if (alive > 0) {
      this.wait = 0;
      return [];
    }

    this.wait += Number.isFinite(dt) && dt > 0 ? dt : 0;

    if (this.next < this.waves.length) {
      const wave = this.waves[this.next];
      if (this.wait < wave.delay) return [];
      this.next += 1;
      this.wait = 0;
      return [{ type: 'wave', index: this.next - 1, foes: wave.foes }];
    }

    this.state = 'done';
    this.sealed = false;
    return [{ type: 'clear', text: this.outro, reward: this.reward }];
  }

  /** Return to idle and unseal; used when the player dies mid-run. */
  reset(): void {
    this.state = 'idle';
    this.sealed = false;
    this.next = 0;
    this.wait = 0;
  }
}
