import type { RoomKind } from './rooms';

/**
 * Fixed lock-and-key graph for one run. The seed changes foes and offers,
 * not which verb opens which door, so a run cannot softlock.
 * Placeholder layout, not locked in SPEC.md.
 *
 * Critical path: Courtyard → Cloister (Phase) → Ash Crypt (Climb)
 * → Forge → Rookery (Grapple) → Sanctum.
 * The Chain Seneschal in the Belfry is off that path and opens a drop.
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
  | 'gauntlet';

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
  title: string;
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
    id: 'courtyard', kind: 'courtyard', col: 1, row: 2, title: 'Sunlit Courtyard', squad: 'default',
    shrine: true, fogNear: 18, fogFar: 54, fill: 0xffe0a8,
    links: [
      { dir: 'e', to: 'cloister', gate: 'open' },
      { dir: 'n', to: 'forge', gate: 'open' },
      { dir: 'w', to: 'crypt', gate: 'phase' },
      { dir: 's', to: 'sanctuary', gate: 'open' },
    ],
  },
  {
    id: 'cloister', kind: 'crypt', col: 2, row: 2, title: 'Flooded Cloister', squad: 'default',
    grant: 'phase', fogNear: 14, fogFar: 42, fill: 0x9fd0ff,
    links: [
      { dir: 'w', to: 'courtyard', gate: 'open' },
      { dir: 'e', to: 'well', gate: 'open' },
      { dir: 'n', to: 'belfry', gate: 'shortcut', shortcut: 'belfry-drop' },
    ],
  },
  {
    id: 'well', kind: 'well', col: 3, row: 2, title: 'Moonwell', squad: 'default',
    fogNear: 16, fogFar: 46, fill: 0xb7c8ff,
    links: [
      { dir: 'w', to: 'cloister', gate: 'open' },
      { dir: 'n', to: 'gauntlet', gate: 'open' },
    ],
  },
  {
    id: 'forge', kind: 'forge', col: 1, row: 1, title: 'Magma Forge', squad: 'lancer',
    fogNear: 12, fogFar: 40, fill: 0xff9955,
    links: [
      { dir: 's', to: 'courtyard', gate: 'open' },
      { dir: 'n', to: 'rookery', gate: 'climb' },
      { dir: 'e', to: 'gauntlet', gate: 'shortcut', shortcut: 'gauntlet-forge' },
    ],
  },
  {
    id: 'crypt', kind: 'crypt', col: 0, row: 2, title: 'Ash Crypt', squad: 'bulwark',
    grant: 'climb', fogNear: 10, fogFar: 34, fill: 0x6a88c8,
    links: [
      { dir: 'e', to: 'courtyard', gate: 'open' },
      { dir: 'n', to: 'sanctum', gate: 'grapple' },
    ],
  },
  {
    id: 'rookery', kind: 'elite', col: 1, row: 0, title: 'Lantern Rookery', squad: 'empty',
    grant: 'grapple', secret: 'stamina', fogNear: 20, fogFar: 58, fill: 0xd8c0ff,
    links: [
      { dir: 's', to: 'forge', gate: 'open' },
      { dir: 'e', to: 'belfry', gate: 'grapple' },
    ],
  },
  {
    id: 'belfry', kind: 'elite', col: 2, row: 0, title: 'Chain Belfry', squad: 'seneschal',
    miniboss: true, fogNear: 12, fogFar: 38, fill: 0xc080ff,
    links: [
      { dir: 'w', to: 'rookery', gate: 'open' },
      { dir: 's', to: 'cloister', gate: 'shortcut', shortcut: 'belfry-drop', opens: true },
    ],
  },
  {
    id: 'sanctum', kind: 'boss', col: 0, row: 1, title: "Sovereign's Sanctum", squad: 'default',
    boss: true, fogNear: 14, fogFar: 44, fill: 0xffb070,
    links: [
      { dir: 's', to: 'crypt', gate: 'open' },
    ],
  },
  {
    id: 'sanctuary', kind: 'sanctuary', col: 1, row: 3, title: 'Lantern Sanctuary', squad: 'default',
    shrine: true, fogNear: 18, fogFar: 52, fill: 0xb0ffd0,
    links: [
      { dir: 'n', to: 'courtyard', gate: 'open' },
      { dir: 'w', to: 'vault', gate: 'phase' },
    ],
  },
  {
    id: 'vault', kind: 'puzzle', col: 0, row: 3, title: 'Plate Vault', squad: 'default',
    secret: 'health', fogNear: 16, fogFar: 46, fill: 0xffe2a0,
    links: [
      { dir: 'e', to: 'sanctuary', gate: 'open' },
    ],
  },
  {
    id: 'gauntlet', kind: 'elite', col: 3, row: 1, title: 'Obsidian Gauntlet', squad: 'chanter',
    fogNear: 11, fogFar: 36, fill: 0xb070e0,
    links: [
      { dir: 's', to: 'well', gate: 'open' },
      { dir: 'w', to: 'forge', gate: 'shortcut', shortcut: 'gauntlet-forge', opens: true },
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
};

export function mapCells(visited: ReadonlySet<AreaId>, here: AreaId | null): MapCell[] {
  const adjacent = new Set<AreaId>();
  for (const id of visited) {
    for (const link of areaById(id).links) adjacent.add(link.to);
  }
  const cells: MapCell[] = [];
  for (const area of AREAS) {
    const known = visited.has(area.id) || adjacent.has(area.id);
    if (!known) continue;
    const state = area.id === here ? 'here' : visited.has(area.id) ? 'visited' : 'seen';
    cells.push({
      col: area.col,
      row: area.row,
      name: state === 'seen' ? 'Unknown' : area.title,
      state,
      mark: area.boss ? 'B' : area.miniboss ? 'M' : area.shrine ? 'S' : area.secret ? '?' : area.grant ? '▲' : '',
    });
  }
  return cells;
}
