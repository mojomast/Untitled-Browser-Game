// Pacing model for the Little Fox Neon run.
//
// This module is deliberately PURE: it has no imports at all (the approved
// pacing test loads it directly with `node --experimental-strip-types`), so
// every area id is hard-coded below and must stay in sync with
// `zones.ts` ZONES, `nav.ts` ZONE_LINKS and `quests.ts` QUESTS.
//
// Intensity is a rising sawtooth along the quest spine: calm hubs early, a
// peak at each boss, a quiet resolution beat after the Keeper, and the Moss
// Warden as the unique climax at exactly 1. Every peak (>= 0.7) touches a
// calm area (<= 0.4) so there is always a rest beat next to it.
//
// Area curve (0 calm .. 1 climax):
//
//   area     | intensity | role                         | rest? | reward
//   ---------+-----------+------------------------------+-------+---------------------------
//   court    | 0.15      | tutorial courtyard / hub     | yes   | Sun-dial secret
//   fen      | 0.32      | first combat + ability spine | no    | (no set-piece reward)
//   root     | 0.25      | lore + tender conversation   | yes   | Lore: the tender
//   burrows  | 0.45      | first branch, shrine         | no    | Warren shrine
//   orchard  | 0.40      | optional pounce wing         | no    | Windfall secret
//   gale     | 0.50      | optional glide wing          | no    | Gale-feather shortcut
//   mire     | 0.55      | optional sight wing          | no    | Starlit lore cache
//   cliffs   | 0.65      | high optional wing           | no    | Kite shrine
//   gloam    | 0.85      | Gloam Keeper peak            | no    | Moon-dark circle secret
//   hollow   | 0.35      | quiet resolution after Keeper| no    | Ember-hearth heal
//   boss     | 1.00      | Moss Warden finale (max)     | no    | Moss Warden bloom
//
// Rewards sit on the drops, never more than three rooms apart along the
// shortest walk between consecutive quest targets. Each peak is followed by
// `restDuration` seconds of held calm (Left 4 Dead style) so combat can
// breathe before the next tooth of the sawtooth.

export const INTENSITY: Readonly<Record<string, number>> = {
  court: 0.15,
  fen: 0.32,
  root: 0.25,
  burrows: 0.45,
  orchard: 0.4,
  gale: 0.5,
  mire: 0.55,
  cliffs: 0.65,
  gloam: 0.85,
  hollow: 0.35,
  bellmead: 0.36,
  hush: 0.26,
  saltglass: 0.58,
  boss: 1,
};

export const REST_AREAS: readonly string[] = ['court', 'root'];

export const REWARDS: Readonly<Record<string, string>> = {
  court: 'Sun-dial secret',
  root: 'Lore: the tender',
  burrows: 'Warren shrine',
  orchard: 'Windfall secret',
  gale: 'Gale-feather shortcut',
  mire: 'Starlit lore cache',
  cliffs: 'Kite shrine',
  gloam: 'Moon-dark circle secret',
  hollow: 'Ember-hearth heal',
  bellmead: 'Scent Trail',
  saltglass: 'Salt Hart',
  hush: 'Cloud Hop',
  boss: 'Moss Warden bloom',
};

// Longest run of consecutive path entries that carry no reward. An empty
// path has no gaps; a path of three unknown rooms returns 3.
export function rewardGap(path: readonly string[]): number {
  let longest = 0;
  let run = 0;
  for (const area of path) {
    if (Object.prototype.hasOwnProperty.call(REWARDS, area)) {
      run = 0;
    } else {
      run += 1;
      if (run > longest) longest = run;
    }
  }
  return longest;
}

export type DifficultyId = 'story' | 'normal' | 'hard';

export type Difficulty = {
  id: DifficultyId;
  name: string;
  blurb: string;
  foeHp: number;
  foeDamage: number;
  teleScale: number;
  heal: number;
};

// `teleScale` multiplies telegraph seconds: > 1 is a longer, kinder tell,
// < 1 is a faster but still readable (>= 0.75) tell on hard.
export const DIFFICULTIES: readonly Difficulty[] = [
  {
    id: 'story',
    name: 'Story',
    blurb: 'Gentle foes, generous healing, long tells to read every attack.',
    foeHp: 0.8,
    foeDamage: 0.5,
    teleScale: 1.35,
    heal: 1.5,
  },
  {
    id: 'normal',
    name: 'Normal',
    blurb: 'The intended curve: fair tells and a steady rest-and-peak rhythm.',
    foeHp: 1,
    foeDamage: 1,
    teleScale: 1,
    heal: 1,
  },
  {
    id: 'hard',
    name: 'Hard',
    blurb: 'Tougher foes, faster (still readable) tells, and scarcer healing.',
    foeHp: 1.35,
    foeDamage: 1.5,
    teleScale: 0.85,
    heal: 0.75,
  },
];

export function difficulty(id: string): Difficulty {
  for (const entry of DIFFICULTIES) {
    if (entry.id === id) return entry;
  }
  return DIFFICULTIES[1];
}

export type Mods = Difficulty & { cycle: number; eliteChance: number; remix: boolean };

// Each New Game+ cycle compounds the same multipliers: foe HP x1.25 and foe
// damage x1.15 per cycle, elite chance caps at 0.5, and `remix` lets the
// wiring layer swap in other bestiary kinds rather than only scaling numbers.
export function ngPlus(d: Difficulty, cycle: number): Mods {
  const safeCycle = Number.isFinite(cycle) ? Math.max(0, Math.floor(cycle)) : 0;
  if (safeCycle === 0) {
    return { ...d, cycle: 0, eliteChance: 0, remix: false };
  }
  return {
    ...d,
    cycle: safeCycle,
    foeHp: d.foeHp * Math.pow(1.25, safeCycle),
    foeDamage: d.foeDamage * Math.pow(1.15, safeCycle),
    eliteChance: Math.min(0.5, 0.2 * safeCycle),
    remix: true,
  };
}

function isRestArea(area: string): boolean {
  return REST_AREAS.indexOf(area) !== -1;
}

function intensityOf(area: string): number {
  const value = INTENSITY[area];
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

// Integer extra-foe cap for an area. Rest areas stay at 0 on every mode and
// cycle; otherwise the intensity-derived base (0..6) is scaled per difficulty
// with a floor, then one extra foe is added per NG+ cycle. Because both the
// base and the scaling are monotonic, the budget never falls as intensity
// rises.
export function foeBudget(area: string, diff: DifficultyId | string, cycle = 0): number {
  if (isRestArea(area)) return 0;
  const safeCycle = Number.isFinite(cycle) ? Math.max(0, Math.floor(cycle)) : 0;
  const base = Math.round(intensityOf(area) * 6);
  let scale = 1;
  if (diff === 'story') scale = 0.7;
  else if (diff === 'hard') scale = 1.3;
  return Math.floor(base * scale) + safeCycle;
}

// Seconds of calm to hold after a fight peak. Peaks (>= 0.7) get a 30..45 s
// breather that scales with how high the peak is; anything below is 0.
export function restDuration(intensity: number): number {
  if (!Number.isFinite(intensity) || intensity < 0.7) return 0;
  const t = Math.min(1, Math.max(0.7, intensity));
  return Math.round(30 + ((t - 0.7) / 0.3) * 15);
}
