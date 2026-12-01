import type { RoomKind } from './core/types.ts';

/**
 * Fixed lock-and-key graph for one run. The seed changes foes and offers,
 * not which verb opens which door, so a run cannot softlock.
 * Placeholder layout, not locked in SPEC.md.
 *
 * Critical path: Courtyard → Cloister (Phase) → Ash Crypt (Climb)
 * → Forge → Rookery (Grapple) → Sanctum.
 * Optional wings: Cinder Foundry (Climb off Forge, shortcut to Vault),
 * Sunken Undercroft (Phase off Cloister, shortcut to Sanctuary), Bell Chain
 * Spire (Grapple off Belfry, shortcut to Gauntlet), and Ossuary Garden
 * (Grapple off Crypt, shortcut to Vault). Each has a landmark, a quiet room,
 * a secret and a far-side shortcut; the Spire hosts a second Seneschal.
 * Gale wing (Phase, off the Pearl Airlock): Gale Aerie, Windrelight Loft,
 * and Saltglass Cache behind an optional Hook gate.
 */

export type AreaId =
  | 'courtyard'
  | 'cloister'
  | 'forge'
  | 'crypt'
  | 'rookery'
  | 'belfry'
  | 'sanctum'
  | 'sanctuary'
  | 'vault'
  | 'well'
  | 'gauntlet'
  | 'cinder-foundry'
  | 'cinder-cooling'
  | 'cinder-cache'
  | 'sunken-undercroft'
  | 'sunken-mosaic'
  | 'sunken-cache'
  | 'bell-spire'
  | 'bell-chapel'
  | 'bell-cache'
  | 'ossuary-garden'
  | 'ossuary-memorial'
  | 'ossuary-cache'
  | 'gale-aerie'
  | 'gale-loft'
  | 'saltglass-cache';

export type Dir = 'n' | 'e' | 's' | 'w';
export type Verb = 'phase' | 'climb' | 'grapple';
export type Gate = 'open' | Verb | 'shortcut';
export type Squad = 'default' | 'empty' | 'seneschal' | 'bulwark' | 'lancer' | 'chanter';

export type Link = {
  dir: Dir;
  to: AreaId;
  gate: Gate;
  shortcut?: string;
  /** Clearing this room opens the shortcut from the far side. */
  opens?: boolean;
};

export type AreaDef = {
  id: AreaId;
  kind: RoomKind;
  col: number;
  row: number;
  size: 'normal' | 'large' | 'grand';
  title: string;
  landmark: string;
  links: Link[];
  grant?: Verb;
  shrine?: boolean;
  secret?: 'health' | 'stamina';
  squad: Squad;
  boss?: boolean;
  miniboss?: boolean;
  fogNear: number;
  fogFar: number;
  fill: number;
};

