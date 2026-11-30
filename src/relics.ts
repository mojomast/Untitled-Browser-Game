import { feelBonus } from './tune';
import type { Meta } from './meta';

export type RelicId =
  | 'edge'
  | 'glass'
  | 'thorn'
  | 'shadow'
  | 'greed'
  | 'magnet'
  | 'wind'
  | 'candle'
  | 'coin'
  | 'dervish';

export type Relic = {
  id: RelicId;
  name: string;
  blurb: string;
  icon: string;
};

export const RELICS: readonly Relic[] = [
  { id: 'edge', name: 'Ember Edge', blurb: 'Sword hits harder.', icon: 'items/ruby.png' },
  { id: 'glass', name: 'Glass Bell', blurb: 'Hits harder. You are easier to cut.', icon: 'items/sapphire.png' },
  { id: 'thorn', name: 'Thorn Carapace', blurb: 'Getting hit bursts thorns.', icon: 'items/emerald.png' },
  { id: 'shadow', name: 'Long Shadow', blurb: 'The dodge roll stays invulnerable longer.', icon: 'items/amethyst.png' },
  { id: 'greed', name: 'Greed Lens', blurb: 'More embers. Foes have more health.', icon: 'items/coin.png' },
  { id: 'magnet', name: 'Magnet Ring', blurb: 'Embers fly to you, and count for more with Greed.', icon: 'items/ring.png' },
  { id: 'wind', name: 'Second Wind', blurb: 'Once a run, a killing blow leaves you at 1.', icon: 'items/pearl.png' },
  { id: 'candle', name: 'Crit Candle', blurb: 'Every third hit flares.', icon: 'items/book.png' },
  { id: 'coin', name: "Shopkeep's Coin", blurb: 'The stall charges 3 less.', icon: 'items/coin.png' },
  { id: 'dervish', name: 'Spin Scholar', blurb: 'The spin returns faster and hits harder.', icon: 'items/necklace.png' },
];

export function relicById(id: RelicId): Relic {
  return RELICS.find((relic) => relic.id === id)!;
}

/** Named pairs. The numbers land in applyLoadout, not in a second system. */
export function synergyNames(owned: readonly RelicId[]): string[] {
  const has = (id: RelicId) => owned.includes(id);
  const names: string[] = [];
  if (has('edge') && has('candle')) names.push('Cinder');
  if (has('glass') && has('thorn')) names.push('Spite');
  if (has('shadow') && has('dervish')) names.push('Dervish');
  if (has('greed') && has('magnet')) names.push('Hoard');
  return names;
}

export function applyLoadout(owned: readonly RelicId[], meta: Meta): void {
  feelBonus.iframe = meta.roll ? 0.06 : 0;
  feelBonus.spinCd = 0;
  feelBonus.dodgeCd = 0;
  feelBonus.damage = meta.edge ? 1 : 0;
  feelBonus.spinDamage = 0;
  feelBonus.glass = 0;
  feelBonus.thorns = 0;
  feelBonus.critEvery = 0;
  feelBonus.emberGain = 1;
  feelBonus.shopCut = 0;
  feelBonus.secondWind = 0;
  feelBonus.magnet = 0;
  feelBonus.greedHp = 0;

  for (const id of owned) {
    if (id === 'edge') feelBonus.damage += 1;
    if (id === 'glass') {
      feelBonus.damage += 1;
      feelBonus.glass = 1;
    }
    if (id === 'thorn') feelBonus.thorns = 1;
    if (id === 'shadow') feelBonus.iframe += 0.08;
    if (id === 'greed') {
      feelBonus.emberGain += 0.5;
      feelBonus.greedHp = 1;
    }
    if (id === 'magnet') feelBonus.magnet = 1.6;
    if (id === 'wind') feelBonus.secondWind = 1;
    if (id === 'candle') feelBonus.critEvery = 3;
    if (id === 'coin') feelBonus.shopCut = 3;
    if (id === 'dervish') {
      feelBonus.spinCd -= 0.28;
      feelBonus.spinDamage += 1;
    }
  }
  if (owned.includes('edge') && owned.includes('candle')) feelBonus.damage += 1;
  if (owned.includes('glass') && owned.includes('thorn')) feelBonus.thorns = 2;
  if (owned.includes('shadow') && owned.includes('dervish')) {
    feelBonus.iframe += 0.04;
    feelBonus.spinCd -= 0.1;
  }
  if (owned.includes('greed') && owned.includes('magnet')) feelBonus.emberGain += 0.5;
}
