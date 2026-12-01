/**
 * Optional side quests for the Little Fox run.
 *
 * This module is deliberately PURE: it has no imports at all (the approved
 * side-quest test loads it directly with `node --experimental-strip-types`),
 * so every speaker, area, foe and lore id below is hard-coded and must stay
 * in sync with `story.ts` SPEAKERS/BARK_SPOTS, `zones.ts` ZONES,
 * `bestiary.ts` BESTIARY and `codex.ts` LORE.
 *
 * The givers are the wandering story speakers, each standing in a different
 * area. Side quests never gate the main spine; they ask the fox to revisit
 * places and foes it already knows (research section 10) and pay out Sun
 * Shards scaled to the blessing shop (20-30 base cost) plus one new lore page
 * that deepens the giver's story.
 *
 * Everything here is pure and immutable: the reducers return fresh state and
 * never mutate their input, so a save/load round-trip can safely keep a
 * snapshot for rollback.
 */

export type SideKind = 'slay' | 'visit' | 'collect' | 'arena';

export type SideReward = {
  shards: number;
  /** A NEW lore id, distinct from every world page in codex.ts LORE. */
  lore?: string;
  loreTitle?: string;
  loreBody?: string;
  /** Optional unique item id; the wiring module decides where it goes. */
  item?: string;
};

export type SideLines = {
  offer: string[];
  progress: string[];
  done: string[];
};

export type SideQuest = {
  id: string;
  /** Short display title (<= 32 chars). */
  title: string;
  /** A key of story.ts SPEAKERS. */
  giver: string;
  /** The area where the giver stands (a zones.ts id). */
  area: string;
  kind: SideKind;
  /**
   * slay: a non-boss bestiary kind.
   * visit: a zones.ts area id.
   * collect: always the literal 'lore'.
   * arena: a set-piece id shaped as 'arena:<area id>'.
   */
  target: string;
  /** How many matching events are needed, 1-30. */
  count: number;
  reward: SideReward;
  lines: SideLines;
};

export type SideState = {
  accepted: string[];
  done: string[];
  progress: Record<string, number>;
};

export type SideEvent =
  | { type: 'kill'; kind: string }
  | { type: 'enter'; area: string }
  | { type: 'lore'; id: string }
  | { type: 'arena'; id: string };

/** The offered side quests, one per wandering speaker. */
export const SIDE_QUESTS: readonly SideQuest[] = [
  {
    id: 'keeper-manual-pages',
    title: 'Pages for the Manual',
    giver: 'keeper',
    area: 'court',
    kind: 'collect',
    target: 'lore',
    count: 3,
    reward: {
      shards: 25,
      lore: 'side-keeper-manual',
      loreTitle: "The Keeper's Last Leaf",
      loreBody:
        'Wella Thatch wrote the manual for a fox she had not met yet. In the margin of the last leaf she pressed a fern and a line in pale ink: "A garden is only lost until someone small decides to look again."',
    },
    lines: {
      offer: [
        'Little fox, would you gather three lore pages for my manual?',
        'Each tablet you read helps me remember the garden I am writing down.',
      ],
      progress: [
        'The manual grows heavier with every page you bring back.',
        'Keep reading, little fox; the garden is telling its story.',
      ],
      done: [
        'Three pages, and my old hand feels steadier already.',
        'Take these shards, and this leaf I never dared to finish.',
      ],
    },
  },
  {
    id: 'captain-fen-snappers',
    title: 'Snappers in the Reeds',
    giver: 'captain',
    area: 'fen',
    kind: 'slay',
    target: 'snapper',
    count: 4,
    reward: {
      shards: 30,
      lore: 'side-captain-blackwater',
      loreTitle: 'The Blackwater Ledger',
      loreBody:
        'Bracken kept a tally of every ferry crossing the fen swallowed. When the snappers grew bold, he stopped counting boats and started counting the people he rowed home safely instead.',
    },
    lines: {
      offer: [
        'Four soil snappers have been chewing the ferry ropes again.',
        'Thin them out and the blackwater will keep its manners.',
      ],
      progress: [
        'That is one fewer set of jaws in my reeds.',
        'The ferry sits a little higher with every snapper gone.',
      ],
      done: [
        'Four snappers cleared, and my ropes can rest a while.',
        'Here is your fare, plus a page from the old ferry ledger.',
      ],
    },
  },
  {
    id: 'tender-warren-lamp',
    title: 'A Lamp in the Warrens',
    giver: 'tender',
    area: 'root',
    kind: 'visit',
    target: 'burrows',
    count: 1,
    reward: {
      shards: 20,
      lore: 'side-tender-roots',
      loreTitle: 'The Tender Under the Hill',
      loreBody:
        'Tender Moss once planted a lamp instead of a seed beneath the warren hill. It grew into a warm blue light, and the rabbits agreed that some things are worth tending even when they never bloom.',
    },
    lines: {
      offer: [
        'Would you visit the blue door down in the Rabbit Warrens?',
        'My lamp beneath the hill worries when nobody stops to say hello.',
      ],
      progress: [
        'The warren door is past the soil gate, beneath the stitched hill.',
        'Follow the roots down; the blue lamp is waiting.',
      ],
      done: [
        'You went under the hill! The lamp is humming happily now.',
        'Take these shards and a page about the roots I tend.',
      ],
    },
  },
  {
    id: 'orchard-moth-hunt',
    title: 'Moths on the Ladder',
    giver: 'orchard',
    area: 'orchard',
    kind: 'slay',
    target: 'moth',
    count: 5,
    reward: {
      shards: 25,
      lore: 'side-orchard-pears',
      loreTitle: 'After the Lightning',
      loreBody:
        'Pippa Windfall grafted the split pear tree back together the spring after the storm. The scar never closed, but every autumn it sets one golden pear on the broken branch, as if the tree remembered being whole.',
    },
    lines: {
      offer: [
        'Five lantern moths are stripping the blossoms off my pears.',
        'Could you send them somewhere less delicious?',
      ],
      progress: [
        'One less moth, one more pear for the harvest.',
        'The ladder is almost safe to climb again.',
      ],
      done: [
        'Five moths gone! The orchard can breathe.',
        'Here, shards from the pear stall and a page from my almanac.',
      ],
    },
  },
  {
    id: 'lamp-cliff-arena',
    title: 'Bells of the High Ledge',
    giver: 'lamplighter',
    area: 'cliffs',
    kind: 'arena',
    target: 'arena:cliffs',
    count: 1,
    reward: {
      shards: 40,
      lore: 'side-lamplighter-bells',
      loreTitle: 'What the Bells Remember',
      loreBody:
        'Lumen Fenn hung ribbon bells on the highest ledge so the wind would have something kind to answer. When the gloam rose, the bells kept ringing, and travellers below followed their sound home through the dark.',
    },
    lines: {
      offer: [
        'The high ledge keeps a ring of ribbon bells, but something nests there.',
        'Clear its arena and the bells will sing for the whole span.',
      ],
      progress: [
        'The arena winds are sharp; hold your footing on the ledge.',
        'Every wave you break makes the bells a little braver.',
      ],
      done: [
        'The bells are singing clear across Kite Cliffs!',
        'Take these shards and a page about why I first lit them.',
      ],
    },
  },
];