export const AREAS: readonly AreaDef[] = [
  {
    id: 'courtyard', kind: 'courtyard', col: 2, row: 2, size: 'large', title: 'Sunlit Courtyard', squad: 'default',
    landmark: 'Sundial of allied banners', shrine: true, fogNear: 18, fogFar: 54, fill: 0xffe0a8,
    links: [
      { dir: 'e', to: 'cloister', gate: 'open' },
      { dir: 'n', to: 'forge', gate: 'open' },
      { dir: 'w', to: 'crypt', gate: 'phase' },
      { dir: 's', to: 'sanctuary', gate: 'open' },
    ],
  },
  {
    id: 'cloister', kind: 'crypt', col: 3, row: 2, size: 'large', title: 'Flooded Cloister', squad: 'default',
    landmark: 'Drowned bell tower', grant: 'phase', fogNear: 14, fogFar: 42, fill: 0x9fd0ff,
    links: [
      { dir: 'w', to: 'courtyard', gate: 'open' },
      { dir: 'e', to: 'well', gate: 'open' },
      { dir: 'n', to: 'belfry', gate: 'shortcut', shortcut: 'belfry-drop' },
      { dir: 's', to: 'sunken-undercroft', gate: 'phase' },
    ],
  },
  {
    id: 'well', kind: 'well', col: 4, row: 2, size: 'normal', title: 'Moonwell', squad: 'default',
    landmark: 'Moonlit pact pool', fogNear: 16, fogFar: 46, fill: 0xb7c8ff,
    links: [
      { dir: 'w', to: 'cloister', gate: 'open' },
      { dir: 'n', to: 'gauntlet', gate: 'open' },
    ],
  },
  {
    id: 'forge', kind: 'forge', col: 2, row: 1, size: 'large', title: 'Magma Forge', squad: 'lancer',
    landmark: 'Suspended magma crucible', fogNear: 12, fogFar: 40, fill: 0xff9955,
    links: [
      { dir: 's', to: 'courtyard', gate: 'open' },
      { dir: 'n', to: 'rookery', gate: 'climb' },
      { dir: 'e', to: 'gauntlet', gate: 'shortcut', shortcut: 'gauntlet-forge' },
      { dir: 'w', to: 'cinder-foundry', gate: 'climb' },
    ],
  },
  {
    id: 'crypt', kind: 'crypt', col: 0, row: 2, size: 'normal', title: 'Ash Crypt', squad: 'bulwark',
    landmark: 'Ash-sealed king effigy', grant: 'climb', fogNear: 10, fogFar: 34, fill: 0x6a88c8,
    links: [
      { dir: 'e', to: 'courtyard', gate: 'open' },
      { dir: 'n', to: 'sanctum', gate: 'grapple' },
      { dir: 's', to: 'ossuary-garden', gate: 'grapple' },
    ],
  },
  {
    id: 'rookery', kind: 'elite', col: 2, row: 0, size: 'large', title: 'Lantern Rookery', squad: 'empty',
    landmark: 'Lantern rook perch', grant: 'grapple', secret: 'stamina', fogNear: 20, fogFar: 58, fill: 0xd8c0ff,
    links: [
      { dir: 's', to: 'forge', gate: 'open' },
      { dir: 'e', to: 'belfry', gate: 'grapple' },
    ],
  },
  {
    id: 'belfry', kind: 'elite', col: 3, row: 0, size: 'large', title: 'Chain Belfry', squad: 'seneschal',
    landmark: 'Broken chain carillon', miniboss: true, fogNear: 12, fogFar: 38, fill: 0xc080ff,
    links: [
      { dir: 'w', to: 'rookery', gate: 'open' },
      { dir: 's', to: 'cloister', gate: 'shortcut', shortcut: 'belfry-drop', opens: true },
      { dir: 'e', to: 'bell-spire', gate: 'grapple' },
    ],
  },
  {
    id: 'sanctum', kind: 'boss', col: 0, row: 1, size: 'grand', title: "Sovereign's Sanctum", squad: 'default',
    landmark: 'Sovereign obsidian throne', boss: true, fogNear: 14, fogFar: 44, fill: 0xffb070,
    links: [
      { dir: 's', to: 'crypt', gate: 'open' },
    ],
  },
  {
    id: 'sanctuary', kind: 'sanctuary', col: 2, row: 3, size: 'normal', title: 'Lantern Sanctuary', squad: 'default',
    landmark: 'Evergreen lantern hearth', shrine: true, fogNear: 18, fogFar: 52, fill: 0xb0ffd0,
    links: [
      { dir: 'n', to: 'courtyard', gate: 'open' },
      { dir: 'w', to: 'vault', gate: 'phase' },
      { dir: 's', to: 'sunken-cache', gate: 'shortcut', shortcut: 'undercroft-sanctuary' },
    ],
  },
  {
    id: 'vault', kind: 'puzzle', col: 1, row: 3, size: 'normal', title: 'Plate Vault', squad: 'default',
    landmark: 'Four-plate sun lock', secret: 'health', fogNear: 16, fogFar: 46, fill: 0xffe2a0,
    links: [
      { dir: 'e', to: 'sanctuary', gate: 'open' },
      { dir: 'n', to: 'cinder-cache', gate: 'shortcut', shortcut: 'cinder-vault' },
      { dir: 's', to: 'ossuary-cache', gate: 'shortcut', shortcut: 'ossuary-vault' },
    ],
  },
  {
    id: 'gauntlet', kind: 'elite', col: 4, row: 1, size: 'large', title: 'Obsidian Gauntlet', squad: 'chanter',
    landmark: 'Obsidian blade arcade', fogNear: 11, fogFar: 36, fill: 0xb070e0,
    links: [
      { dir: 's', to: 'well', gate: 'open' },
      { dir: 'w', to: 'forge', gate: 'shortcut', shortcut: 'gauntlet-forge', opens: true },
      { dir: 'e', to: 'bell-cache', gate: 'shortcut', shortcut: 'spire-gauntlet' },
    ],
  },
  {
    id: 'cinder-foundry', kind: 'forge', col: 1, row: 1, size: 'grand', title: 'Cinder Foundry', squad: 'lancer',
    landmark: 'Cinder hammer waterfall', fogNear: 13, fogFar: 43, fill: 0xff6f3d,
    links: [
      { dir: 'e', to: 'forge', gate: 'open' },
      { dir: 'n', to: 'cinder-cooling', gate: 'open' },
      { dir: 's', to: 'cinder-cache', gate: 'open' },
    ],
  },
  {
    id: 'cinder-cooling', kind: 'puzzle', col: 1, row: 0, size: 'normal', title: 'Cooling Gallery', squad: 'default',
    landmark: 'Cooling crucible garden', shrine: true, fogNear: 17, fogFar: 49, fill: 0x8fd8c8,
    links: [
      { dir: 's', to: 'cinder-foundry', gate: 'open' },
    ],
  },
  {
    id: 'cinder-cache', kind: 'forge', col: 1, row: 2, size: 'normal', title: 'Ember Reliquary', squad: 'lancer',
    landmark: 'Hidden ember reliquary', secret: 'health', fogNear: 10, fogFar: 32, fill: 0xe89a62,
    links: [
      { dir: 'n', to: 'cinder-foundry', gate: 'open' },
      { dir: 's', to: 'vault', gate: 'shortcut', shortcut: 'cinder-vault', opens: true },
    ],
  },
  {
    id: 'sunken-undercroft', kind: 'crypt', col: 3, row: 3, size: 'grand', title: 'Sunken Undercroft', squad: 'bulwark',
    landmark: 'Sunken saint nave', fogNear: 12, fogFar: 38, fill: 0x629bb5,
    links: [
      { dir: 'n', to: 'cloister', gate: 'open' },
      { dir: 's', to: 'sunken-mosaic', gate: 'open' },
    ],
  },
  {
    id: 'sunken-mosaic', kind: 'puzzle', col: 3, row: 4, size: 'large', title: 'Tide Mosaic', squad: 'default',
    landmark: 'Tide-locked mosaic', fogNear: 18, fogFar: 50, fill: 0x83c6d9,
    links: [
      { dir: 'n', to: 'sunken-undercroft', gate: 'open' },
      { dir: 'w', to: 'sunken-cache', gate: 'open' },
    ],
  },
  {
    id: 'sunken-cache', kind: 'crypt', col: 2, row: 4, size: 'normal', title: 'Pearl Airlock', squad: 'bulwark',
    landmark: 'Pearl airlock cache', secret: 'stamina', fogNear: 11, fogFar: 35, fill: 0x78b7a9,
    links: [
      { dir: 'e', to: 'sunken-mosaic', gate: 'open' },
      { dir: 'n', to: 'sanctuary', gate: 'shortcut', shortcut: 'undercroft-sanctuary', opens: true },
      { dir: 's', to: 'gale-aerie', gate: 'open' },
    ],
  },
  {
    id: 'bell-spire', kind: 'elite', col: 4, row: 0, size: 'grand', title: 'Bell Chain Spire', squad: 'seneschal',
    landmark: 'Bell chain skybridge', miniboss: true, fogNear: 19, fogFar: 57, fill: 0xd5b5ff,
    links: [
      { dir: 'w', to: 'belfry', gate: 'open' },
      { dir: 'e', to: 'bell-chapel', gate: 'open' },
    ],
  },
  {
    id: 'bell-chapel', kind: 'sanctuary', col: 5, row: 0, size: 'normal', title: 'Silent Clapper Chapel', squad: 'default',
    landmark: 'Silent clapper chapel', shrine: true, fogNear: 20, fogFar: 60, fill: 0xc7e5ff,
    links: [
      { dir: 'w', to: 'bell-spire', gate: 'open' },
      { dir: 's', to: 'bell-cache', gate: 'open' },
    ],
  },
  {
    id: 'bell-cache', kind: 'courtyard', col: 5, row: 1, size: 'normal', title: 'Cloudbound Rope Cache', squad: 'chanter',
    landmark: 'Cloudbound rope cache', secret: 'stamina', fogNear: 15, fogFar: 45, fill: 0xa8c8e8,
    links: [
      { dir: 'n', to: 'bell-chapel', gate: 'open' },
      { dir: 'w', to: 'gauntlet', gate: 'shortcut', shortcut: 'spire-gauntlet', opens: true },
    ],
  },
  {
    id: 'ossuary-garden', kind: 'courtyard', col: 0, row: 3, size: 'grand', title: 'Ossuary Garden', squad: 'bulwark',
    landmark: 'Boneflower conservatory', fogNear: 14, fogFar: 44, fill: 0xb8d79a,
    links: [
      { dir: 'n', to: 'crypt', gate: 'open' },
      { dir: 's', to: 'ossuary-memorial', gate: 'open' },
    ],
  },
  {
    id: 'ossuary-memorial', kind: 'courtyard', col: 0, row: 4, size: 'large', title: 'White Root Memorial', squad: 'empty',
    landmark: 'White root memorial', shrine: true, fogNear: 19, fogFar: 55, fill: 0xe2dbc0,
    links: [
      { dir: 'n', to: 'ossuary-garden', gate: 'open' },
      { dir: 'e', to: 'ossuary-cache', gate: 'open' },
    ],
  },
  {
    id: 'ossuary-cache', kind: 'crypt', col: 1, row: 4, size: 'normal', title: 'Marrow Glass Cache', squad: 'chanter',
    landmark: 'Marrow glass cache', secret: 'health', fogNear: 9, fogFar: 30, fill: 0xc8a8b8,
    links: [
      { dir: 'w', to: 'ossuary-memorial', gate: 'open' },
      { dir: 'n', to: 'vault', gate: 'shortcut', shortcut: 'ossuary-vault', opens: true },
    ],
  },
  {
    id: 'gale-aerie', kind: 'elite', col: 2, row: 5, size: 'large', title: 'Gale Aerie', squad: 'default',
    landmark: 'Stormglass rook nest', miniboss: true, fogNear: 16, fogFar: 50, fill: 0x8ee7ff,
    links: [
      { dir: 'n', to: 'sunken-cache', gate: 'open' },
      { dir: 'e', to: 'gale-loft', gate: 'open' },
      { dir: 'w', to: 'saltglass-cache', gate: 'grapple' },
    ],
  },
  {
    id: 'gale-loft', kind: 'puzzle', col: 3, row: 5, size: 'normal', title: 'Windrelight Loft', squad: 'empty',
    landmark: 'Windrelight reading desk', shrine: true, fogNear: 18, fogFar: 52, fill: 0xffe3a4,
    links: [
      { dir: 'w', to: 'gale-aerie', gate: 'open' },
    ],
  },
  {
    id: 'saltglass-cache', kind: 'crypt', col: 1, row: 5, size: 'normal', title: 'Saltglass Cache', squad: 'default',
    landmark: 'Saltglass heart casket', secret: 'stamina', fogNear: 10, fogFar: 32, fill: 0xe7b6ff,
    links: [
      { dir: 'e', to: 'gale-aerie', gate: 'open' },
    ],
  },
];

