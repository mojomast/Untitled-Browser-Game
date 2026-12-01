/**
 * Rootway's shard shop. This module is intentionally pure and import-free so
 * both the browser game and the headless Node tests can use it. Speaker, area,
 * and effect ids are stable keys; the wiring layer owns their side effects.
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
    id: 'dewdrop-flask',
    name: 'Dewdrop Flask',
    desc: 'Restores one heart when the path turns thorny.',
    price: 12,
    max: 3,
    kind: 'consumable',
    icon: '♥',
    effect: 'heal1',
  },
  {
    id: 'bark-ward',
    name: 'Bark Ward',
    desc: 'Raises a one-hit shield around your next careful step.',
    price: 18,
    max: 3,
    kind: 'consumable',
    icon: '◈',
    effect: 'shield1',
  },
  {
    id: 'foxfire-vial',
    name: 'Foxfire Vial',
    desc: 'Stokes your next combo with a brief critical-hit spark.',
    price: 24,
    max: 3,
    kind: 'consumable',
    icon: '✦',
    effect: 'crit10',
  },
  {
    id: 'heartroot-braid',
    name: 'Heartroot Braid',
    desc: 'A woven root blessing that adds one lasting heart.',
    price: 45,
    max: 2,
    kind: 'boon',
    icon: '❦',
    effect: 'maxhp1',
  },
  {
    id: 'mothwing-sigil',
    name: 'Mothwing Sigil',
    desc: 'Lends your blade a ten percent critical chance this run.',
    price: 48,
    max: 2,
    kind: 'boon',
    icon: '⋈',
    effect: 'crit10',
  },
  {
    id: 'sunlit-edge',
    name: 'Sunlit Edge',
    desc: 'Tempers strikes with ten percent more damage this run.',
    price: 55,
    max: 3,
    kind: 'boon',
    icon: '☀',
    effect: 'dmg10run',
  },
  {
    id: 'sun-dial-chart',
    name: 'Sun-Dial Chart',
    desc: "Reveals the garden's paths and landmarks on your map.",
    price: 70,
    max: 1,
    kind: 'trinket',
    icon: '⌖',
    effect: 'map',
  },
  {
    id: 'storyteller-compass',
    name: 'Storyteller Compass',
    desc: 'Points toward unread lore without revealing the words themselves.',
    price: 90,
    max: 1,
    kind: 'trinket',
    icon: '✧',
    effect: 'lorecompass',
  },
];

/** Tender Moss trades beside the tiny lamp in Rootway, a combat-free rest area. */
export const MERCHANT = {
  speaker: 'tender',
  area: 'root',
  name: "Tender Moss's Little Lamp Exchange",
  greet: [
    'Welcome, little fox. Bring me Sun Shards and browse whatever catches your eye.',
    'The roots carry stories, but I still trade in useful, honest things.',
    'No rush at my little lamp. Choose what will help you on the road ahead.',
  ],
  thanks: [
    'A fair trade. May it make your next path a little kinder.',
    'Carefully chosen, little fox. The garden will notice your good fortune.',
    'Thank you. I will keep your corner of the lamp burning.',
  ],
  broke: [
    'Keep your paws on those shards; this one costs a little more.',
    'Not quite enough yet. A few more foes or urns should fill your purse.',
    'The lamp does not extend credit, but there are always more shards outside.',
  ],
} as const;

export type Wallet = { shards: number; bought: Record<string, number> };

function whole(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

/** Creates a fresh save-friendly wallet; purchase counts never share objects. */
export function emptyWallet(shards = 0): Wallet {
  return { shards: whole(shards), bought: {} };
}

/**
 * Current unit price. Repeat purchases compound by 40%, NG+ cycles by 25%,
 * and one final rounding keeps every quoted price an integer number of shards.
 */
export function priceFor(item: ShopItem, cycle: number, boughtCount: number): number {
  const repeats = Math.pow(1.4, whole(boughtCount));
  const cycles = Math.pow(1.25, whole(cycle));
  return Math.round(item.price * repeats * cycles);
}

/**
 * Attempts one purchase without mutating the wallet or stock. Failed purchases
 * also return a fresh state, so callers can safely retain either result.
 */
export function buy(
  w: Wallet,
  id: string,
  cycle: number,
): { ok: boolean; state: Wallet; reason?: 'unknown' | 'funds' | 'soldout' } {
  const state: Wallet = { shards: whole(w.shards), bought: { ...w.bought } };
  const item = STOCK.find((entry) => entry.id === id);
  if (!item) return { ok: false, state, reason: 'unknown' };

  const owned = whole(state.bought[id] ?? 0);
  if (owned >= item.max) return { ok: false, state, reason: 'soldout' };

  const price = priceFor(item, cycle, owned);
  if (state.shards < price) return { ok: false, state, reason: 'funds' };

  state.shards -= price;
  state.bought[id] = owned + 1;
  return { ok: true, state };
}

/**
 * Conservative designed faucet: basic foe drops start at 2 shards and urns pay
 * 2, with no dedicated room-clear award yet. Three basic foe drops plus a
 * 2-shard clear cache therefore model 8 shards per room. Bosses, relics,
 * quests, charms, and title-upgrade multipliers deliberately stay excluded.
 */
export function expectedIncome(roomsCleared: number): number {
  return whole(roomsCleared) * 8;
}
