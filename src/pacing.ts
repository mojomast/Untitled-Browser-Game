/**
 * Run pacing: a designed intensity curve, rest beats, reward cadence, difficulty
 * modes and New Game Plus. Pure data + maths, no imports at all, so it can be
 * unit-tested with node's type stripping and swapped out without touching the
 * scene graph.
 *
 * The area ids are hard-coded on purpose (this module must not import
 * region.ts): keep this table in step with `AREAS` in src/region.ts.
 *
 * Intensity is a rising sawtooth along the quest line
 * (cloister -> crypt -> rookery -> belfry -> bell-spire -> sanctum):
 * calm early rooms, a spike at each elite/miniboss, a rest before the climax,
 * and the Sovereign's Sanctum as the unique maximum of 1.
 */

/**
 * One intensity value 0..1 per area id. Rises along the critical path, forms a
 * sawtooth (every peak >= 0.7 touches a rest <= 0.4), and the single boss room
 * is exactly 1 and the unique maximum.
 *
 * Area            Kind         Intensity  Beat
 * --------------- ------------ ---------- -----------------------------
 * courtyard       courtyard    0.15       safe hub / start
 * cloister        crypt        0.22       grant: Phase Step (low tooth)
 * well            well         0.05       Moonwell breather
 * forge           forge        0.38       first real combat step
 * crypt           crypt        0.35       grant: Rook Climb (quiet)
 * rookery         elite        0.72       grant: Grappling Hook (spike)
 * belfry          elite        0.75       miniboss: Chain Seneschal
 * sanctum         boss         1.00       final climax (unique max)
 * sanctuary       sanctuary    0.05       rest: Lantern Sanctuary
 * vault           puzzle       0.18       puzzle valley / health secret
 * gauntlet        elite        0.78       elite: Obsidian Gauntlet
 * cinder-foundry  forge        0.55       side-wing combat
 * cinder-cooling  puzzle       0.03       rest: Cooling Gallery shrine
 * cinder-cache    forge        0.50       secret cache
 * sunken-undercroft crypt      0.38       optional descent
 * sunken-mosaic   puzzle       0.02       rest: Tide Mosaic
 * sunken-cache    crypt        0.45       secret cache
 * bell-spire      elite        0.85       miniboss: second Seneschal
 * bell-chapel     sanctuary    0.04       rest: Silent Clapper Chapel
 * bell-cache      courtyard    0.48       secret cache
 * ossuary-garden  courtyard    0.40       optional garden
 * ossuary-memorial courtyard   0.01       rest: White Root Memorial
 * ossuary-cache   crypt        0.52       secret cache
 * gale-aerie      elite        0.68       miniboss: Gale Harrier
 * gale-loft       puzzle       0.07       rest: Windrelight Loft
 * saltglass-cache crypt        0.44       secret cache behind the Hook
 */
export const INTENSITY: Readonly<Record<string, number>> = {
  courtyard: 0.15,
  cloister: 0.22,
  well: 0.05,
  forge: 0.38,
  crypt: 0.35,
  rookery: 0.72,
  belfry: 0.75,
  sanctum: 1,
  sanctuary: 0.05,
  vault: 0.18,
  gauntlet: 0.78,
  'cinder-foundry': 0.55,
  'cinder-cooling': 0.03,
  'cinder-cache': 0.5,
  'sunken-undercroft': 0.38,
  'sunken-mosaic': 0.02,
  'sunken-cache': 0.45,
  'bell-spire': 0.85,
  'bell-chapel': 0.04,
  'bell-cache': 0.48,
  'ossuary-garden': 0.4,
  'ossuary-memorial': 0.01,
  'ossuary-cache': 0.52,
  'gale-aerie': 0.68,
  'gale-loft': 0.07,
  'saltglass-cache': 0.44,
};

/**
 * Safe rooms where the director holds threats down. Every sanctuary-kind area
 * must appear here; each is calm (intensity <= 0.3) and gets a foe budget of 0.
 * Extra shrine/puzzle rooms are included so a run regularly finds a breather.
 */
export const REST_AREAS: readonly string[] = [
  'sanctuary',
  'bell-chapel',
  'well',
  'cinder-cooling',
  'sunken-mosaic',
  'ossuary-memorial',
  'gale-loft',
];

/**
 * Area -> short reward label. Rewards sit on the drops between teeth (abilities,
 * shards, secrets, shrine heals, lore caches) so no walk between quest targets
 * leaves more than three rooms in a row empty. Minibosses and the final boss
 * carry their reward in the encounter itself, so they are intentionally absent.
 */
