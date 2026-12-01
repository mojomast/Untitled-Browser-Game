import type { QualityTier } from '../render/pipeline';
import type { CharmId, SynergyId } from './charms';
import type { PadLayout } from './metro';
import type { RunStats } from './achievements';
import { clampStep, QUESTS } from './quests';
import { readUpgradeFlags } from './content.ts';

export { readUpgradeFlags };

export type BlessingId = 'vitality' | 'keen_blade' | 'swift_paws' | 'lucky_dew';

/** Challenge modifiers for a single run. Numbers are pilot placeholders. */
export type RunModifier = 'standard' | 'glass' | 'rush' | 'swarm' | 'relic';

export interface ModifierSpec {
  id: RunModifier;
  name: string;
  blurb: string;
}

export const MODIFIERS: readonly ModifierSpec[] = [
  { id: 'standard', name: 'Standard', blurb: 'The garden as written.' },
  { id: 'glass', name: 'Glass Paw', blurb: '1 heart. Score ×1.4. Gentle i-frames still apply.' },
  { id: 'rush', name: 'Dusk Rush', blurb: 'Pace target 3:00. Score ×1.15, plus a clear bonus.' },
  { id: 'swarm', name: 'Swarm Tide', blurb: 'Extra foes in the glade and fen. Score ×1.1.' },
  { id: 'relic', name: 'Relic Hunt', blurb: 'The north gate waits for a relic. All 5 relics or the clear ranks no higher than B.' },
] as const;

export interface ModifierRecord {
  bestTimeSec: number | null;
  bestScore: number;
  clears: number;
}

export const RELIC_GOAL = 5;
export const MOTE_GOAL = 3;
export const RUSH_PACE_SEC = 180;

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

export type TouchMode = 'auto' | 'on' | 'off';

export interface PlayerSettings {
  quality: QualityTier | null;
  reducedShake: boolean;
  reducedFlash: boolean;
  reducedMotion: boolean;
  highContrast: boolean;
  gentleMode: boolean;
  largeHud: boolean;
  /** 0–1 multiplier on the synthesized bus. 0.7 matches the original loudness. */
  masterVolume: number;
  touchControls: TouchMode;
  /** Radial stick deadzone, 0.05–0.45. */
  deadzone: number;
  rumble: boolean;
  padLayout: PadLayout;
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
  pounceUnlocked: boolean;
  fenQuestsCleared: number;
  motesBanked: number;
  lastModifier: RunModifier;
  modifierBests: Record<RunModifier, ModifierRecord>;
  seenHints: string[];
  burrowUnlocked: boolean;
  sightUnlocked: boolean;
  glideUnlocked: boolean;
  /** Comma-separated map cell indices. */
  explored: string;
  shrinesLit: string[];
  lastShrine: string | null;
  secrets: string[];
  soilOpen: boolean;
  bridgeOpen: boolean;
  gloamOpen: boolean;
  questStep: number;
  stats?: RunStats;
  /** Scent Trail, learned in Bellmeadow. Older saves load locked. */
  scentUnlocked: boolean;
  /** Cloud Hop, learned in Hush Grove. Older saves load locked. */
  hopUnlocked: boolean;
}

/** Missing upgrade flags on an older little-fox-neon-v1 save stay locked. */
const STORAGE_KEY = 'little-fox-neon-v1';

function legacyQuestStep(parsed: Partial<SaveData>): number {
  if (parsed.glideUnlocked === true && typeof parsed.victories === 'number' && parsed.victories > 0) return QUESTS.length;
  let step = 0;
  const unlocks = [
    ['pounce', parsed.pounceUnlocked],
    ['burrow', parsed.burrowUnlocked],
    ['sight', parsed.sightUnlocked],
    ['glide', parsed.glideUnlocked],
  ] as const;
  for (const [ability, unlocked] of unlocks) {
    if (!unlocked) continue;
    const index = QUESTS.findIndex((quest) => quest.grants === ability);
    if (index >= 0) step = Math.max(step, index + 1);
  }
  return step;
}