export const AREA_COUNT = AREAS.length;

const BY_ID = new Map(AREAS.map((area) => [area.id, area]));

export function areaById(id: AreaId): AreaDef {
  const area = BY_ID.get(id);
  if (!area) throw new Error(`Unknown area ${id}`);
  return area;
}

export function opposite(dir: Dir): Dir {
  if (dir === 'n') return 's';
  if (dir === 's') return 'n';
  if (dir === 'e') return 'w';
  return 'e';
}

export function verbName(verb: Verb): string {
  if (verb === 'phase') return 'Phase Step';
  if (verb === 'climb') return 'Rook Climb';
  return 'Hook';
}

export function gateHint(gate: Gate): string {
  if (gate === 'phase') return 'Dash through · Phase Step';
  if (gate === 'climb') return 'Climb · Rook Climb';
  if (gate === 'grapple') return 'Hook the ring';
  if (gate === 'shortcut') return 'Sealed from the far side';
  return 'Open';
}

export function linkPassable(link: Link, verbs: ReadonlySet<Verb>, shortcuts: ReadonlySet<string>): boolean {
  if (link.gate === 'open') return true;
  if (link.gate === 'phase') return verbs.has('phase');
  if (link.gate === 'climb') return verbs.has('climb');
  if (link.gate === 'grapple') return verbs.has('grapple');
  return link.shortcut ? shortcuts.has(link.shortcut) : false;
}

