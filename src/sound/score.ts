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

export const THEMES: Record<string, Theme> = {
  courtyard: { id: 'courtyard', bpm: 92, root: 50, scale: [0, 2, 3, 5, 7, 9, 10], mood: 'wistful neon folk' },
  cloister: { id: 'cloister', bpm: 76, root: 45, scale: [0, 1, 3, 5, 7, 8, 10], mood: 'submerged phrygian choir' },
  forge: { id: 'forge', bpm: 112, root: 40, scale: [0, 2, 3, 5, 7, 8, 10], mood: 'driven industrial minor' },
  crypt: { id: 'crypt', bpm: 68, root: 38, scale: [0, 2, 3, 5, 7, 8, 11], mood: 'harmonic minor dread' },
  rookery: { id: 'rookery', bpm: 104, root: 57, scale: [0, 2, 4, 5, 7, 9, 11], mood: 'bright windborne major' },
  belfry: { id: 'belfry', bpm: 128, root: 52, scale: [0, 2, 3, 5, 7, 9, 10], mood: 'urgent dorian bells' },
  sanctum: { id: 'sanctum', bpm: 144, root: 41, scale: [0, 1, 3, 5, 7, 8, 10], mood: 'relentless boss phrygian' },
  sanctuary: { id: 'sanctuary', bpm: 72, root: 48, scale: [0, 2, 4, 7, 9], mood: 'warm pentatonic respite' },
  vault: { id: 'vault', bpm: 96, root: 43, scale: [0, 2, 3, 5, 7, 8, 10], mood: 'clockwork minor puzzle' },
  well: { id: 'well', bpm: 84, root: 46, scale: [0, 2, 3, 5, 7, 9, 11], mood: 'weightless melodic minor' },
  gauntlet: { id: 'gauntlet', bpm: 132, root: 45, scale: [0, 2, 3, 5, 7, 8, 10], mood: 'unyielding aeolian assault' },
  'gale-aerie': { id: 'gale-aerie', bpm: 118, root: 54, scale: [0, 2, 4, 7, 9], mood: 'windborne major gusts' },
  'gale-loft': { id: 'gale-loft', bpm: 78, root: 49, scale: [0, 2, 4, 7, 9], mood: 'quiet loft pentatonic' },
  'saltglass-cache': { id: 'saltglass-cache', bpm: 88, root: 42, scale: [0, 2, 3, 5, 7, 8, 10], mood: 'glassy minor cache' },
};

export function themeFor(areaId: string): Theme {
  return THEMES[areaId] ?? THEMES.courtyard;
}

export function stepSeconds(bpm: number): number {
  return 60 / bpm / 4;
}

function hashText(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function prng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function pitch(theme: Theme, degree: number, octave = 0): number {
  const length = theme.scale.length;
  const index = ((degree % length) + length) % length;
  const degreeOctave = Math.floor(degree / length);
  return theme.root + theme.scale[index] + 12 * (octave + degreeOctave);
}

export function barEvents(theme: Theme, bar: number, level: 0 | 1 | 2 | 3, seed: number): NoteEvent[] {
  const events: NoteEvent[] = [];
  const barIndex = Math.floor(bar);
  const random = prng((Math.floor(seed) ^ Math.imul(barIndex + 1, 0x9e3779b1) ^ hashText(theme.id)) >>> 0);
  const progression = [0, 5, 3, 4];
  const progressionIndex = ((barIndex % progression.length) + progression.length) % progression.length;
  const chord = progression[progressionIndex] % theme.scale.length;
  const add = (layer: NoteEvent['layer'], step: number, midi: number, dur: number, vel: number): void => {
    events.push({ layer, step, midi, dur, vel: Math.min(1, Math.max(0.01, vel)) });
  };

  for (const offset of [0, 2, 4]) {
    add('pad', 0, pitch(theme, chord + offset, 1), 15.5, 0.42 + random() * 0.08);
  }

  const bassSteps = level === 0 ? [0, 8] : [0, 4, 8, 12];
  for (let i = 0; i < bassSteps.length; i += 1) {
    const degree = chord + (i === bassSteps.length - 1 && random() > 0.45 ? 4 : 0);
    add('bass', bassSteps[i], pitch(theme, degree), level === 0 ? 6.5 : 2.8, 0.58 + random() * 0.18);
  }

  if (level >= 1) {
    const kickSteps = level === 1 ? [0, 8] : level === 2 ? [0, 6, 8, 14] : [0, 3, 6, 8, 11, 14];
    for (const step of kickSteps) add('perc', step, 36, 1.2, 0.76 + random() * 0.2);
    for (const step of [4, 12]) add('perc', step, 38, 1.4, 0.62 + random() * 0.2);
    if (level === 3 && random() > 0.4) add('perc', 15, 38, 0.7, 0.48 + random() * 0.16);
    for (let step = 0; step < 16; step += 2) {
      if (level === 1 && step % 4 === 0) continue;
      add('perc', step, 42, 0.55, 0.25 + random() * (level === 3 ? 0.34 : 0.22));
    }
    if (level === 3) {
      for (const step of [3, 7, 11, 15]) {
        if (random() > 0.42) add('perc', step, 42, 0.4, 0.2 + random() * 0.22);
      }
    }
  }

  if (level >= 2) {
    const leadSteps = level === 2 ? [2, 6, 10, 14] : [0, 2, 4, 6, 8, 10, 12, 14];
    let degree = chord + theme.scale.length * 2;
    for (const step of leadSteps) {
      if (step % 4 === 2) {
        const chordTones = [0, 2, 4];
        degree = chord + theme.scale.length * 2 + chordTones[Math.floor(random() * chordTones.length)];
      } else {
        const movement = [-2, -1, 0, 1, 2];
        degree += movement[Math.floor(random() * movement.length)];
      }
      degree = Math.max(theme.scale.length, Math.min(theme.scale.length * 3 + 2, degree));
      add('lead', step, pitch(theme, degree), level === 2 ? 1.7 : 0.9, 0.42 + random() * 0.28);
    }
  }

  return events;
}
