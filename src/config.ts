/**
 * Tunables for the Underworld Rush proposal slice.
 * Nothing here is a team decision — numbers are placeholders so the slice is playable.
 */

export const STEP = 1 / 60;

export const HORDE_MAX = 48;

export const PLAYER = {
  maxHp: 8,
  speed: 7.4,
  radius: 0.42,
  meleeDamage: 1,
  dashDamage: 2,
  meleeRadius: 1.2,
  dashRadius: 1.28,
  dashSpeed: 23,
  dashDuration: 0.3,
  dashIFrames: 0.2,
  dashCooldown: 0.46,
  meleeDuration: 0.38,
  meleeActiveStart: 0.08,
  meleeActiveEnd: 0.2,
  meleeCancel: 0.24,
  hurtCooldown: 0.42,
  bufferMs: 140,
};

export const WAVES = [
  { count: 8, brutes: 0, interval: 0.2, hp: 2, speed: 3.2, scale: 1 },
  { count: 12, brutes: 0, interval: 0.15, hp: 2, speed: 3.5, scale: 1 },
  { count: 12, brutes: 3, interval: 0.13, hp: 2, speed: 3.65, scale: 1 },
] as const;

export const BRUTE = { hp: 5, speed: 2.5, scale: 1.55 };

export const BOSS = {
  // Proposal name only. Not a spec decision.
  name: 'Ash Warden',
  maxHp: 34,
  speed: 4.3,
  radius: 1.35,
  telegraph: 0.58,
  recover: 1.15,
  ringSpeed: 8.2,
  ringMax: 13.5,
  summonEvery: 7.5,
};

export const WORLD = {
  vestibule: { minX: -7.6, maxX: 7.6, minZ: 18.2, maxZ: 37.2 },
  hall1: { minX: -2.35, maxX: 2.35, minZ: 11.2, maxZ: 20.2 },
  arena: { x: 0, z: 0, r: 14 },
  hall2: { minX: -2.35, maxX: 2.35, minZ: -20.4, maxZ: -11.2 },
  boss: { x: 0, z: -30, r: 12 },
  pillars: [
    { x: 6.4, z: 6.4, r: 0.9 },
    { x: 6.4, z: -6.4, r: 0.9 },
    { x: -6.4, z: 6.4, r: 0.9 },
    { x: -6.4, z: -6.4, r: 0.9 },
  ],
  braziers: [
    { x: -4.6, z: 32.2 },
    { x: 4.6, z: 32.2 },
    { x: 0, z: 24.6 },
  ],
  boons: [
    { id: 'edge' as const, x: -3.2, z: 3.4 },
    { id: 'quick' as const, x: 3.2, z: 3.4 },
  ],
  spawn: { x: 0, z: 34.2 },
  gate1Z: 18.35,
  gate2Z: -12.15,
  arenaHomeR: 12.5,
  bossHomeR: 10.4,
};

export const FALLBACK_LIGHTS = 8;
export const EMBER_LIGHTS = 96;
