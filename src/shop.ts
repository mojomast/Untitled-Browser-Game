/**
 * In-world Ember Shard economy. This module is deliberately pure and has no
 * DOM access, storage, or renderer dependencies. The wiring layer
 * owns persistence and maps each item's `effect` key to a gameplay action.
 */

import { STOCK } from './content/shop.ts';
import type { ShopItem } from './content/shop.ts';

export { STOCK, MERCHANT } from './content/shop.ts';
export type { Merchant, ShopItem, ShopKind } from './content/shop.ts';

export type Wallet = {
  shards: number;
  bought: Record<string, number>;
};

export type BuyReason = 'unknown' | 'funds' | 'soldout';

export type BuyResult = {
  ok: boolean;
  state: Wallet;
  reason?: BuyReason;
};

function wholeNonNegative(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

/** Create an independent purchase ledger with no stock bought. */
export function emptyWallet(shards = 0): Wallet {
  return { shards: wholeNonNegative(shards), bought: {} };
}

/**
 * Price after repeat purchases and New Game Plus cycles. Repeat purchases
 * compound at 40% and cycles at 25%; the final price is rounded once.
 */
export function priceFor(item: ShopItem, cycle: number, boughtCount: number): number {
  const repeats = wholeNonNegative(boughtCount);
  const ngCycle = wholeNonNegative(cycle);
  return Math.round(item.price * Math.pow(1.4, repeats) * Math.pow(1.25, ngCycle));
}

/** Attempt one purchase without changing the supplied wallet or its ledger. */
export function buy(w: Wallet, id: string, cycle: number): BuyResult {
  const item = STOCK.find((entry) => entry.id === id);
  if (!item) return { ok: false, state: w, reason: 'unknown' };

  const boughtCount = wholeNonNegative(w.bought[id] ?? 0);
  if (boughtCount >= item.max) return { ok: false, state: w, reason: 'soldout' };

  const price = priceFor(item, cycle, boughtCount);
  if (!Number.isFinite(w.shards) || w.shards < price) {
    return { ok: false, state: w, reason: 'funds' };
  }

  return {
    ok: true,
    state: {
      shards: w.shards - price,
      bought: { ...w.bought, [id]: boughtCount + 1 },
    },
  };
}

/**
 * Conservative planning estimate for the existing faucet: a normal room clear
 * pays 12 shards and two common foes pay 5 each. It deliberately excludes
 * elite, boss, well and victory awards plus relic/oath multipliers.
 */
export function expectedIncome(roomsCleared: number): number {
  const rooms = wholeNonNegative(roomsCleared);
  const roomClearShards = 12;
  const expectedCommonFoeShards = 2 * 5;
  return rooms * (roomClearShards + expectedCommonFoeShards);
}