export const REWARDS: Readonly<Record<string, string>> = {
  courtyard: 'Sundial shrine',
  cloister: 'Phase Step ability',
  well: 'Moonwell pact',
  forge: 'Magma lore cache',
  crypt: 'Rook Climb ability',
  rookery: 'Grappling Hook ability',
  sanctuary: 'Hearth heal',
  vault: 'Health shard secret',
  gauntlet: 'Obsidian lore cache',
  'cinder-foundry': 'Cinder lore cache',
  'cinder-cooling': 'Cooling shrine',
  'cinder-cache': 'Ember health secret',
  'sunken-undercroft': 'Sunken lore cache',
  'sunken-mosaic': 'Tide lore cache',
  'sunken-cache': 'Stamina shard secret',
  'bell-spire': 'Skybridge lore cache',
  'bell-chapel': 'Chapel heal',
  'bell-cache': 'Rope stamina secret',
  'ossuary-garden': 'Ossuary lore cache',
  'ossuary-memorial': 'Memorial shrine',
  'ossuary-cache': 'Marrow health secret',
  'gale-loft': 'Gale Dash upgrade',
  'saltglass-cache': 'Heart Locket upgrade',
};

/**
 * Longest run of consecutive path entries that are not rewarded. A gap of 3 or
 * less means the player meets something new (or a heal) at least every fourth
 * room along the route.
 */
export function rewardGap(path: readonly string[]): number {
  let longest = 0;
  let run = 0;
  for (const id of path) {
    if (Object.hasOwn(REWARDS, id)) {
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
  /** One line, <= 80 characters, shown under the mode name. */
  blurb: string;
  /** Multiplier on foe health. */
  foeHp: number;
  /** Multiplier on foe damage. */
  foeDamage: number;
  /** Multiplier on telegraph wind-up time (>1 is longer and fairer). */
  teleScale: number;
  /** Multiplier on shrine / campfire healing. */
  heal: number;
};

/** The three hand-tuned difficulty modes, in menu order. */
export const DIFFICULTIES: readonly Difficulty[] = [
  {
    id: 'story',
    name: 'Story',
    blurb: 'Gentler foes, longer tells and generous heals for a first run.',
    foeHp: 0.8,
    foeDamage: 0.5,
    teleScale: 1.35,
    heal: 1.5,
  },
  {
    id: 'normal',
    name: 'Normal',
    blurb: "The intended knight's trial: fair tells, steady pressure.",
    foeHp: 1,
    foeDamage: 1,
    teleScale: 1,
    heal: 1,
  },
  {
    id: 'hard',
    name: 'Hard',
    blurb: 'Aggressive foes and short tells for a seasoned knight.',
    foeHp: 1.35,
    foeDamage: 1.5,
    teleScale: 0.85,
    heal: 0.75,
  },
];

const NORMAL: Difficulty = DIFFICULTIES[1];

/** Look up a mode by id; unknown ids fall back to Normal. */
export function difficulty(id: string): Difficulty {
  return DIFFICULTIES.find((mode) => mode.id === id) ?? NORMAL;
}

export type Mods = Difficulty & {
  /** New Game Plus cycle, 0 for a fresh run. */
  cycle: number;
  /** Chance of swapping a spawn for an elite remix (0..0.5). */
  eliteChance: number;
  /** True once NG+ should remix the bestiary mix, not just scale numbers. */
  remix: boolean;
};

/**
 * Scale a difficulty for a New Game Plus cycle. Cycle 0 is the plain mode with
 * no elites and no remix; each later cycle adds 25% foe health, 15% foe damage,
 * a growing elite chance (capped at 0.5) and turns on bestiary remixing.
 */
export function ngPlus(d: Difficulty, cycle: number): Mods {
  const c = Math.max(0, Math.floor(cycle));
  if (c === 0) {
    return { ...d, cycle: 0, eliteChance: 0, remix: false };
  }
  return {
    ...d,
    foeHp: d.foeHp * Math.pow(1.25, c),
    foeDamage: d.foeDamage * Math.pow(1.15, c),
    cycle: c,
    eliteChance: Math.min(0.5, 0.2 * c),
    remix: true,
  };
}

/**
 * Extra foes the director may add to an area, as an integer cap.
 * - Rest areas are always 0, on every difficulty and cycle.
 * - Otherwise round(intensity * 6), scaled by mode (story 0.7, normal 1,
 *   hard 1.3) and floored, then +1 per NG+ cycle.
 * - Monotonic in intensity, so hard is never easier than normal.
 */
export function foeBudget(area: string, diff: DifficultyId | string, cycle = 0): number {
  if (REST_AREAS.includes(area)) return 0;
  const scale = diff === 'story' ? 0.7 : diff === 'hard' ? 1.3 : 1;
  const intensity = INTENSITY[area] ?? 0;
  const base = Math.round(intensity * 6);
  const scaled = Math.floor(base * scale);
  const c = Math.max(0, Math.floor(cycle));
  return Math.max(0, scaled + c);
}

/**
 * Seconds the director should hold the calm after a fight peak (Left 4 Dead
 * style). Peaks of 0.7 and above get a 30-45 s breather that grows with the
 * intensity; quieter beats return 0 immediately.
 *
 * Peak (0.7 -> 30 s, 0.8 -> 35 s, 0.9 -> 40 s, 1.0 -> 45 s)
 */
export function restDuration(intensity: number): number {
  if (!(intensity >= 0.7)) return 0;
  const t = Math.min(1, (intensity - 0.7) / 0.3);
  return Math.round(30 + t * 15);
}
