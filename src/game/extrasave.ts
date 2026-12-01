import type { Wallet } from './shop';
import type { SideState } from './sidequests';

export const EXTRA_KEY = 'little-fox-neon-extra-v1';

export type ExtraSave = {
  v: 1;
  wallet: Wallet;
  side: SideState;
  arenas: string[];
  items: string[];
};

export type EffectPlan = {
  heal?: number;
  shield?: number;
  maxHp?: number;
  crit?: number;
  dmg?: number;
  riposte?: number;
  speed?: number;
  revealMap?: boolean;
  loreCompass?: boolean;
};

const STOCK_IDS = new Set([
  'dewdrop-flask',
  'bark-ward',
  'foxfire-vial',
  'heartroot-braid',
  'mothwing-sigil',
  'sunlit-edge',
  'sun-dial-chart',
  'storyteller-compass',
]);

const ARENA_IDS = new Set(['warren-uprising', 'gale-span-ambush', 'mire-starfall', 'kite-cliff-stand']);
const SIDE_COUNTS: Readonly<Record<string, number>> = {
  'keeper-manual-pages': 3,
  'captain-fen-snappers': 4,
  'tender-warren-lamp': 1,
  'orchard-moth-hunt': 5,
  'lamp-cliff-arena': 1,
};

export const KNOWN_ITEMS: readonly string[] = ['thornbloom', 'gale', 'mirror', 'whirlwind'];

function emptyWallet(shards: number): Wallet {
  return { shards, bought: {} };
}

function emptySide(): SideState {
  return { accepted: [], done: [], progress: {} };
}

export function emptyExtra(): ExtraSave {
  return { v: 1, wallet: emptyWallet(0), side: emptySide(), arenas: [], items: [] };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nonNegativeInteger(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && Number.isInteger(value) && value >= 0 ? value : 0;
}

function knownSideIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const result: string[] = [];
  const seen = new Set<string>();
  for (const entry of value) {
    if (typeof entry !== 'string' || !Object.hasOwn(SIDE_COUNTS, entry) || seen.has(entry)) continue;
    seen.add(entry);
    result.push(entry);
  }
  return result;
}

function parseSideData(value: unknown): SideState {
  if (!isRecord(value)) return emptySide();
  const progress: Record<string, number> = {};
  if (isRecord(value.progress)) {
    for (const id of Object.keys(value.progress)) {
      if (!Object.hasOwn(SIDE_COUNTS, id)) continue;
      const count = SIDE_COUNTS[id];
      if (count === undefined) continue;
      const entry = value.progress[id];
      if (typeof entry !== 'number' || !Number.isFinite(entry) || entry <= 0) continue;
      progress[id] = Math.min(count, Math.floor(entry));
    }
  }
  return { accepted: knownSideIds(value.accepted), done: knownSideIds(value.done), progress };
}

function parseWallet(value: unknown): Wallet {
  if (!isRecord(value)) return emptyWallet(0);
  const bought: Record<string, number> = {};
  if (isRecord(value.bought)) {
    for (const id of Object.keys(value.bought)) {
      if (!STOCK_IDS.has(id)) continue;
      const count = value.bought[id];
      if (typeof count !== 'number' || !Number.isFinite(count) || !Number.isInteger(count) || count < 0) continue;
      bought[id] = count;
    }
  }
  return { shards: nonNegativeInteger(value.shards), bought };
}

function knownArenas(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const result: string[] = [];
  const seen = new Set<string>();
  for (const entry of value) {
    if (typeof entry !== 'string' || !ARENA_IDS.has(entry) || seen.has(entry)) continue;
    seen.add(entry);
    result.push(entry);
  }
  return result;
}

function stringItems(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const result: string[] = [];
  const seen = new Set<string>();
  for (const entry of value) {
    if (typeof entry !== 'string' || seen.has(entry)) continue;
    seen.add(entry);
    result.push(entry);
  }
  return result;
}

export function parseExtra(raw: string | null): ExtraSave {
  if (typeof raw !== 'string' || raw.length === 0) return emptyExtra();
  try {
    const data: unknown = JSON.parse(raw);
    if (!isRecord(data) || data.v !== 1) return emptyExtra();
    return {
      v: 1,
      wallet: parseWallet(data.wallet),
      side: parseSideData(data.side),
      arenas: knownArenas(data.arenas),
      items: stringItems(data.items),
    };
  } catch {
    return emptyExtra();
  }
}

export function serializeExtra(s: ExtraSave): string {
  return JSON.stringify(s);
}

export function effectPlan(effect: string): EffectPlan {
  switch (effect) {
    case 'heal1':
      return { heal: 1 };
    case 'shield1':
      return { shield: 1 };
    case 'crit10':
      return { crit: 0.1 };
    case 'maxhp1':
      return { maxHp: 1 };
    case 'dmg10run':
      return { dmg: 0.1 };
    case 'map':
      return { revealMap: true };
    case 'lorecompass':
      return { loreCompass: true };
    default:
      return {};
  }
}
