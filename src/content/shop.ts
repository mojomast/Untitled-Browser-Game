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

export type Merchant = {
  speaker: string;
  area: string;
  name: string;
  greet: readonly string[];
  thanks: readonly string[];
  broke: readonly string[];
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

export const MERCHANT: Merchant = {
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
