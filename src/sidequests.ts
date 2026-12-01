/**
 * Side quests for Pixel Knight Neon (wave 3 proposal).
 *
 * The world's NPCs only ever pointed at the main quest line. This module adds
 * small requests tied to places and foes the player already knows: a slay
 * tally, a small pilgrimage, a lore hunt, or a set-piece arena. It is pure data
 * plus immutable state transitions: no DOM, no renderer, no timers.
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

import { SIDE_QUESTS } from './content/sidequests.ts';
import type { SideQuest } from './content/sidequests.ts';

export { SIDE_QUESTS } from './content/sidequests.ts';
export type { SideKind, SideLines, SideQuest, SideReward } from './content/sidequests.ts';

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
