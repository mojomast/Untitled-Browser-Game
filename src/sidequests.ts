/**
 * Side quests for Pixel Knight Neon (wave 3 proposal).
 *
 * The world's NPCs only ever pointed at the main quest line. This module adds
 * small requests tied to places and foes the player already knows: a slay
 * tally, a small pilgrimage, a lore hunt, or a set-piece arena. It is pure data
 * plus immutable state transitions: no imports, no DOM, no renderer, no timers.
 * The Node tests and the wiring layer can both load it directly.
 *
 * Wiring contract (for the bee that hooks this into src/game.ts):
 * - `SIDE_QUESTS` is the authored table. `giver` is a SPEAKERS key and `area`
 *   is the AREAS id where that giver stands, so an NPC already in the world can
 *   offer it with no new spawn.
 * - Keep a `SideState` next to the run state. `accept()` when the player takes
 *   the offer, feed world happenings through `onEvent()` (kills, room entry,
 *   lore pickups, arena clears), draw the HUD from `sideStatus()`, and pay out
 *   with `turnIn()` only when the status is `'ready'`.
 * - Persist with JSON.stringify(state) and reload with `parseSide(raw)`, which
 *   never throws and silently drops unknown or forged ids.
 * - Rewards are plain data: shards are scaled to the meta-upgrade / shop sink
 *   (25..60), and `reward.lore` is a NEW page id that the codex/journal can
 *   append as a side-story fragment, not one of the world `LORE` pages.
 *
 * A few structural notes:
 * - `onEvent` only advances quests that are both accepted and not yet done, so
 *   kills or rooms visited before a quest is taken never count.
 * - Progress is capped at the quest count, so replaying an event cannot inflate
 *   a finished tally.
 * - A count is never 1 for slay quests: one kill is still an action the player
 *   must take after accepting, not something that is "done" on sight.
 */

export type SideKind = 'slay' | 'visit' | 'collect' | 'arena';

export type SideReward = {
  /** Shards paid on turn-in, scaled to the shop / meta-upgrade prices. */
  shards: number;
  /** A NEW lore page id (the wiring bee appends it to the codex). */
  lore?: string;
  loreTitle?: string;
  /** 40..360 characters of side-story prose. */
  loreBody?: string;
  /** Optional unique item id, when a quest hands over something. */
  item?: string;
};

export type SideLines = {
  /** 1..4 short lines, each 2..90 characters. */
  offer: readonly string[];
  progress: readonly string[];
  done: readonly string[];
};

export type SideQuest = {
  id: string;
  /** Title shown in the quest log; <= 32 characters. */
  title: string;
  /** SPEAKERS key of the NPC who asks. */
  giver: string;
  /** AREAS id where that giver stands. */
  area: string;
  kind: SideKind;
  /**
   * slay: a non-boss bestiary kind.
   * visit: an area id.
   * collect: the literal 'lore' (any lore pickup counts).
   * arena: a set-piece id of the form `arena:<area id>`.
   */
  target: string;
  /** How many matching events are needed; integer 1..30. */
  count: number;
  reward: SideReward;
  lines: SideLines;
};

/**
 * Givers are spread over six different rooms. Three are the BARK_SPOTS NPCs
 * who already stand in the world; the other three are story speakers who can be
 * placed at their landmark room without a new character. Every reward pairs
 * shards with a unique side-story page, so the payoff is both mechanical and
 * narrative.
 */
