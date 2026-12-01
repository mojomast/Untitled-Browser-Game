export const SAVE_KEY = 'little-fox-neon-codex-v1';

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

function nonNegativeInteger(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && Number.isInteger(value) && value >= 0 ? value : 0;
}

export function parseSave(raw: string | null): CodexSave {
  const fallback = emptySave();
  if (raw === null || raw.length === 0) return fallback;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return fallback;
    const value = parsed as Record<string, unknown>;
    if (value.v !== 1) return fallback;
    const kills: Record<string, number> = {};
    if (typeof value.kills === 'object' && value.kills !== null && !Array.isArray(value.kills)) {
      for (const [kind, count] of Object.entries(value.kills)) {
        if (kind === '__proto__' || kind === 'constructor' || kind === 'prototype') continue;
        if (typeof count === 'number' && Number.isFinite(count) && count >= 0) kills[kind] = count;
      }
    }
    return {
      v: 1,
      lore: strings(value.lore),
      kills,
      areas: strings(value.areas),
      achievements: strings(value.achievements),
      difficulty: value.difficulty === 'story' || value.difficulty === 'normal' || value.difficulty === 'hard' ? value.difficulty : 'normal',
      cycle: nonNegativeInteger(value.cycle),
      seenIntro: value.seenIntro === true,
      textSpeed:
        value.textSpeed === 'slow' || value.textSpeed === 'normal' || value.textSpeed === 'fast' || value.textSpeed === 'instant'
          ? value.textSpeed
          : 'normal',
      bestTime: typeof value.bestTime === 'number' && Number.isFinite(value.bestTime) && value.bestTime > 0 ? value.bestTime : null,
      finished: nonNegativeInteger(value.finished),
    };
  } catch {
    return fallback;
  }
}

export function serialize(s: CodexSave): string {
  return JSON.stringify(s);
}

export function addKill(s: CodexSave, kind: string): CodexSave {
  const kills = { ...s.kills };
  const previous = kills[kind];
  kills[kind] = (typeof previous === 'number' && Number.isFinite(previous) && previous >= 0 ? previous : 0) + 1;
  return { ...s, kills };
}

export function addLore(s: CodexSave, id: string): CodexSave {
  return s.lore.includes(id) ? { ...s, lore: s.lore.slice() } : { ...s, lore: [...s.lore, id] };
}

export function addArea(s: CodexSave, id: string): CodexSave {
  return s.areas.includes(id) ? { ...s, areas: s.areas.slice() } : { ...s, areas: [...s.areas, id] };
}

export function addAchievements(s: CodexSave, ids: readonly string[]): CodexSave {
  const achievements = s.achievements.slice();
  const owned = new Set(achievements);
  for (const id of ids) {
    if (owned.has(id)) continue;
    owned.add(id);
    achievements.push(id);
  }
  return { ...s, achievements };
}

export function questBeats(prev: number, next: number, ids: readonly string[]): string[] {
  if (!Number.isFinite(prev) || !Number.isFinite(next) || ids.length === 0) return [];
  const from = Math.floor(prev);
  const to = Math.max(0, Math.min(ids.length, Math.floor(next)));
  if (from === next || to <= from) return [];
  const beats: string[] = [];
  for (let index = Math.max(0, from); index < to; index++) beats.push(`${ids[index]}:done`);
  if (to < ids.length) beats.push(`${ids[to]}:start`);
  else beats.push('ending');
  return beats;
}
