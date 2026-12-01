export type RunStats = {
  time: number;
  deaths: number;
  kills: number;
  killsByKind: Record<string, number>;
  damageTaken: number;
  lore: number;
  secrets: number;
  areas: number;
  maxCombo: number;
  bossDown: boolean;
  difficulty: string;
  cycle: number;
  perfectBoss: boolean;
};

export const LORE_TOTAL = 16;
export const SECRET_TOTAL = 7;
export const AREA_TOTAL = 26;

/** A fresh run has no unlockable progress. */
export function emptyStats(): RunStats {
  return {
    time: 0,
    deaths: 0,
    kills: 0,
    killsByKind: {},
    damageTaken: 0,
    lore: 0,
    secrets: 0,
    areas: 0,
    maxCombo: 0,
    bossDown: false,
    difficulty: 'normal',
    cycle: 0,
    perfectBoss: false,
  };
}

/** Format a run duration as m:ss, or h:mm:ss once it reaches an hour. */
export function formatTime(sec: number): string {
  const whole = Number.isFinite(sec) ? Math.max(0, Math.floor(sec)) : 0;
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const seconds = String(whole % 60).padStart(2, '0');
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${seconds}`;
  return `${minutes}:${seconds}`;
}

export type Achievement = {
  id: string;
  title: string;
  desc: string;
  icon: string;
  check: (s: RunStats) => boolean;
  hidden?: boolean;
};

const finished = (s: RunStats): boolean => s.bossDown;
const modeIs = (s: RunStats, mode: string): boolean => s.difficulty.toLowerCase() === mode;

/** Run-based challenges only: none of these can unlock from a new or abandoned run. */
export const ACHIEVEMENTS: readonly Achievement[] = [
  {
    id: 'first-dawn',
    title: 'First dawn',
    desc: 'Defeat the Sovereign and finish a run.',
    icon: '☀',
    check: finished,
  },
  {
    id: 'deathless-dawn',
    title: 'Deathless dawn',
    desc: 'Finish a run without dying.',
    icon: '◇',
    check: (s) => finished(s) && s.deaths === 0,
  },
  {
    id: 'hard-oath',
    title: 'Hard oath',
    desc: 'Finish a run on hard difficulty.',
    icon: '♦',
    check: (s) => finished(s) && modeIs(s, 'hard'),
  },
  {
    id: 'new-game-plus',
    title: 'Beyond the first dawn',
    desc: 'Finish a run in New Game+.',
    icon: '↻',
    check: (s) => finished(s) && s.cycle >= 1,
  },
  {
    id: 'swift-blade',
    title: 'Swift blade',
    desc: 'Finish a run in under 30 minutes.',
    icon: '➤',
    check: (s) => finished(s) && s.time < 1800,
  },
  {
    id: 'perfect-sovereign',
    title: 'Untouched crown',
    desc: 'Defeat the final boss without taking damage.',
    icon: '♛',
    hidden: true,
    check: (s) => finished(s) && s.perfectBoss,
  },
  {
    id: 'all-lore',
    title: 'Keeper of every page',
    desc: `Find all ${LORE_TOTAL} lore pages in one run.`,
    icon: '▤',
    check: (s) => s.lore >= LORE_TOTAL,
  },
  {
    id: 'all-secrets',
    title: 'No stone unturned',
    desc: `Find all ${SECRET_TOTAL} secrets in one run.`,
    icon: '✦',
    hidden: true,
    check: (s) => s.secrets >= SECRET_TOTAL,
  },
  {
    id: 'full-region',
    title: 'Crypt cartographer',
    desc: `Visit all ${AREA_TOTAL} areas in one run.`,
    icon: '⌘',
    check: (s) => s.areas >= AREA_TOTAL,
  },
  {
    id: 'combo-10',
    title: 'Neon rhythm',
    desc: 'Reach a 10-hit combo.',
    icon: '×',
    check: (s) => s.maxCombo >= 10,
  },
  {
    id: 'combo-25',
    title: 'Unbroken cadence',
    desc: 'Reach a 25-hit combo.',
    icon: '⚡',
    check: (s) => s.maxCombo >= 25,
  },
  {
    id: 'kills-100',
    title: 'Hundredfold',
    desc: 'Defeat 100 foes in one run.',
    icon: '†',
    check: (s) => s.kills >= 100,
  },
  {
    id: 'kills-300',
    title: 'Legion breaker',
    desc: 'Defeat 300 foes in one run.',
    icon: '♜',
    check: (s) => s.kills >= 300,
  },
  {
    id: 'story-finish',
    title: 'A gentler dawn',
    desc: 'Finish a run on story difficulty.',
    icon: '❦',
    check: (s) => finished(s) && modeIs(s, 'story'),
  },
  {
    id: 'damage-light',
    title: 'Light on your feet',
    desc: 'Finish a run after taking 20 damage or less.',
    icon: '❖',
    check: (s) => finished(s) && s.damageTaken <= 20,
  },
  {
    id: 's-rank',
    title: 'Sovereign of neon',
    desc: 'Earn an S rank by finishing swiftly and deathlessly.',
    icon: 'S',
    hidden: true,
    check: (s) => rank(s) === 'S',
  },
];

/** Return newly earned ids in display order, excluding ids already unlocked. */
export function evaluate(s: RunStats, unlocked: readonly string[]): string[] {
  const owned = new Set(unlocked);
  const earned: string[] = [];
  for (const achievement of ACHIEVEMENTS) {
    if (!owned.has(achievement.id) && achievement.check(s)) earned.push(achievement.id);
  }
  return earned;
}

/** S is a fast deathless clear; A and B allow increasingly slower, costlier clears. */
export function rank(s: RunStats): 'S' | 'A' | 'B' | 'C' {
  if (!s.bossDown) return 'C';
  if (s.deaths === 0 && s.time < 1800) return 'S';
  if (s.deaths <= 2 && s.time < 3600) return 'A';
  if (s.deaths <= 5 && s.time < 5400) return 'B';
  return 'C';
}

/** Rows shared by the results screen and any non-DOM recap. */
export function statsRows(s: RunStats): [string, string][] {
  const difficulty = s.difficulty.length > 0
    ? s.difficulty[0].toUpperCase() + s.difficulty.slice(1)
    : 'Normal';
  return [
    ['Time', formatTime(s.time)],
    ['Deaths', String(s.deaths)],
    ['Foes defeated', String(s.kills)],
    ['Damage taken', String(s.damageTaken)],
    ['Lore pages', String(s.lore)],
    ['Secrets', String(s.secrets)],
    ['Areas visited', String(s.areas)],
    ['Best combo', String(s.maxCombo)],
    ['Difficulty', difficulty],
    ['Cycle', s.cycle > 0 ? `New Game+ ${s.cycle}` : 'First run'],
    ['Rank', rank(s)],
  ];
}

export const CREDITS: readonly { role: string; name: string }[] = [
  { role: 'Game', name: 'Pixel Knight Neon' },
  { role: 'Design + code', name: 'Kyle Durepos with Cursor agents and the Kimi bee swarm' },
  { role: 'Engine', name: 'three.js r187 (MIT)' },
  { role: 'Art', name: "Kyle Durepos's assetrizz pixel_32 pack (MIT)" },
  { role: 'Audio', name: 'Procedural Web Audio' },
  { role: 'With gratitude', name: 'Thank you for playing' },
];
