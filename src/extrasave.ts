import { emptyWallet, STOCK } from './shop.ts';
import type { Wallet } from './shop.ts';
import { emptySide, parseSide, SIDE_QUESTS } from './sidequests.ts';
import type { SideState } from './sidequests.ts';
import { SET_PIECES } from './setpieces.ts';

export const EXTRA_KEY = 'pixel-knight-neon-extra-v1';

export type ExtraSave = {
  v: 1;
  wallet: Wallet;
  side: SideState;
  arenas: string[];
  items: string[];
};

export function emptyExtra(): ExtraSave {
  return { v: 1, wallet: emptyWallet(0), side: emptySide(), arenas: [], items: [] };
}

function nonNegativeInteger(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : 0;
}

function uniqueStrings(value: unknown, known?: ReadonlySet<string>): string[] {
  if (!Array.isArray(value)) return [];
  const result: string[] = [];
  const seen = new Set<string>();
  for (const entry of value) {
    if (typeof entry !== 'string' || seen.has(entry) || (known && !known.has(entry))) continue;
    seen.add(entry);
    result.push(entry);
  }
  return result;
}

export function parseExtra(raw: string | null): ExtraSave {
  const fallback = emptyExtra();
  if (raw === null || raw.length === 0) return fallback;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return fallback;
    const record = parsed as Record<string, unknown>;
    if (record.v !== 1) return fallback;

    const walletRecord = typeof record.wallet === 'object' && record.wallet !== null && !Array.isArray(record.wallet)
      ? record.wallet as Record<string, unknown>
      : {};
    const stockIds = new Set(STOCK.map((item) => item.id));
    const bought: Record<string, number> = {};
    const boughtRecord = typeof walletRecord.bought === 'object' && walletRecord.bought !== null && !Array.isArray(walletRecord.bought)
      ? walletRecord.bought as Record<string, unknown>
      : {};
    for (const [id, count] of Object.entries(boughtRecord)) {
      if (!stockIds.has(id) || id === '__proto__' || id === 'prototype' || id === 'constructor') continue;
      if (typeof count !== 'number' || !Number.isInteger(count) || count < 0) continue;
      bought[id] = count;
    }

    let side = emptySide();
    try {
      side = parseSide(typeof record.side === 'string' ? record.side : JSON.stringify(record.side ?? null));
    } catch {
      side = emptySide();
    }

    return {
      v: 1,
      wallet: { shards: nonNegativeInteger(walletRecord.shards), bought },
      side,
      arenas: uniqueStrings(record.arenas, new Set(SET_PIECES.map((arena) => arena.id))),
      items: uniqueStrings(record.items),
    };
  } catch {
    return fallback;
  }
}

export function serializeExtra(save: ExtraSave): string {
  return JSON.stringify(save);
}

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

const EFFECT_PLANS: Readonly<Record<string, EffectPlan>> = {
  heal1: { heal: 1 },
  shield1: { shield: 1 },
  riposte1: { riposte: 100 },
  dmg10run: { dmg: 0.1 },
  crit10: { crit: 0.1 },
  maxhp1: { maxHp: 1, heal: 1 },
  map: { revealMap: true },
  lorecompass: { loreCompass: true },
};

export function effectPlan(effect: string): EffectPlan {
  return { ...(EFFECT_PLANS[effect] ?? {}) };
}

export const KNOWN_ITEMS: readonly string[] = [...new Set([
  ...SIDE_QUESTS.map((quest) => quest.reward.item).filter((item): item is string => typeof item === 'string'),
  ...SET_PIECES.map((arena) => arena.reward.item).filter((item): item is string => typeof item === 'string'),
  ...STOCK.filter((item) => item.kind === 'trinket').map((item) => item.id),
])];
