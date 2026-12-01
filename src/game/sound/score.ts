// Pure procedural score for the Little Fox Neon zones. No imports, no side effects.

export type Theme = {
  id: string;
  bpm: number;
  root: number;
  scale: number[];
  mood: string;
};

export type NoteEvent = {
  layer: 'pad' | 'bass' | 'perc' | 'lead';
  step: number;
  midi: number;
  dur: number;
  vel: number;
};

const THEMES: Record<string, Theme> = {
  court: { id: 'court', bpm: 76, root: 60, scale: [0, 2, 4, 7, 9], mood: 'morning' },
  meadow: { id: 'meadow', bpm: 84, root: 62, scale: [0, 2, 4, 5, 7, 9, 11], mood: 'morning' },
  fen: { id: 'fen', bpm: 68, root: 55, scale: [0, 2, 3, 5, 7, 8, 10], mood: 'moonlit' },
  root: { id: 'root', bpm: 62, root: 43, scale: [0, 2, 3, 5, 7, 8, 10], mood: 'moonlit' },
  gale: { id: 'gale', bpm: 100, root: 67, scale: [0, 2, 4, 6, 7, 9, 11], mood: 'sunshower' },
  gloam: { id: 'gloam', bpm: 72, root: 51, scale: [0, 1, 3, 5, 6, 8, 10], mood: 'dusk' },
  keeper: { id: 'keeper', bpm: 88, root: 48, scale: [0, 2, 3, 5, 6, 8, 10], mood: 'dusk' },
  boss: { id: 'boss', bpm: 140, root: 45, scale: [0, 1, 3, 5, 7, 8, 10], mood: 'dusk' },
  title: { id: 'title', bpm: 92, root: 57, scale: [0, 2, 4, 7, 9], mood: 'sunshower' },
  bellmead: { id: 'bellmead', bpm: 96, root: 64, scale: [0, 2, 4, 7, 9], mood: 'morning' },
  saltglass: { id: 'saltglass', bpm: 80, root: 52, scale: [0, 2, 3, 7, 8], mood: 'moonlit' },
  hush: { id: 'hush', bpm: 66, root: 50, scale: [0, 2, 3, 5, 7, 10], mood: 'dusk' },
};

const FALLBACK: Theme = THEMES.court;

export function themeFor(id: string): Theme {
  const found = THEMES[id];
  return found ?? FALLBACK;
}

/** Duration of one 16th-note step. */
export function stepSeconds(bpm: number): number {
  return 60 / bpm / 4;
}

function makeRng(seed: number): () => number {
  let s = (seed | 0) ^ 0x9e3779b9;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Build one bar (16 sixteenth-note steps) of note events for a theme. */
export function barEvents(theme: Theme, bar: number, level: number, seed: number): NoteEvent[] {
  const scale = theme.scale;
  const root = theme.root;
  const safeBar = Math.max(0, Math.floor(bar));
  const lvl = Math.max(0, Math.min(3, Math.floor(level)));
  const rng = makeRng(((seed | 0) + safeBar * 40503) | 0);
  const seedTint = 0.55 + (((seed >>> 0) % 9) * 0.04);

  const progression = [0, 3, 4, 5];
  const deg = progression[safeBar % 4] ?? 0;

  const note = (degree: number, octave: number): number => {
    const idx = ((degree % scale.length) + scale.length) % scale.length;
    const wrap = Math.floor(degree / scale.length);
    return root + scale[idx] + (wrap + octave) * 12;
  };

  const events: NoteEvent[] = [];

  // Pad: one sustained chord for the bar.
  for (const offset of [0, 2, 4]) {
    events.push({ layer: 'pad', step: 0, midi: note(deg + offset, 0), dur: 16, vel: 0.42 });
  }

  // Bass: root/fifth walk, one octave down.
  const bassSteps = [0, 4, 8, 12];
  for (const step of bassSteps) {
    const pick = Math.floor(rng() * 3);
    const offset = pick === 0 ? 0 : pick === 1 ? 4 : 2;
    events.push({ layer: 'bass', step, midi: note(deg + offset, -1), dur: 3, vel: 0.6 });
  }

  // Percussion enters at level 1.
  if (lvl >= 1) {
    events.push({ layer: 'perc', step: 0, midi: 36, dur: 1, vel: 0.9 });
    events.push({ layer: 'perc', step: 8, midi: 36, dur: 1, vel: 0.85 });
    events.push({ layer: 'perc', step: 4, midi: 38, dur: 1, vel: 0.7 });
    events.push({ layer: 'perc', step: 12, midi: 38, dur: 1, vel: 0.72 });
    for (let step = 2; step < 16; step += 2) {
      events.push({ layer: 'perc', step, midi: 42, dur: 1, vel: 0.24 + rng() * 0.16 });
    }
    if (lvl >= 3) {
      events.push({ layer: 'perc', step: 4, midi: 36, dur: 1, vel: 0.65 });
      events.push({ layer: 'perc', step: 12, midi: 36, dur: 1, vel: 0.65 });
    }
  }

  // Lead enters at level 2 as a sparse plucked melody.
  if (lvl >= 2) {
    const leadSteps = [0, 3, 6, 8, 11, 14];
    let leadCount = 0;
    for (const step of leadSteps) {
      if (rng() < 0.28) continue;
      const pick = Math.floor(rng() * scale.length);
      const lift = lvl >= 3 ? 12 : 0;
      events.push({
        layer: 'lead',
        step,
        midi: note(deg + pick, 1) + lift,
        dur: 1.5,
        vel: Math.min(1, seedTint + rng() * 0.2),
      });
      leadCount += 1;
    }
    if (leadCount === 0) {
      const pick = Math.floor(rng() * scale.length);
      const lift = lvl >= 3 ? 12 : 0;
      events.push({
        layer: 'lead',
        step: 0,
        midi: note(deg + pick, 1) + lift,
        dur: 1.5,
        vel: Math.min(1, seedTint + rng() * 0.2),
      });
    }
  }

  return events;
}
