import { CONTENT_ZONE_DEFS } from './content.ts';

export type Ability = 'pounce' | 'burrow' | 'sight' | 'glide';

export type ZoneRect = { minX: number; maxX: number; minZ: number; maxZ: number };

export interface ZoneDef {
  id: string;
  name: string;
  rect: ZoneRect;
  landmark: string;
  needs: Ability[];
  size: 'normal' | 'large' | 'grand';
  secret?: { x: number; z: number };
  mood: string;
}

export const ZONES: readonly ZoneDef[] = [
  {
    id: 'court',
    name: 'Sunlit Courtyard',
    rect: { minX: -8.7, maxX: 8.7, minZ: 7.25, maxZ: 16.15 },
    landmark: 'A broken sun dial casts its shadow across the fox\'s first meadow.',
    needs: [],
    size: 'normal',
    secret: { x: -2.35, z: 9.55 },
    mood: 'morning',
  },
  {
    id: 'fen',
    name: 'Lantern Fen',
    rect: { minX: -7.65, maxX: 7.65, minZ: 16.15, maxZ: 26.9 },
    landmark: 'Seven lanterns reflect in the blackwater channel beneath a reed arch.',
    needs: [],
    size: 'large',
    secret: { x: 0, z: 25.45 },
    mood: 'sunshower',
  },
  {
    id: 'root',
    name: 'Rootway',
    rect: { minX: -16, maxX: -7.65, minZ: 16.15, maxZ: 23.75 },
    landmark: 'A giant root coils around the soil gate and the tender\'s tiny lamp.',
    needs: ['burrow'],
    size: 'normal',
    mood: 'dusk',
  },
  {
    id: 'gale',
    name: 'Gale Span',
    rect: { minX: 7.65, maxX: 18.7, minZ: 16.15, maxZ: 22 },
    landmark: 'A pale launch stone faces three windswept gaps and the far-bank feather.',
    needs: ['glide'],
    size: 'large',
    secret: { x: 17.1, z: 21.15 },
    mood: 'sunshower',
  },
  {
    id: 'gloam',
    name: 'Gloam Pocket',
    rect: { minX: -8.95, maxX: 0.65, minZ: -28.1, maxZ: -22.4 },
    landmark: 'Violet bars guard a moon-dark circle where the Keeper waits alone.',
    needs: ['sight'],
    size: 'normal',
    mood: 'moonlit',
  },
  {
    id: 'boss',
    name: 'Moss Warden Sanctuary',
    rect: { minX: -8.7, maxX: 8.7, minZ: -22.4, maxZ: -11.4 },
    landmark: 'Six ruined columns ring the Moss Warden\'s blossom-crowned arena.',
    needs: [],
    size: 'large',
    mood: 'dusk',
  },
  {
    id: 'orchard',
    name: 'Windfall Orchard',
    rect: { minX: -36, maxX: -20, minZ: 2, maxZ: 18 },
    landmark: 'A lightning-split pear tree rains golden fruit beside a toppled ladder.',
    needs: ['pounce'],
    size: 'large',
    secret: { x: -33, z: 15 },
    mood: 'morning',
  },
  {
    id: 'burrows',
    name: 'Rabbit Warrens',
    rect: { minX: -36, maxX: -20, minZ: 20, maxZ: 36 },
    landmark: 'A round blue door sits beneath a hill stitched with rabbit tunnels.',
    needs: ['burrow'],
    size: 'large',
    secret: { x: -23, z: 33 },
    mood: 'dusk',
  },
  {
    id: 'mire',
    name: 'Starlit Mire',
    rect: { minX: 24, maxX: 40, minZ: 6, maxZ: 22 },
    landmark: 'A drowned observatory mirrors constellations in its glowing peat pools.',
    needs: ['sight'],
    size: 'large',
    secret: { x: 37, z: 9 },
    mood: 'moonlit',
  },
  {
    id: 'cliffs',
    name: 'Kite Cliffs',
    rect: { minX: 24, maxX: 42, minZ: -20, maxZ: -2 },
    landmark: 'A tattered sky-kite turns above the highest ledge and its ribbon bells.',
    needs: ['glide'],
    size: 'grand',
    secret: { x: 39, z: -17 },
    mood: 'sunshower',
  },
  {
    id: 'hollow',
    name: 'Ember Hollow',
    rect: { minX: -9, maxX: 9, minZ: -46, maxZ: -30 },
    landmark: 'An ancient hearth tree cradles red embers beneath its hollow crown.',
    needs: ['sight', 'glide'],
    size: 'grand',
    secret: { x: 6, z: -43 },
    mood: 'dusk',
  },
  ...CONTENT_ZONE_DEFS,
];

export function zoneAt(x: number, z: number): string {
  for (const zone of ZONES) {
    const rect = zone.rect;
    if (x >= rect.minX && x <= rect.maxX && z >= rect.minZ && z <= rect.maxZ) return zone.id;
  }
  return 'wild';
}

export function reachableZones(have: readonly Ability[]): string[] {
  return ZONES.filter((zone) => zone.needs.every((ability) => have.includes(ability))).map((zone) => zone.id);
}
