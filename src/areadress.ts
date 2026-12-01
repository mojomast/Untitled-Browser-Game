import type { PropReq } from './scatter';

/**
 * Palette and prop kit for the Gale wing. Each room keeps its own colors and
 * a prop mix that is not a copy of the shared room-kind kits.
 */

export type RoomPalette = {
  bg: number;
  fog: number;
  sun: number;
  sunInt: number;
  hemiSky: number;
  hemiGround: number;
  ember: number;
  shaftHex: number;
  floor: number;
  outer: number;
};

export const AREA_DRESS: Readonly<Record<string, RoomPalette>> = {
  'gale-aerie': {
    bg: 0x0e1c28,
    fog: 0x123044,
    sun: 0xb7f3ff,
    sunInt: 2.35,
    hemiSky: 0x7ee0ff,
    hemiGround: 0x1a2430,
    ember: 0x5ce1ff,
    shaftHex: 0x9af6ff,
    floor: 0xc5e6f2,
    outer: 0x1c3344,
  },
  'gale-loft': {
    bg: 0x142033,
    fog: 0x1a2840,
    sun: 0xffe7b0,
    sunInt: 2.5,
    hemiSky: 0xc7d6ff,
    hemiGround: 0x243028,
    ember: 0xffd27a,
    shaftHex: 0xfff1c4,
    floor: 0xf3e6c4,
    outer: 0x3a4634,
  },
  'saltglass-cache': {
    bg: 0x1a1428,
    fog: 0x221832,
    sun: 0xf0c8ff,
    sunInt: 2.05,
    hemiSky: 0xd0a0e8,
    hemiGround: 0x2a2030,
    ember: 0xe080ff,
    shaftHex: 0xf0c0ff,
    floor: 0xe4d0ee,
    outer: 0x2a2438,
  },
};

export const AREA_KITS: Readonly<Record<string, readonly PropReq[]>> = {
  'gale-aerie': [
    { kind: 'obelisk', count: 2, radius: 0.85 },
    { kind: 'banner', count: 8, radius: 0.45 },
    { kind: 'crystal_cluster', count: 6, radius: 0.55 },
    { kind: 'chain_post', count: 6, radius: 0.35 },
    { kind: 'reed', count: 10, radius: 0.25 },
  ],
  'gale-loft': [
    { kind: 'arch', count: 2, radius: 1.2 },
    { kind: 'lily', count: 10, radius: 0.3 },
    { kind: 'candle_rack', count: 4, radius: 0.4 },
    { kind: 'rune_stone', count: 4, radius: 0.4 },
    { kind: 'reed', count: 8, radius: 0.25 },
  ],
  'saltglass-cache': [
    { kind: 'crystal_cluster', count: 8, radius: 0.55 },
    { kind: 'gravestone', count: 4, radius: 0.45 },
    { kind: 'statue', count: 2, radius: 0.8 },
    { kind: 'bones', count: 8, radius: 0.3 },
    { kind: 'candle_rack', count: 4, radius: 0.4 },
  ],
};

/** Curated foes for the new rooms. The loft is a rest room and stays empty. */
export const AREA_SQUADS: Readonly<Record<string, readonly string[]>> = {
  'gale-aerie': ['harrier', 'swooper', 'caster', 'swooper'],
  'saltglass-cache': ['burrower', 'charger', 'splitter'],
};