/** Cold-start reachability. Clearing a reached room is assumed; that is the skill gate, not a lock. */
export function auditReachability(): string[] {
  const problems: string[] = [];
  const verbs = new Set<Verb>();
  const shortcuts = new Set<string>();
  const seen = new Set<AreaId>();
  let grew = true;
  while (grew) {
    grew = false;
    for (const area of AREAS) {
      if (area.id !== 'courtyard' && !reachableFrom(area.id, verbs, shortcuts, seen)) continue;
      if (!seen.has(area.id)) {
        seen.add(area.id);
        grew = true;
      }
      if (area.grant && !verbs.has(area.grant)) {
        verbs.add(area.grant);
        grew = true;
      }
      for (const link of area.links) {
        if (link.opens && link.shortcut && !shortcuts.has(link.shortcut)) {
          shortcuts.add(link.shortcut);
          grew = true;
        }
      }
    }
  }
  for (const area of AREAS) {
    if (!seen.has(area.id)) problems.push(`unreachable ${area.id}`);
  }
  for (const area of AREAS) {
    for (const link of area.links) {
      const back = areaById(link.to).links.some((other) => other.to === area.id);
      if (!back) problems.push(`one-way ${area.id} ${link.dir} → ${link.to}`);
    }
  }
  return problems;
}

