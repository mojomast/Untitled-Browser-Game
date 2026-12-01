import { AREAS, areaById, linkPassable, type AreaId, type Dir, type Verb } from './region.ts';

/**
 * Main quest line for one run. Data-driven and checked against AREAS:
 * each step names a target room and a completion condition, and
 * auditQuests() proves the chain is walkable in order with only the
 * verbs earned by earlier steps.
 */

export type QuestDone =
  | { kind: 'verb'; verb: Verb }
  | { kind: 'clear'; area: AreaId }
  | { kind: 'enter'; area: AreaId }
  | { kind: 'boss' };

export type QuestStep = {
  id: string;
  title: string;
  /** One short line. {dodge} {grapple} are swapped for the live key or button glyph. */
  hint: string;
  /** Flavour, spoken by whoever sets the step. */
  voice: string;
  speaker: string;
  target: AreaId;
  done: QuestDone;
};

export const QUESTS: readonly QuestStep[] = [
  {
    id: 'drowned-bell',
    title: 'The Drowned Bell',
    hint: 'Go east to the Flooded Cloister and take Phase Step from the bell tower.',
    voice: 'The bell under the water still rings for a knight. Go east and listen.',
    speaker: 'Herald of the Sundial',
    target: 'cloister',
    done: { kind: 'verb', verb: 'phase' },
  },
  {
    id: 'ash-veil',
    title: 'Through the Ash Veil',
    hint: 'Back in the Courtyard, dash ({dodge}) through the cyan west curtain. Claim Rook Climb by the effigy.',
    voice: 'The king sleeps behind a curtain of ash. Step through it, not around it.',
    speaker: 'Herald of the Sundial',
    target: 'crypt',
    done: { kind: 'verb', verb: 'climb' },
  },
  {
    id: 'rook-perch',
    title: "The Rook's Perch",
    hint: 'North through the Magma Forge, then climb its green north wall to the Lantern Rookery. Take the Hook.',
    voice: 'Above the forge the rooks keep a hook for those who can climb to it.',
    speaker: 'Ash-sealed King',
    target: 'rookery',
    done: { kind: 'verb', verb: 'grapple' },
  },
  {
    id: 'broken-chain',
    title: 'Break the Chain',
    hint: 'Hook ({grapple}) the gold ring east of the Rookery. Defeat the Chain Seneschal in the Belfry.',
    voice: 'The Seneschal holds the carillon chain. Break its hold and the bells go quiet.',
    speaker: 'Lantern Rook',
    target: 'belfry',
    done: { kind: 'clear', area: 'belfry' },
  },
  {
    id: 'spire',
    title: 'The Second Seneschal',
    hint: 'Hook ({grapple}) east from the Belfry to the Bell Chain Spire and defeat its Seneschal.',
    voice: 'A second warden walks the skybridge. Two chains bind the Sovereign.',
    speaker: 'Lantern Rook',
    target: 'bell-spire',
    done: { kind: 'clear', area: 'bell-spire' },
  },
  {
    id: 'sovereign',
    title: 'Face the Sovereign',
    hint: 'Return to the Ash Crypt and hook ({grapple}) the north ring to the Sanctum. Defeat the Sovereign.',
    voice: 'The chains are broken. The throne behind the crypt is open to you.',
    speaker: 'Herald of the Sundial',
    target: 'sanctum',
    done: { kind: 'boss' },
  },
];

export type QuestState = {
  verbs: ReadonlySet<Verb>;
  cleared: ReadonlySet<AreaId>;
  visited: ReadonlySet<AreaId>;
  won: boolean;
};

export function stepDone(step: QuestStep, s: QuestState): boolean {
  const d = step.done;
  if (d.kind === 'verb') return s.verbs.has(d.verb);
  if (d.kind === 'clear') return s.cleared.has(d.area);
  if (d.kind === 'enter') return s.visited.has(d.area);
  return s.won;
}

/** Index of the first unfinished step, or QUESTS.length when the line is done. */
export function questIndex(s: QuestState): number {
  const i = QUESTS.findIndex((step) => !stepDone(step, s));
  return i < 0 ? QUESTS.length : i;
}

export function questHint(step: QuestStep, glyph: { dodge: string; grapple: string }): string {
  return step.hint.replace('{dodge}', glyph.dodge).replace('{grapple}', glyph.grapple);
}

export type Waypoint = { dir: Dir; to: AreaId; hops: number };

/**
 * Shortest passable route from `from` to `target`; returns the first exit.
 * null when already there or when no passable route exists.
 */
export function nextExit(
  from: AreaId,
  target: AreaId,
  verbs: ReadonlySet<Verb>,
  shortcuts: ReadonlySet<string>,
): Waypoint | null {
  if (from === target) return null;
  const first = new Map<AreaId, Dir>();
  const hops = new Map<AreaId, number>([[from, 0]]);
  const queue: AreaId[] = [from];
  while (queue.length > 0) {
    const id = queue.shift()!;
    for (const link of areaById(id).links) {
      if (hops.has(link.to) || !linkPassable(link, verbs, shortcuts)) continue;
      hops.set(link.to, hops.get(id)! + 1);
      first.set(link.to, id === from ? link.dir : first.get(id)!);
      if (link.to === target) {
        const dir = first.get(link.to)!;
        const to = areaById(from).links.find((l) => l.dir === dir)!.to;
        return { dir, to, hops: hops.get(link.to)! };
      }
      queue.push(link.to);
    }
  }
  return null;
}

/** Areas a player can stand in with these verbs, assuming each reached room is cleared. */
export function reachable(verbs: ReadonlySet<Verb>): Set<AreaId> {
  const shortcuts = new Set<string>();
  const seen = new Set<AreaId>(['courtyard']);
  let grew = true;
  while (grew) {
    grew = false;
    for (const id of [...seen]) {
      for (const link of areaById(id).links) {
        if (link.opens && link.shortcut && !shortcuts.has(link.shortcut)) {
          shortcuts.add(link.shortcut);
          grew = true;
        }
        if (!seen.has(link.to) && linkPassable(link, verbs, shortcuts)) {
          seen.add(link.to);
          grew = true;
        }
      }
    }
  }
  return seen;
}

/** Empty when every step is reachable in order and grants match AREAS. */
export function auditQuests(): string[] {
  const problems: string[] = [];
  const verbs = new Set<Verb>();
  const granted = new Set(AREAS.filter((a) => a.grant).map((a) => a.grant as Verb));
  for (const step of QUESTS) {
    const area = AREAS.find((a) => a.id === step.target);
    if (!area) {
      problems.push(`${step.id}: unknown target ${step.target}`);
      continue;
    }
    if (!reachable(verbs).has(step.target)) problems.push(`${step.id}: ${step.target} not reachable with [${[...verbs].join(',')}]`);
    const d = step.done;
    if (d.kind === 'verb') {
      if (area.grant !== d.verb) problems.push(`${step.id}: ${step.target} does not grant ${d.verb}`);
      verbs.add(d.verb);
    } else if (d.kind === 'clear') {
      if (d.area !== step.target) problems.push(`${step.id}: clears ${d.area} but targets ${step.target}`);
      if (!area.miniboss && !area.boss) problems.push(`${step.id}: ${d.area} is not a boss beat`);
    } else if (d.kind === 'boss' && !area.boss) {
      problems.push(`${step.id}: ${step.target} has no boss`);
    }
  }
  for (const verb of granted) {
    if (!QUESTS.some((q) => q.done.kind === 'verb' && q.done.verb === verb)) problems.push(`no step grants ${verb}`);
  }
  return problems;
}
