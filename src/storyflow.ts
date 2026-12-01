export const SAVE_KEY = 'pixel-knight-neon-codex-v1';

export type CodexSave = {
  v: 1;
  lore: string[];
  kills: Record<string, number>;
  areas: string[];
  achievements: string[];
  difficulty: 'story' | 'normal' | 'hard';
  cycle: number;
  seenIntro: boolean;
  textSpeed: 'slow' | 'normal' | 'fast' | 'instant';
  bestTime: number | null;
  finished: number;
};

export function emptySave(): CodexSave {
  return {
    v: 1,
    lore: [],
    kills: {},
    areas: [],
    achievements: [],
    difficulty: 'normal',
    cycle: 0,
    seenIntro: false,
    textSpeed: 'normal',
    bestTime: null,
    finished: 0,
  };
}

function strings(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const result: string[] = [];
  const seen = new Set<string>();
  for (const entry of value) {
    if (typeof entry !== 'string' || seen.has(entry)) continue;
    seen.add(entry);
    result.push(entry);
  }
  return result;
}

function killCounts(value: unknown): Record<string, number> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
  const result: Record<string, number> = {};
  for (const [kind, count] of Object.entries(value)) {
    if (kind === '__proto__' || kind === 'prototype' || kind === 'constructor') continue;
    if (typeof count === 'number' && Number.isFinite(count) && count >= 0) result[kind] = count;
  }
  return result;
}

function nonNegativeInteger(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : 0;
}

export function parseSave(raw: string | null): CodexSave {
  const fallback = emptySave();
  if (raw === null || raw.length === 0) return fallback;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return fallback;
    const record = parsed as Record<string, unknown>;
    if (record.v !== 1) return fallback;
    return {
      v: 1,
      lore: strings(record.lore),
      kills: killCounts(record.kills),
      areas: strings(record.areas),
      achievements: strings(record.achievements),
      difficulty: record.difficulty === 'story' || record.difficulty === 'normal' || record.difficulty === 'hard'
        ? record.difficulty
        : 'normal',
      cycle: nonNegativeInteger(record.cycle),
      seenIntro: typeof record.seenIntro === 'boolean' ? record.seenIntro : false,
      textSpeed: record.textSpeed === 'slow' || record.textSpeed === 'normal'
        || record.textSpeed === 'fast' || record.textSpeed === 'instant'
        ? record.textSpeed
        : 'normal',
      bestTime: typeof record.bestTime === 'number' && Number.isFinite(record.bestTime) && record.bestTime > 0
        ? record.bestTime
        : null,
      finished: nonNegativeInteger(record.finished),
    };
  } catch {
    return fallback;
  }
}

export function serialize(save: CodexSave): string {
  return JSON.stringify(save);
}

export function addKill(save: CodexSave, kind: string): CodexSave {
  return { ...save, kills: { ...save.kills, [kind]: (save.kills[kind] ?? 0) + 1 } };
}

export function addLore(save: CodexSave, id: string): CodexSave {
  return save.lore.includes(id) ? save : { ...save, lore: [...save.lore, id] };
}

export function addArea(save: CodexSave, id: string): CodexSave {
  return save.areas.includes(id) ? save : { ...save, areas: [...save.areas, id] };
}

export function addAchievements(save: CodexSave, ids: readonly string[]): CodexSave {
  const owned = new Set(save.achievements);
  const added: string[] = [];
  for (const id of ids) {
    if (owned.has(id)) continue;
    owned.add(id);
    added.push(id);
  }
  return added.length === 0 ? save : { ...save, achievements: [...save.achievements, ...added] };
}

export function questBeats(prev: number, next: number, ids: readonly string[]): string[] {
  if (next <= prev || ids.length === 0) return [];
  const beats: string[] = [];
  const firstFinished = Math.max(0, prev);
  const lastFinished = Math.min(next, ids.length);
  for (let index = firstFinished; index < lastFinished; index += 1) {
    const id = ids[index];
    if (id !== undefined) beats.push(`${id}:done`);
  }
  if (next < ids.length) {
    const id = ids[next];
    if (id !== undefined) beats.push(`${id}:start`);
  } else if (next === ids.length) {
    beats.push('ending');
  }
  return beats;
}