function reachableFrom(
  id: AreaId,
  verbs: ReadonlySet<Verb>,
  shortcuts: ReadonlySet<string>,
  seen: ReadonlySet<AreaId>,
): boolean {
  for (const area of AREAS) {
    if (!seen.has(area.id)) continue;
    for (const link of area.links) {
      if (link.to === id && linkPassable(link, verbs, shortcuts)) return true;
    }
  }
  return false;
}

export type MapCell = {
  col: number;
  row: number;
  name: string;
  state: 'seen' | 'visited' | 'here';
  mark: string;
  /** The current quest target. */
  quest?: boolean;
  /** The next room on the quest route. */
  route?: boolean;
};

export function mapCells(
  visited: ReadonlySet<AreaId>,
  here: AreaId | null,
  questTarget: AreaId | null = null,
  questNext: AreaId | null = null,
): MapCell[] {
  const adjacent = new Set<AreaId>();
  for (const id of visited) {
    for (const link of areaById(id).links) adjacent.add(link.to);
  }
  const cells: MapCell[] = [];
  for (const area of AREAS) {
    const known = visited.has(area.id) || adjacent.has(area.id);
    if (!known && area.id !== questTarget) continue;
    const state = area.id === here ? 'here' : visited.has(area.id) ? 'visited' : 'seen';
    cells.push({
      col: area.col,
      row: area.row,
      name: state === 'seen' && area.id !== questTarget ? 'Unknown' : area.title,
      state,
      mark: area.boss ? 'B' : area.miniboss ? 'M' : area.shrine ? 'S' : area.secret ? '?' : area.grant ? '▲' : '',
      ...(area.id === questTarget ? { quest: true } : {}),
      ...(area.id === questNext && area.id !== questTarget ? { route: true } : {}),
    });
  }
  return cells;
}
