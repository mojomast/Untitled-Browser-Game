import type { QualityTier } from '../render/pipeline';
import type { CharmId, SynergyId } from './charms';

export type BlessingId = 'vitality' | 'keen_blade' | 'swift_paws' | 'lucky_dew';

export interface BlessingSpec {
  id: BlessingId;
  name: string;
  cost: number;
  maxRank: number;
  desc: string;
}

export const BLESSINGS: readonly BlessingSpec[] = [
  { id: 'vitality', name: 'Heartroot Blessing', cost: 25, maxRank: 2, desc: '+1 Starting Max Heart per rank.' },
  { id: 'keen_blade', name: 'Sun-Forged Edge', cost: 30, maxRank: 2, desc: '+1 Finisher & Dash-Strike damage per rank.' },
  { id: 'swift_paws', name: 'Meadow Stride', cost: 20, maxRank: 2, desc: '+8% movement & dodge recovery speed per rank.' },
  { id: 'lucky_dew', name: 'Dew Collector', cost: 20, maxRank: 2, desc: '+25% Sun Shards earned from foes & urns per rank.' },
] as const;

export interface PlayerSettings {
  quality: QualityTier | null;
  reducedShake: boolean;
  reducedFlash: boolean;
  highContrast: boolean;
  gentleMode: boolean;
  largeHud: boolean;
}

export interface SaveData {
  shards: number;
  totalRuns: number;
  victories: number;
  bestTimeSec: number | null;
  bestScore: number;
  bestCombo: number;
  relicsFoundTotal: number;
  blessings: Record<BlessingId, number>;
  seenCharms: CharmId[];
  seenSynergies: SynergyId[];
  settings: PlayerSettings;
}

const STORAGE_KEY = 'little-fox-neon-v1';

function defaultSave(): SaveData {
  return {
    shards: 0,
    totalRuns: 0,
    victories: 0,
    bestTimeSec: null,
    bestScore: 0,
    bestCombo: 0,
    relicsFoundTotal: 0,
    blessings: {
      vitality: 0,
      keen_blade: 0,
      swift_paws: 0,
      lucky_dew: 0,
    },
    seenCharms: [],
    seenSynergies: [],
    settings: {
      quality: null,
      reducedShake: false,
      reducedFlash: false,
      highContrast: false,
      gentleMode: false,
      largeHud: false,
    },
  };
}

export class ProgressionStore {
  data: SaveData;

  constructor() {
    this.data = this.load();
  }

  private load(): SaveData {
    const base = defaultSave();
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return base;
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      return {
        ...base,
        ...parsed,
        blessings: { ...base.blessings, ...(parsed.blessings ?? {}) },
        settings: { ...base.settings, ...(parsed.settings ?? {}) },
        seenCharms: Array.isArray(parsed.seenCharms) ? parsed.seenCharms : [],
        seenSynergies: Array.isArray(parsed.seenSynergies) ? parsed.seenSynergies : [],
      };
    } catch {
      return base;
    }
  }

  save(): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Private browsing / quota errors fail silently without blocking gameplay.
    }
  }

  rank(id: BlessingId): number {
    return this.data.blessings[id] ?? 0;
  }

  buyBlessing(id: BlessingId): boolean {
    const spec = BLESSINGS.find((b) => b.id === id);
    if (!spec) return false;
    const current = this.rank(id);
    if (current >= spec.maxRank) return false;
    const price = spec.cost * (current + 1);
    if (this.data.shards < price) return false;
    this.data.shards -= price;
    this.data.blessings[id] = current + 1;
    this.save();
    return true;
  }

  blessingPrice(id: BlessingId): number {
    const spec = BLESSINGS.find((b) => b.id === id);
    if (!spec) return 0;
    return spec.cost * (this.rank(id) + 1);
  }

  noteCharm(id: CharmId): void {
    if (!this.data.seenCharms.includes(id)) {
      this.data.seenCharms.push(id);
      this.save();
    }
  }

  noteSynergy(id: SynergyId): void {
    if (!this.data.seenSynergies.includes(id)) {
      this.data.seenSynergies.push(id);
      this.save();
    }
  }

  recordRun(opts: {
    won: boolean;
    timeSec: number;
    score: number;
    maxCombo: number;
    shardsEarned: number;
    relicsFound: number;
  }): { newBestTime: boolean; newBestScore: boolean } {
    this.data.totalRuns += 1;
    this.data.shards += opts.shardsEarned;
    this.data.relicsFoundTotal += opts.relicsFound;
    if (opts.maxCombo > this.data.bestCombo) this.data.bestCombo = opts.maxCombo;

    let newBestScore = false;
    if (opts.score > this.data.bestScore) {
      this.data.bestScore = opts.score;
      newBestScore = true;
    }

    let newBestTime = false;
    if (opts.won) {
      this.data.victories += 1;
      if (this.data.bestTimeSec === null || opts.timeSec < this.data.bestTimeSec) {
        this.data.bestTimeSec = opts.timeSec;
        newBestTime = true;
      }
    }
    this.save();
    return { newBestTime, newBestScore };
  }

  resetProgress(): void {
    const keepSettings = { ...this.data.settings };
    this.data = defaultSave();
    this.data.settings = keepSettings;
    this.save();
  }
}

export function computeRank(won: boolean, score: number, timeSec: number, damageTaken: number, relics: number): 'S' | 'A' | 'B' | 'C' {
  if (!won) return score >= 1400 ? 'B' : 'C';
  let pts = 0;
  if (timeSec <= 125) pts += 3;
  else if (timeSec <= 185) pts += 2;
  else pts += 1;
  if (damageTaken <= 1) pts += 3;
  else if (damageTaken <= 4) pts += 2;
  else pts += 1;
  pts += Math.min(3, relics);
  if (score >= 2800) pts += 2;
  if (pts >= 9) return 'S';
  if (pts >= 6) return 'A';
  if (pts >= 4) return 'B';
  return 'C';
}
