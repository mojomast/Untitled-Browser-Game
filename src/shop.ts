/**
 * In-world Ember Shard economy. This module is deliberately pure and has no
 * imports, DOM access, storage, or renderer dependencies. The wiring layer
 * owns persistence and maps each item's `effect` key to a gameplay action.
 */

export type ShopKind = 'consumable' | 'boon' | 'trinket';

export type ShopItem = {
  id: string;
  name: string;
  desc: string;
  price: number;
  max: number;
  kind: ShopKind;
  icon: string;
  effect: string;
};

export const STOCK: readonly ShopItem[] = [
  {
    id: 'hearth-tonic',
    name: 'Hearth Tonic',
    desc: 'Restore one health pip. A warm draft for the road ahead.',
    price: 12,
    max: 3,
    kind: 'consumable',
    icon: '✚',
    effect: 'heal1',
  },
  {
    id: 'aegis-draught',
    name: 'Aegis Draught',
    desc: 'Gain one shield pip that can turn aside a single hit.',
    price: 18,
    max: 3,
    kind: 'consumable',
    icon: '◈',
    effect: 'shield1',
  },
  {
    id: 'riposte-philtre',
    name: 'Riposte Philtre',
    desc: 'Fill the Riposte meter, ready for one immediate counter.',
    price: 22,
    max: 3,
    kind: 'consumable',
    icon: '⚡',
    effect: 'riposte1',
  },
  {
    id: 'whetted-edge',
    name: 'Whetted Edge',
    desc: 'Gain ten percent more weapon damage for the current run.',
    price: 30,
    max: 3,
    kind: 'boon',
    icon: '⚔',
    effect: 'dmg10run',
  },
  {
    id: 'keen-eye-sigil',
    name: 'Keen Eye Sigil',
    desc: 'Gain ten percent more critical chance for the current run.',
    price: 28,
    max: 3,
    kind: 'boon',
    icon: '✦',
    effect: 'crit10',
  },
  {
    id: 'giantheart-charm',
    name: 'Giantheart Charm',
    desc: 'Gain one maximum health pip and heal it for the current run.',
    price: 42,
    max: 2,
    kind: 'boon',
    icon: '♥',
    effect: 'maxhp1',
  },
  {
    id: 'chart-of-halls',
    name: 'Chart of Halls',
    desc: 'Reveal the region map, including rooms you have not visited.',
    price: 55,
    max: 1,
    kind: 'trinket',
    icon: '▧',
    effect: 'map',
  },
  {
    id: 'lore-compass',
    name: 'Lore Compass',
    desc: 'Point toward undiscovered lore pages in the current region.',
    price: 65,
    max: 1,
    kind: 'trinket',
    icon: '⌖',
    effect: 'lorecompass',
  },
];

export const MERCHANT: {
  speaker: string;
  area: string;
  name: string;
  greet: readonly string[];
  thanks: readonly string[];
  broke: readonly string[];
} = {
  speaker: 'lamp_lighter',
  area: 'sanctuary',
  name: "Mira's Lantern Shelf",
  greet: [
    'Rest your blade, knight. My little shelf is open.',
    'Every shard can buy another chance. What do you need?',
  ],
  thanks: [
    'May that purchase keep your lantern burning.',
    'A fair trade. Come back after the next hall.',
  ],
  broke: [
    'Not enough shards yet. Clear another hall and return.',
    'I cannot extend credit, but the hearth is still free.',
  ],
};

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