const QUEST_BY_ID: ReadonlyMap<string, SideQuest> = new Map(
  SIDE_QUESTS.map((quest) => [quest.id, quest] as const),
);

/** A fresh, empty side-quest state. */
export function emptySide(): SideState {
  return { accepted: [], done: [], progress: {} };
}

/**
 * Accept a known quest. Unknown, already-accepted and completed quests leave
 * the state untouched (the same reference is returned).
 */
export function accept(s: SideState, id: string): SideState {
  if (!QUEST_BY_ID.has(id)) return s;
  if (s.accepted.includes(id) || s.done.includes(id)) return s;
  return {
    accepted: [...s.accepted, id],
    done: [...s.done],
    progress: { ...s.progress },
  };
}

function matches(quest: SideQuest, event: SideEvent): boolean {
  switch (event.type) {
    case 'kill':
      return quest.kind === 'slay' && quest.target === event.kind;
    case 'enter':
      return quest.kind === 'visit' && quest.target === event.area;
    case 'lore':
      return quest.kind === 'collect' && quest.target === 'lore';
    case 'arena':
      return quest.kind === 'arena' && quest.target === event.id;
    default:
      return false;
  }
}

/**
 * Advance every accepted, unfinished quest that matches the event. Progress is
 * clamped to the quest's count, so extra kills are harmless. Events that match
 * nothing return the same state reference.
 */
export function onEvent(s: SideState, event: SideEvent): SideState {
  let changed = false;
  const progress: Record<string, number> = { ...s.progress };
  for (const id of s.accepted) {
    if (s.done.includes(id)) continue;
    const quest = QUEST_BY_ID.get(id);
    if (!quest || !matches(quest, event)) continue;
    const current = progress[id] ?? 0;
    if (current >= quest.count) continue;
    progress[id] = Math.min(quest.count, current + 1);
    changed = true;
  }
  if (!changed) return s;
  return { accepted: [...s.accepted], done: [...s.done], progress };
}

export function sideStatus(quest: SideQuest, s: SideState): 'offered' | 'active' | 'ready' | 'done' {
  if (s.done.includes(quest.id)) return 'done';
  if (!s.accepted.includes(quest.id)) return 'offered';
  return (s.progress[quest.id] ?? 0) >= quest.count ? 'ready' : 'active';
}

/**
 * Claim a ready quest's reward exactly once. The completed id moves from
 * `accepted` to `done`; the reward is the quest's own reward object.
 */
export function turnIn(
  s: SideState,
  id: string,
): { ok: boolean; state: SideState; reward?: SideReward } {
  const quest = QUEST_BY_ID.get(id);
  if (!quest) return { ok: false, state: s };
  if (!s.accepted.includes(id) || s.done.includes(id)) return { ok: false, state: s };
  if ((s.progress[id] ?? 0) < quest.count) return { ok: false, state: s };
  return {
    ok: true,
    state: {
      accepted: s.accepted.filter((entry) => entry !== id),
      done: [...s.done, id],
      progress: { ...s.progress },
    },
    reward: quest.reward,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function knownIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const entry of value) {
    if (typeof entry !== 'string' || !QUEST_BY_ID.has(entry) || seen.has(entry)) continue;
    seen.add(entry);
    ids.push(entry);
  }
  return ids;
}

/**
 * Tolerant save parser: garbage, null or partial data falls back to empty, and
 * only known quest ids and sane integer progress survive.
 */
export function parseSide(raw: string | null): SideState {
  if (typeof raw !== 'string' || raw.length === 0) return emptySide();
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return emptySide();
  }
  if (!isRecord(data)) return emptySide();
  const progress: Record<string, number> = {};
  const rawProgress = data.progress;
  if (isRecord(rawProgress)) {
    for (const id of Object.keys(rawProgress)) {
      const quest = QUEST_BY_ID.get(id);
      if (!quest) continue;
      const value = rawProgress[id];
      if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) continue;
      progress[id] = Math.min(quest.count, Math.floor(value));
    }
  }
  return {
    accepted: knownIds(data.accepted),
    done: knownIds(data.done),
    progress,
  };
}