function emptyModifierBests(): Record<RunModifier, ModifierRecord> {
  const row = (): ModifierRecord => ({ bestTimeSec: null, bestScore: 0, clears: 0 });
  return { standard: row(), glass: row(), rush: row(), swarm: row(), relic: row() };
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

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
      reducedMotion: prefersReducedMotion(),
      highContrast: false,
      gentleMode: false,
      largeHud: false,
      masterVolume: 0.7,
      touchControls: 'auto',
      deadzone: 0.18,
      rumble: true,
      padLayout: 'garden',
    },
    pounceUnlocked: false,
    burrowUnlocked: false,
    sightUnlocked: false,
    glideUnlocked: false,
    explored: '',
    shrinesLit: [],
    lastShrine: null,
    secrets: [],
    soilOpen: false,
    bridgeOpen: false,
    gloamOpen: false,
    questStep: 0,
    scentUnlocked: false,
    hopUnlocked: false,
    fenQuestsCleared: 0,
    motesBanked: 0,
    lastModifier: 'standard',
    modifierBests: emptyModifierBests(),
    seenHints: [],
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
      const bests = emptyModifierBests();
      const incoming = parsed.modifierBests ?? ({} as Partial<Record<RunModifier, ModifierRecord>>);
      (Object.keys(bests) as RunModifier[]).forEach((id) => {
        const row = incoming[id];
        if (!row) return;
        bests[id] = {
          bestTimeSec: typeof row.bestTimeSec === 'number' ? row.bestTimeSec : null,
          bestScore: typeof row.bestScore === 'number' ? row.bestScore : 0,
          clears: typeof row.clears === 'number' ? row.clears : 0,
        };
      });
      const last = parsed.lastModifier;
      const lastModifier: RunModifier =
        last === 'glass' || last === 'rush' || last === 'swarm' || last === 'relic' || last === 'standard'
          ? last
          : 'standard';
      const layout = parsed.settings?.padLayout;
      const padLayout: PadLayout = layout === 'shield' ? 'shield' : 'garden';
      const dead = parsed.settings?.deadzone;
      return {
        ...base,
        ...parsed,
        blessings: { ...base.blessings, ...(parsed.blessings ?? {}) },
        settings: {
          ...base.settings,
          ...(parsed.settings ?? {}),
          padLayout,
          deadzone: typeof dead === 'number' ? Math.min(0.45, Math.max(0.05, dead)) : base.settings.deadzone,
          rumble: parsed.settings?.rumble !== false,
        },
        seenCharms: Array.isArray(parsed.seenCharms) ? parsed.seenCharms : [],
        seenSynergies: Array.isArray(parsed.seenSynergies) ? parsed.seenSynergies : [],
        seenHints: Array.isArray(parsed.seenHints) ? parsed.seenHints.filter((h) => typeof h === 'string') : [],
        modifierBests: bests,
        lastModifier,
        pounceUnlocked: parsed.pounceUnlocked === true,
        fenQuestsCleared: typeof parsed.fenQuestsCleared === 'number' ? parsed.fenQuestsCleared : 0,
        motesBanked: typeof parsed.motesBanked === 'number' ? parsed.motesBanked : 0,
        burrowUnlocked: parsed.burrowUnlocked === true,
        sightUnlocked: parsed.sightUnlocked === true,
        glideUnlocked: parsed.glideUnlocked === true,
        explored: typeof parsed.explored === 'string' ? parsed.explored : '',
        shrinesLit: Array.isArray(parsed.shrinesLit) ? parsed.shrinesLit.filter((s) => typeof s === 'string') : [],
        lastShrine: typeof parsed.lastShrine === 'string' ? parsed.lastShrine : null,
        secrets: Array.isArray(parsed.secrets) ? parsed.secrets.filter((s) => typeof s === 'string') : [],
        soilOpen: parsed.soilOpen === true,
        bridgeOpen: parsed.bridgeOpen === true,
        gloamOpen: parsed.gloamOpen === true,
        questStep: typeof parsed.questStep === 'number' ? clampStep(parsed.questStep) : legacyQuestStep(parsed),
        ...readUpgradeFlags(parsed),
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

  seenHint(id: string): boolean {
    return this.data.seenHints.includes(id);
  }

  noteHint(id: string): void {
    if (this.seenHint(id)) return;
    this.data.seenHints.push(id);
    this.save();
  }

  modifierRecord(id: RunModifier): ModifierRecord {
    return this.data.modifierBests[id] ?? { bestTimeSec: null, bestScore: 0, clears: 0 };
  }

  recordRun(opts: {
    won: boolean;
    timeSec: number;
    score: number;
    maxCombo: number;
    shardsEarned: number;
    relicsFound: number;
    modifier: RunModifier;
    motesFound: number;
    questCleared: boolean;
  }): { newBestTime: boolean; newBestScore: boolean; newModifierTime: boolean; newModifierScore: boolean } {
    this.data.totalRuns += 1;
    this.data.shards += opts.shardsEarned;
    this.data.relicsFoundTotal += opts.relicsFound;
    this.data.motesBanked += opts.motesFound;
    if (opts.questCleared) this.data.fenQuestsCleared += 1;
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

    const row = this.modifierRecord(opts.modifier);
    let newModifierScore = false;
    if (opts.score > row.bestScore) {
      row.bestScore = opts.score;
      newModifierScore = true;
    }
    let newModifierTime = false;
    if (opts.won) {
      row.clears += 1;
      if (row.bestTimeSec === null || opts.timeSec < row.bestTimeSec) {
        row.bestTimeSec = opts.timeSec;
        newModifierTime = true;
      }
    }
    this.data.modifierBests[opts.modifier] = row;
    this.save();
    return { newBestTime, newBestScore, newModifierTime, newModifierScore };
  }

  resetProgress(): void {
    const keepSettings = { ...this.data.settings };
    this.data = defaultSave();
    this.data.settings = keepSettings;
    this.save();
  }
}

export function computeRank(
  won: boolean,
  score: number,
  timeSec: number,
  damageTaken: number,
  relics: number,
  relicHunt = false,
): 'S' | 'A' | 'B' | 'C' {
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
  let rank: 'S' | 'A' | 'B' | 'C';
  if (pts >= 9) rank = 'S';
  else if (pts >= 6) rank = 'A';
  else if (pts >= 4) rank = 'B';
  else rank = 'C';
  if (relicHunt && relics < RELIC_GOAL && (rank === 'S' || rank === 'A')) rank = 'B';
  return rank;
}
