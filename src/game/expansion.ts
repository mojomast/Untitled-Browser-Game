import { CONTENT_GATES, CONTENT_OLD_SPAWNS, CONTENT_SETPIECES } from './content.ts';

export type WingGate = { zone: string; kind: 'water' | 'soil' | 'veil' | 'gap'; x: number; z: number; r: number };

export type WingSpawnKind =
  | 'slime'
  | 'beetle'
  | 'sprite'
  | 'lurker'
  | 'moth'
  | 'snapper'
  | 'wisp'
  | 'keeper'
  | 'thornling'
  | 'mole'
  | 'stag'
  | 'glowcap';

export const WING_GATES: readonly WingGate[] = [
  { zone: 'orchard', kind: 'water', x: -20, z: 2.8, r: 1.18 },
  { zone: 'burrows', kind: 'soil', x: -20, z: 21.4, r: 0.92 },
  { zone: 'mire', kind: 'veil', x: 24, z: 11.7, r: 1.1 },
  { zone: 'cliffs', kind: 'gap', x: 24, z: -5.8, r: 1.18 },
  { zone: 'hollow', kind: 'veil', x: -4.35, z: -28.55, r: 1.1 },
  { zone: 'hollow', kind: 'gap', x: -4.35, z: -29.75, r: 1.12 },
  ...CONTENT_GATES,
];

export const WING_SPAWNS: readonly { kind: WingSpawnKind; x: number; z: number }[] = [
  { kind: 'thornling', x: -31.5, z: 6 },
  { kind: 'stag', x: -23.5, z: 12 },
  { kind: 'beetle', x: -32, z: 11 },
  { kind: 'moth', x: -24, z: 5 },
  { kind: 'mole', x: -31.5, z: 24.5 },
  { kind: 'mole', x: -25, z: 31 },
  { kind: 'snapper', x: -32.5, z: 32.5 },
  { kind: 'glowcap', x: -23.5, z: 24 },
  { kind: 'glowcap', x: 28.5, z: 8.5 },
  { kind: 'lurker', x: 36.5, z: 17.5 },
  { kind: 'moth', x: 28.5, z: 18.5 },
  { kind: 'sprite', x: 36.5, z: 12 },
  { kind: 'stag', x: 30, z: -7 },
  { kind: 'wisp', x: 37, z: -14 },
  { kind: 'thornling', x: 28.5, z: -15 },
  { kind: 'beetle', x: 37, z: -6 },
  { kind: 'glowcap', x: -5.5, z: -34 },
  { kind: 'stag', x: 5.5, z: -35 },
  { kind: 'wisp', x: -5.5, z: -43 },
  { kind: 'mole', x: 4.5, z: -43.5 },
  ...CONTENT_OLD_SPAWNS,
];

export const WING_SETPIECES: readonly { zone: string; kind: string; x: number; z: number }[] = [
  { zone: 'orchard', kind: 'windfall_apple', x: -28, z: 14 },
  { zone: 'burrows', kind: 'warren_mounds', x: -28, z: 31.5 },
  { zone: 'mire', kind: 'reflecting_pool', x: 32, z: 18 },
  { zone: 'cliffs', kind: 'kite_ledge', x: 34, z: -8 },
  { zone: 'hollow', kind: 'ember_circle', x: 0, z: -42 },
  ...CONTENT_SETPIECES,
];
