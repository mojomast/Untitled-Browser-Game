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

export const TUNE = {
  step: 1 / 60,
  buffer: 0.15,

  playerHp: 6,
  playerRadius: 0.42,
  playerSpeed: 6.7,
  dodgeSpeed: 13.4,
  dodgeTime: 0.28,
  dodgeIFrame: 0.22,
  dodgeCd: 0.42,
  dashStrikeWindow: 0.28,
  spinCd: 0.82,
  spinTime: 0.48,
  javelinCd: 1.85,
  javelinSpeed: 17.5,
  javelinBaseDamage: 2,
  hurtTime: 0.2,
  hurtIFrame: 0.65,
  knockDecay: 10.5,

  // Short crisp hitstop (Dead Cells / Hades style: snappy 1-4 frames + brief slow-mo dip on crits/kills)
  hitstopLight: 0.032,
  hitstopHeavy: 0.055,
  hitstopCrit: 0.068,
  hitstopKill: 0.082,
  hitstopHurt: 0.06,

  shakeHit: 0.18,
  shakeHeavy: 0.3,
  shakeCrit: 0.36,
  shakeHurt: 0.36,
  shakeSlam: 0.48,
  shakeKill: 0.42,

  comboDecay: 4.5,
  maxComboMult: 4.0,

  pushStep: 1.75,
  pushTime: 0.15,

  camHeight: 9.4,
  camBack: 7.5,
  camFov: 35,
  camDamp: 5.8,
  lookAhead: 1.25,
  camPitchLook: 0.75,
};