export const SIDE_QUESTS: readonly SideQuest[] = [
  {
    id: 'beetle-tally',
    title: 'Beetle Tally',
    giver: 'map_apprentice',
    area: 'courtyard',
    kind: 'slay',
    target: 'beetle',
    count: 6,
    reward: {
      shards: 30,
      lore: 'side-beetle-tally',
      loreTitle: "The Mapmaker's Margin",
      loreBody:
        'The apprentice drew every shell on this map, then drew them again when I asked why. ' +
        'Each beetle is a doorway on a page that remembers what the courtyard forgot. Six shells, ' +
        'six old roads, and one hand still learning to hold the pen.',
    },
    lines: {
      offer: [
        'Six armoured beetles are chewing the courtyard map lines.',
        'Clear them and I will show you the margin I never dared fold.',
      ],
      progress: ['Still counting shells. The margin is patient.'],
      done: [
        'Six shells, six clean roads. The margin is yours now.',
        'Read it before the ink remembers it is only ink.',
      ],
    },
  },
  {
    id: 'hearth-stories',
    title: 'Hearth Stories',
    giver: 'lamp_lighter',
    area: 'sanctuary',
    kind: 'collect',
    target: 'lore',
    count: 3,
    reward: {
      shards: 25,
      lore: 'side-hearth-stories',
      loreTitle: 'The Shelf by the Hearth',
      loreBody:
        'Mira keeps a shelf of pages travelers left by the hearth. She reads them aloud on cold ' +
        'nights so the names stay warm. Three pages are missing; she says their owners are not ' +
        'lost, only late. The lantern is lit either way.',
    },
    lines: {
      offer: [
        'Bring me three pages from the old rooms, any pages.',
        'I read aloud on cold nights, and the shelf is running thin.',
      ],
      progress: ['Any page with a voice still on it will do.'],
      done: [
        'Three pages. The shelf will have a warm night again.',
        'Leave a shard, take a breath. That is the hearth rule.',
      ],
    },
  },
  {
    id: 'tide-pilgrimage',
    title: 'Pilgrimage to the Tide',
    giver: 'well_keeper',
    area: 'well',
    kind: 'visit',
    target: 'sunken-mosaic',
    count: 1,
    reward: {
      shards: 40,
      lore: 'side-well-moon',
      loreTitle: 'The Glass Pilgrims',
      loreBody:
        'The Well Keeper swears the tide mosaic was laid by pilgrims who drank here first. They ' +
        'painted the route in glass so no one would forget the road beneath the water. Moonlight ' +
        'still finds it on the lowest step.',
    },
    lines: {
      offer: [
        'Walk the drowned descent to the Tide Mosaic and stand on it.',
        'The pool has been quiet since the last pilgrim turned back.',
      ],
      progress: ['The mosaic is south of the undercroft. Follow the water.'],
      done: [
        'You stood where the glass remembers the moon. The pool is awake.',
        'Take this. It was promised to whoever finished the road.',
      ],
    },
  },
  {
    id: 'silence-the-choir',
    title: 'Silence the Choir',
    giver: 'Lantern Rook',
    area: 'rookery',
    kind: 'slay',
    target: 'chanter',
    count: 4,
    reward: {
      shards: 45,
      lore: 'side-rook-choir',
      loreTitle: 'The Rook Ledger',
      loreBody:
        'The rooks keep a ledger of every voice that tried to silence the belfry. Chanters are ' +
        'numbered in the margin, not named. When the last mark is crossed, the ledger will be ' +
        'closed, and the birds will permit one song.',
    },
    lines: {
      offer: [
        'Four chanters still hold the belfry silence together.',
        'Quiet them and the rooks will owe you a song.',
      ],
      progress: ['Fewer voices every pass. The rooks are counting.'],
      done: [
        'The ledger is closed. One song is yours to ask for.',
        'Listen close; the birds do not repeat themselves.',
      ],
    },
  },
  {
    id: 'gauntlet-vow',
    title: 'The Gauntlet Vow',
    giver: 'Ash-sealed King',
    area: 'crypt',
    kind: 'arena',
    target: 'arena:gauntlet',
    count: 1,
    reward: {
      shards: 60,
      lore: 'side-king-gauntlet',
      loreTitle: 'The Vow Under the Blades',
      loreBody:
        'The king carved his vow into the gauntlet floor where no ash could reach it. Every blade ' +
        'in the arcade was once a promise he could not keep. Clear the drill, and the stone will ' +
        'remember which of them was his.',
    },
    lines: {
      offer: [
        'Clear the Obsidian Gauntlet in one unbroken run.',
        'My vow is cut beneath those blades. Bring it back to me.',
      ],
      progress: ['The arcade seals until the last wave falls. Do not retreat.'],
      done: [
        'The stone remembered. My vow is lighter than it was.',
        'Spend this as a king would: badly, and on someone else.',
      ],
    },
  },
  {
    id: 'chapel-lamp',
    title: 'A Lamp for the Chapel',
    giver: 'Herald of the Sundial',
    area: 'cloister',
    kind: 'visit',
    target: 'bell-chapel',
    count: 1,
    reward: {
      shards: 30,
      lore: 'side-herald-lamp',
      loreTitle: 'The Lamp Before the Chains',
      loreBody:
        'The Herald set a lamp in the Silent Clapper Chapel before the chains were forged, and has ' +
        'never been able to return. If a knight lights it again, the chapel will know the dawn was ' +
        'not a rumor. He asks only that you stand a moment in the quiet.',
    },
    lines: {
      offer: [
        'Reach the Silent Clapper Chapel and stand in its quiet.',
        'I left a lamp there before the chains. See if it still holds.',
      ],
      progress: ['East of the second spire, past the skybridge.'],
      done: [
        'Then the quiet kept it. The dawn was never only a rumor.',
        'Take this, and carry the chapel a little further.',
      ],
    },
  },
];

/** Lifecycle of one quest from the player's point of view. */
export type SideStatus = 'offered' | 'active' | 'ready' | 'done';

