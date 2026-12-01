/**
 * Map cells, shrine ids, and prompt copy for the metroidvania layer.
 * The 80x84-unit grid covers the original garden and every outer zone rect in zones.ts.
 * Layout numbers are pilot placeholders, not SPEC locks.
 * Ability order is fixed so a missed optional toy cannot soft-lock the run:
 * Pounce (fen water) → Burrow (soil) → Sight (north door, veiled dew, Keeper) → Glide (gale gap).
 */

export const MAP_ORIGIN_X = -36;
export const MAP_ORIGIN_Z = -46;
export const MAP_CELL = 2;
export const MAP_COLS = 40;
export const MAP_ROWS = 42;

export interface ShrineDef {
  id: string;
  name: string;
  x: number;
  z: number;
}

export const SHRINES: readonly ShrineDef[] = [
  { id: 'court', name: 'Courtyard shrine', x: 1.55, z: 11.15 },
  { id: 'fen', name: 'Fen shrine', x: -4.55, z: 19.15 },
  { id: 'root', name: 'Root shrine', x: -12.35, z: 18.55 },
  { id: 'gale', name: 'Gale shrine', x: 16.7, z: 21.15 },
  { id: 'gloam', name: 'Gloam shrine', x: -5.15, z: -24.55 },
  { id: 'orchard', name: 'Orchard shrine', x: -28, z: 10 },
  { id: 'burrows', name: 'Warrens shrine', x: -28, z: 28 },
  { id: 'mire', name: 'Mire shrine', x: 32, z: 14 },
  { id: 'cliffs', name: 'Cliffs shrine', x: 33, z: -11 },
  { id: 'hollow', name: 'Hollow shrine', x: 0, z: -38 },
  { id: 'bellmead', name: 'Bellmeadow shrine', x: 4.6, z: 30.2 },
  { id: 'saltglass', name: 'Saltglass shrine', x: 36.4, z: 35.8 },
  { id: 'hush', name: 'Hush shrine', x: -23.2, z: -8.4 },
];

export const SOIL_GATE = { x: -7.25, z: 20.15, r: 0.82 };
export const SECRET_SOIL = { x: -2.35, z: 9.55, r: 0.74 };
export const LAUNCH = { x: 9.75, z: 18.35 };
export const GALE_SWITCH = { x: 16.35, z: 18.9 };
export const TENDER = { x: -13.55, z: 20.35 };
export const SIGHT_DOOR = { x: -4.35, z: -22.75 };

export function cellIndex(x: number, z: number): number | null {
  const c = Math.floor((x - MAP_ORIGIN_X) / MAP_CELL);
  const r = Math.floor((z - MAP_ORIGIN_Z) / MAP_CELL);
  if (c < 0 || r < 0 || c >= MAP_COLS || r >= MAP_ROWS) return null;
  return r * MAP_COLS + c;
}

export function parseExplored(raw: string): Set<number> {
  const set = new Set<number>();
  if (!raw) return set;
  for (const part of raw.split(',')) {
    const n = Number(part);
    if (Number.isInteger(n) && n >= 0 && n < MAP_COLS * MAP_ROWS) set.add(n);
  }
  return set;
}

export function formatExplored(cells: Set<number>): string {
  return Array.from(cells).sort((a, b) => a - b).join(',');
}

/** Reveal the cell under the fox and its neighbors. Returns true when the set grew. */
export function revealAround(cells: Set<number>, x: number, z: number): boolean {
  let grew = false;
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const idx = cellIndex(x + dx * MAP_CELL * 0.65, z + dz * MAP_CELL * 0.65);
      if (idx === null || cells.has(idx)) continue;
      cells.add(idx);
      grew = true;
    }
  }
  return grew;
}

export type PromptDevice = 'key' | 'pad' | 'touch';
export type PadLayout = 'garden' | 'shield';

export function hintLine(device: PromptDevice, layout: PadLayout): string {
  if (device === 'pad') {
    const sight = layout === 'garden' ? 'Y' : 'LB';
    const block = layout === 'garden' ? 'LB' : 'Y';
    return `Stick move · RT/A light · RB heavy · B dodge · ${block} block · X burrow · ${sight} sight · LT glide · R3 pounce · Back map · Start pause`;
  }
  if (device === 'touch') {
    return 'Stick move · Light · Heavy · Dodge · Block · Leap · Burrow · Sight · Glide · Map · Pause';
  }
  return 'WASD move · J light · H heavy · Space dodge · L parry · Q pounce · C burrow · hold G sight · Z glide · E shrine · Tab map · Esc pause';
}
