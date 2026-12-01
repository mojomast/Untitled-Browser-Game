import type { QualityTier } from './particles';

const META_KEY = 'pixel_knight_neon_meta_v1';
const OPTS_KEY = 'pixel_knight_neon_opts_v1';

export type MetaUpgradeKey = 'vitality' | 'keenEdge' | 'swiftBoots' | 'arcaneQuiver' | 'aegisWard';

export type MetaUpgradeDef = {
  key: MetaUpgradeKey;
  name: string;
  desc: string;
  maxRank: number;
  baseCost: number;
  costStep: number;
};

export const META_UPGRADES: readonly MetaUpgradeDef[] = [
  { key: 'vitality', name: 'Vitality', desc: '+1 Max HP per rank', maxRank: 3, baseCost: 25, costStep: 25 },
  { key: 'keenEdge', name: 'Keen Edge', desc: '+10% Crit chance per rank', maxRank: 3, baseCost: 30, costStep: 30 },
  { key: 'swiftBoots', name: 'Swift Boots', desc: '+8% Speed & -10% Dash CD', maxRank: 3, baseCost: 25, costStep: 25 },
  { key: 'arcaneQuiver', name: 'Arcane Quiver', desc: '-15% Javelin CD & +1 Pierce', maxRank: 3, baseCost: 30, costStep: 30 },
  { key: 'aegisWard', name: 'Aegis Ward', desc: 'Start every room with +1 Shield', maxRank: 1, baseCost: 55, costStep: 0 },
];

export type MetaState = {
  shards: number;
  bestScore: number;
  dailyBest: Record<string, number>;
  runs: number;
  wins: number;
  bestCombo: number;
  upgrades: Record<MetaUpgradeKey, number>;
};

export type AccessibilityOpts = {
  softShake: boolean;
  assistMode: boolean; // Hades-style optional 35% damage resistance
  highContrastTelegraphs: boolean;
  muted: boolean;
  quality: QualityTier;
};

function defaultMeta(): MetaState {
  return {
    shards: 0,
    bestScore: 0,
    dailyBest: {},
    runs: 0,
    wins: 0,
    bestCombo: 0,
    upgrades: {
      vitality: 0,
      keenEdge: 0,
      swiftBoots: 0,
      arcaneQuiver: 0,
      aegisWard: 0,
    },
  };
}

function defaultOpts(): AccessibilityOpts {
  return {
    softShake: false,
    assistMode: false,
    highContrastTelegraphs: false,
    muted: false,
    quality: 'high',
  };
}

export function loadMeta(): MetaState {
  try {
    const raw = localStorage.getItem(META_KEY);
    if (!raw) return defaultMeta();
    const parsed = JSON.parse(raw) as Partial<MetaState>;
    const base = defaultMeta();
    return {
      ...base,
      ...parsed,
      dailyBest: { ...base.dailyBest, ...(parsed.dailyBest ?? {}) },
      upgrades: { ...base.upgrades, ...(parsed.upgrades ?? {}) },
    };
  } catch {
    return defaultMeta();
  }
}

export function saveMeta(meta: MetaState): void {
  try {
    localStorage.setItem(META_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function upgradeCost(def: MetaUpgradeDef, rank: number): number {
  return def.baseCost + rank * def.costStep;
}

export function buyUpgrade(meta: MetaState, key: MetaUpgradeKey): boolean {
  const def = META_UPGRADES.find((u) => u.key === key);
  if (!def) return false;
  const rank = meta.upgrades[key] ?? 0;
  if (rank >= def.maxRank) return false;
  const cost = upgradeCost(def, rank);
  if (meta.shards < cost) return false;
  meta.shards -= cost;
  meta.upgrades[key] = rank + 1;
  saveMeta(meta);
  return true;
}

export function recordRunResult(
  meta: MetaState,
  score: number,
  shardsEarned: number,
  maxCombo: number,
  won: boolean,
  dailySeed: string | null,
): void {
  meta.runs += 1;
  if (won) meta.wins += 1;
  meta.shards += shardsEarned;
  if (score > meta.bestScore) meta.bestScore = score;
  if (maxCombo > meta.bestCombo) meta.bestCombo = maxCombo;
  if (dailySeed) {
    const prev = meta.dailyBest[dailySeed] ?? 0;
    if (score > prev) meta.dailyBest[dailySeed] = score;
  }
  saveMeta(meta);
}

export function loadOpts(): AccessibilityOpts {
  try {
    const raw = localStorage.getItem(OPTS_KEY);
    if (!raw) return defaultOpts();
    const parsed = JSON.parse(raw) as Partial<AccessibilityOpts>;
    return { ...defaultOpts(), ...parsed };
  } catch {
    return defaultOpts();
  }
}

export function saveOpts(opts: AccessibilityOpts): void {
  try {
    localStorage.setItem(OPTS_KEY, JSON.stringify(opts));
  } catch {
    // Ignore storage failures
  }
}
