/**
 * Combat feel, weapon stances, camera, and roguelite run numbers for Pilot E2.
 * Placeholder tuning values — not locked in SPEC.md.
 */

export type WeaponId = 'sword' | 'halberd';

export type WeaponSpec = {
  id: WeaponId;
  name: string;
  icon: string;
  swingDur: [number, number, number];
  damage: [number, number, number];
  range: [number, number, number];
  arc: [number, number, number];
  lunge: number;
  knockback: number;
  spinDmg: number;
  spinRange: number;
};

export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  sword: {
    id: 'sword',
    name: 'Knight Broadsword',
    icon: 'icons/sword.png',
    swingDur: [0.32, 0.29, 0.42],
    damage: [1, 1, 2],
    range: [1.38, 1.46, 1.72],
    arc: [1.95, 2.15, 2.6],
    lunge: 3.8,
    knockback: 1.0,
    spinDmg: 2,
    spinRange: 1.92,
  },
  halberd: {
    id: 'halberd',
    name: 'Storm Halberd',
    icon: 'icons/halberd.png',
    swingDur: [0.42, 0.39, 0.52],
    damage: [2, 2, 3],
    range: [2.1, 2.2, 2.45],
    arc: [1.7, 2.1, 2.9],
    lunge: 2.8,
    knockback: 1.45,
    spinDmg: 3,
    spinRange: 2.35,
  },
};

export { TUNE } from './content/tune.ts';
export type { Tune } from './content/tune.ts';
