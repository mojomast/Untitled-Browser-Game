/**
 * Fast-travel network for one run.
 *
 * Pure module: no imports and no TS-only runtime syntax, so the approved node
 * tests can import it directly. Area ids mirror `REST_AREAS` / shrine rooms in
 * `src/region.ts` and `src/pacing.ts`; this module keeps its own copy so it
 * stays testable without pulling the scene graph in.
 *
 * Travel is earned by walking to a node: a node only unlocks once its area has
 * been visited. Nodes sit in rest/shrine rooms and spread across the map so a
 * player is never more than about three rooms from a travel point.
 */

export type TravelNode = {
  id: string;
  area: string;
  /** Display name, at most 28 characters. */
  name: string;
  /** True when the room is a shrine rather than only a rest beat. */
  shrine?: boolean;
};

/** Six safe nodes covering the north, south, east and west wings. */
export const TRAVEL_NODES: readonly TravelNode[] = [
  { id: 'courtyard-sundial', area: 'courtyard', name: 'Sundial Courtyard', shrine: true },
  { id: 'moonwell-landing', area: 'well', name: 'Moonwell Landing' },
  { id: 'cooling-gallery', area: 'cinder-cooling', name: 'Cooling Gallery', shrine: true },
  { id: 'lantern-sanctuary', area: 'sanctuary', name: 'Lantern Sanctuary', shrine: true },
  { id: 'clapper-chapel', area: 'bell-chapel', name: 'Silent Clapper Chapel', shrine: true },
  { id: 'white-root', area: 'ossuary-memorial', name: 'White Root Memorial', shrine: true },
  { id: 'tide-mosaic', area: 'sunken-mosaic', name: 'Tide Mosaic' },
];

export type TravelReason = 'unknown' | 'same' | 'locked' | 'combat';

export type TravelCheck = { ok: boolean; reason?: TravelReason };

function nodeById(id: string): TravelNode | undefined {
  return TRAVEL_NODES.find((node) => node.id === id);
}

/** Nodes whose area has been visited, in network order. */
export function unlockedNodes(visited: readonly string[]): TravelNode[] {
  const seen = new Set(visited);
  return TRAVEL_NODES.filter((node) => seen.has(node.area));
}

/**
 * Can the player travel from one node to another?
 * Check order is unknown, same, combat, locked: identity errors and an active
 * fight are reported before the destination's discovery state.
 */
export function canTravel(
  from: string,
  to: string,
  visited: readonly string[],
  inCombat: boolean,
): TravelCheck {
  const start = nodeById(from);
  const destination = nodeById(to);
  if (!start || !destination) return { ok: false, reason: 'unknown' };
  if (start.id === destination.id) return { ok: false, reason: 'same' };
  if (inCombat) return { ok: false, reason: 'combat' };
  const seen = new Set(visited);
  if (!seen.has(start.area) || !seen.has(destination.area)) return { ok: false, reason: 'locked' };
  return { ok: true };
}