/** Persisted quest progress. `progress` maps quest id to counted events. */
export type SideState = {
  accepted: string[];
  done: string[];
  progress: Record<string, number>;
};

export function emptySide(): SideState {
  return { accepted: [], done: [], progress: {} };
}

function findQuest(id: string): SideQuest | undefined {
  return SIDE_QUESTS.find((quest) => quest.id === id);
}

/** True when `state` has accepted `id` and not yet turned it in. */
function isOpen(state: SideState, id: string): boolean {
  return state.accepted.includes(id) && !state.done.includes(id);
}

/**
 * Accept an offer. Unknown, already accepted or finished ids are ignored, and
 * the input state is never mutated.
 */
export function accept(state: SideState, id: string): SideState {
  if (!findQuest(id) || state.accepted.includes(id) || state.done.includes(id)) return state;
  return { accepted: [...state.accepted, id], done: state.done, progress: state.progress };
}

export type SideEvent =
  | { type: 'kill'; kind: string }
  | { type: 'enter'; area: string }
  | { type: 'lore'; id: string }
  | { type: 'arena'; id: string };

/** Does this world event advance this kind of quest? */
function matchesEvent(quest: SideQuest, event: SideEvent): boolean {
  if (event.type === 'kill') return quest.kind === 'slay' && quest.target === event.kind;
  if (event.type === 'enter') return quest.kind === 'visit' && quest.target === event.area;
  if (event.type === 'lore') return quest.kind === 'collect';
  return (
    quest.kind === 'arena' &&
    (quest.target === event.id || quest.target === `arena:${event.id}`)
  );
}

/**
 * Advance every accepted, unfinished quest that the event matches. Kills and
 * rooms met before accepting are ignored; progress is capped at `count`. Returns
 * the same state object when nothing changed, else a fresh immutable state.
 */
export function onEvent(state: SideState, event: SideEvent): SideState {
  let progress: Record<string, number> | null = null;
  for (const id of state.accepted) {
    if (!isOpen(state, id)) continue;
    const quest = findQuest(id);
    if (!quest || !matchesEvent(quest, event)) continue;
    const current = (progress ?? state.progress)[id] ?? 0;
    if (current >= quest.count) continue;
    if (progress === null) progress = { ...state.progress };
    progress[id] = Math.min(quest.count, current + 1);
  }
  return progress === null ? state : { accepted: state.accepted, done: state.done, progress };
}

/** Current lifecycle stage of `quest` under `state`. */
export function sideStatus(quest: SideQuest, state: SideState): SideStatus {
  if (state.done.includes(quest.id)) return 'done';
  if ((state.progress[quest.id] ?? 0) >= quest.count) return 'ready';
  if (state.accepted.includes(quest.id)) return 'active';
  return 'offered';
}

export type TurnInResult = {
  ok: boolean;
  state: SideState;
  reward?: SideQuest['reward'];
};

/**
 * Pay out a ready quest exactly once. Anything not ready (offered, active,
 * already done or unknown) returns `ok: false` and the untouched state.
 */
export function turnIn(state: SideState, id: string): TurnInResult {
  const quest = findQuest(id);
  if (!quest || sideStatus(quest, state) !== 'ready') return { ok: false, state };
  return {
    ok: true,
    state: { accepted: state.accepted, done: [...state.done, id], progress: state.progress },
    reward: quest.reward,
  };
}

function knownIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const entry of value) {
    if (typeof entry !== 'string' || seen.has(entry) || !findQuest(entry)) continue;
    seen.add(entry);
    ids.push(entry);
  }
  return ids;
}

/**
 * Tolerant loader for a saved `SideState`. Any malformed JSON, wrong shape or
 * unknown/forged id collapses to an empty or trimmed state instead of throwing;
 * known ids survive and progress is clamped to each quest's count.
 */
export function parseSide(raw: string | null): SideState {
  if (raw === null || raw.length === 0) return emptySide();
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return emptySide();
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return emptySide();
  const record = parsed as Record<string, unknown>;
  const accepted = knownIds(record.accepted);
  const done = knownIds(record.done);
  const progress: Record<string, number> = {};
  const stored = record.progress;
  if (typeof stored === 'object' && stored !== null && !Array.isArray(stored)) {
    for (const [id, value] of Object.entries(stored as Record<string, unknown>)) {
      if (id === '__proto__' || id === 'prototype' || id === 'constructor') continue;
      const quest = findQuest(id);
      if (!quest || typeof value !== 'number' || !Number.isFinite(value)) continue;
      progress[id] = Math.max(0, Math.min(quest.count, Math.floor(value)));
    }
  }
  return { accepted, done, progress };
}
