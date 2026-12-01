/**
 * Fast-travel network for Little Fox Neon.
 *
 * This module is deliberately PURE: it has no imports at all, so the approved
 * map test can load it with `node --experimental-strip-types`. Area ids are
 * hard-coded and must stay in sync with `zones.ts` ZONES, `pacing.ts`
 * REST_AREAS and the shrine list in `metro.ts`.
 *
 * Design notes:
 * - A node unlocks only after the fox has physically visited its area.
 * - Every node sits on a rest area or a shrine, so travelling always lands on
 *   safe ground (and the game can heal there).
 * - The eight nodes are spread across the whole map; every area is at most
 *   three zone links away from one of them (court/root are rest areas, the
 *   rest are shrine areas). That keeps a long backtrack short without making
 *   the map feel like a corridor.
 * - Travel is refused while a fight is live, because a fast travel that can
 *   dodge a boss would trivialise the run.
 */

export type TravelNode = {
  id: string;
  area: string;
  /** Shown in the travel menu; capped at 28 characters. */
  name: string;
  shrine?: boolean;
};

/**
 * Unlockable travel points, one per safe area, roughly one per arm of the
 * map. Ids are stable save keys, so prefer appending over renaming.
 */
export const TRAVEL_NODES: readonly TravelNode[] = [
  { id: 'court', area: 'court', name: 'Courtyard Shrine', shrine: true },
  { id: 'root', area: 'root', name: 'Rootway Shrine', shrine: true },
  { id: 'orchard', area: 'orchard', name: 'Windfall Shrine', shrine: true },
  { id: 'burrows', area: 'burrows', name: 'Warrens Shrine', shrine: true },
  { id: 'gale', area: 'gale', name: 'Gale Span Shrine', shrine: true },
  { id: 'mire', area: 'mire', name: 'Starlit Mire Shrine', shrine: true },
  { id: 'cliffs', area: 'cliffs', name: 'Kite Cliffs Shrine', shrine: true },
  { id: 'hollow', area: 'hollow', name: 'Ember Hollow Shrine', shrine: true },
];

function nodeById(id: string): TravelNode | null {
  for (const node of TRAVEL_NODES) {
    if (node.id === id) return node;
  }
  return null;
}

function visitedArea(visited: readonly string[], area: string): boolean {
  for (const entry of visited) {
    if (entry === area) return true;
  }
  return false;
}

/** Nodes whose area appears in `visited`, in network order. */
export function unlockedNodes(visited: readonly string[]): TravelNode[] {
  const unlocked: TravelNode[] = [];
  for (const node of TRAVEL_NODES) {
    if (visitedArea(visited, node.area)) unlocked.push(node);
  }
  return unlocked;
}

export type TravelCheck = {
  ok: boolean;
  reason?: 'unknown' | 'same' | 'locked' | 'combat';
};

/**
 * Validates a fast-travel request. Reason order matches the map test:
 * unknown node, then same node, then combat, then locked.
 */
export function canTravel(
  from: string,
  to: string,
  visited: readonly string[],
  inCombat: boolean,
): TravelCheck {
  const fromNode = nodeById(from);
  const toNode = nodeById(to);
  if (fromNode === null || toNode === null) return { ok: false, reason: 'unknown' };
  if (fromNode.id === toNode.id) return { ok: false, reason: 'same' };
  if (inCombat) return { ok: false, reason: 'combat' };
  if (!visitedArea(visited, fromNode.area) || !visitedArea(visited, toNode.area)) {
    return { ok: false, reason: 'locked' };
  }
  return { ok: true };
}
