import { EMPTY_GEAR, readGear, type WorldGear } from './gear.ts';
import type { QualityTier } from './core/types.ts';
import type { KeyValueStore } from './ports/storage.ts';

const META_KEY = 'pixel_knight_neon_meta_v1';
const OPTS_KEY = 'pixel_knight_neon_opts_v1';

export type MetaUpgradeKey = 'vitality' | 'keenEdge' | 'swiftBoots' | 'arcaneQuiver' | 'aegisWard' | 'focusDrill' | 'oathBrand';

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
  { key: 'focusDrill', name: 'Riposte Drill', desc: '+25% Riposte charge per rank', maxRank: 3, baseCost: 28, costStep: 22 },
  { key: 'oathBrand', name: 'Oath Brand', desc: 'Glass Vow costs 1 less Max HP', maxRank: 1, baseCost: 40, costStep: 0 },
];

export type MetaState = {
  shards: number;
  bestScore: number;
  dailyBest: Record<string, number>;
  runs: number;
  wins: number;
  bestCombo: number;
  upgrades: Record<MetaUpgradeKey, number>;
  /** Persistent exploration rewards, capped at 3. */
  healthShards: number;
  staminaShards: number;
  foundSecrets: string[];
  /** Furthest main-quest step finished in any run (0 = none). */
  questBest: number;
  /** Quest step ids whose intro line has been heard. */
  questHeard: string[];
  /** World pickups: Gale Dash and the Heart Locket. */
  gear: WorldGear;
};

export type AccessibilityOpts = {
  softShake: boolean;
  assistMode: boolean; // Hades-style optional 35% damage resistance
  highContrastTelegraphs: boolean;
  muted: boolean;
  quality: QualityTier;
  /** 0–1 master volume. Mute forces silence on top of this. */
  volume: number;
  reducedMotion: boolean;
  hudLarge: boolean;
  /** Show the on-screen stick even on a fine pointer. */
  touchAlways: boolean;
  /** Radial stick dead zone, about 0.05–0.45. */
  deadzone: number;
  rumble: boolean;
};

export function defaultMeta(): MetaState {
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
      focusDrill: 0,
      oathBrand: 0,
    },
    healthShards: 0,
    staminaShards: 0,
    foundSecrets: [],
    questBest: 0,
    questHeard: [],
    gear: { ...EMPTY_GEAR },
  };
}

function defaultOpts(): AccessibilityOpts {
  return {
    softShake: false,
    assistMode: false,
    highContrastTelegraphs: false,
    muted: false,
    quality: 'high',
    volume: 0.85,
    reducedMotion: false,
    hudLarge: false,
    touchAlways: false,
    deadzone: 0.18,
    rumble: true,
  };
}

export function loadMeta(store: KeyValueStore): MetaState {
  try {
    const raw = store.getItem(META_KEY);
    if (!raw) return defaultMeta();
    const parsed = JSON.parse(raw) as Partial<MetaState>;
    const base = defaultMeta();
    return {
      ...base,
      ...parsed,
      dailyBest: { ...base.dailyBest, ...(parsed.dailyBest ?? {}) },
      upgrades: { ...base.upgrades, ...(parsed.upgrades ?? {}) },
      healthShards: parsed.healthShards ?? 0,
      staminaShards: parsed.staminaShards ?? 0,
      foundSecrets: parsed.foundSecrets ?? [],
      questBest: typeof parsed.questBest === 'number' ? parsed.questBest : 0,
      questHeard: Array.isArray(parsed.questHeard) ? parsed.questHeard : [],
      gear: readGear(parsed.gear),
    };
  } catch {
    return defaultMeta();
  }
}

export function saveMeta(meta: MetaState, store: KeyValueStore): void {
  try {
    store.setItem(META_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function upgradeCost(def: MetaUpgradeDef, rank: number): number {
  return def.baseCost + rank * def.costStep;
}

export function buyUpgrade(meta: MetaState, key: MetaUpgradeKey, store: KeyValueStore): boolean {
  const def = META_UPGRADES.find((u) => u.key === key);
  if (!def) return false;
  const rank = meta.upgrades[key] ?? 0;
  if (rank >= def.maxRank) return false;
  const cost = upgradeCost(def, rank);
  if (meta.shards < cost) return false;
  meta.shards -= cost;
  meta.upgrades[key] = rank + 1;
  saveMeta(meta, store);
  return true;
}

export function recordRunResult(
  meta: MetaState,
  score: number,
  shardsEarned: number,
  maxCombo: number,
  won: boolean,
  dailySeed: string | null,
  store: KeyValueStore,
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
  saveMeta(meta, store);
}

export function loadOpts(store: KeyValueStore): AccessibilityOpts {
  try {
    const raw = store.getItem(OPTS_KEY);
    if (!raw) return defaultOpts();
    const parsed = JSON.parse(raw) as Partial<AccessibilityOpts>;
    return { ...defaultOpts(), ...parsed };
  } catch {
    return defaultOpts();
  }
}

export function saveOpts(opts: AccessibilityOpts, store: KeyValueStore): void {
  try {
    store.setItem(OPTS_KEY, JSON.stringify(opts));
  } catch {
    // Ignore storage failures
  }
}
