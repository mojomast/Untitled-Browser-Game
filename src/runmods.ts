/**
 * Run oaths, challenge modifiers, Moonwell pacts, and end-of-run grades.
 * Tuning numbers are placeholders for this pilot — not locked in SPEC.md.
 */
import type { SeededRng } from './rng';
import type { KeyValueStore } from './ports/storage.ts';

const SETUP_KEY = 'pixel_knight_neon_setup_v1';

export type OathId = 'unbound' | 'glass' | 'swarm' | 'greed';
export type ModifierId = 'thickShell' | 'keenHunt' | 'bloodPrice';
export type BoonId = 'ember_sip' | 'iron_lung' | 'ghost_step';
export type CurseId = 'brittle' | 'leaden' | 'dulled';

export type OathDef = {
  id: OathId;
  name: string;
  blurb: string;
  risk: string;
  reward: string;
  icon: string;
  damageMult: number;
  scoreMult: number;
  shardMult: number;
  /** Max HP removed at the start of the run, before Oath Brand. */
  hpPenalty: number;
};

export const OATHS: readonly OathDef[] = [
  {
    id: 'unbound',
    name: 'Unbound',
    blurb: 'A straight run. No vow, no extra pay.',
    risk: 'None',
    reward: 'Standard score and shards',
    icon: 'icons/sword.png',
    damageMult: 1,
    scoreMult: 1,
    shardMult: 1,
    hpPenalty: 0,
  },
  {
    id: 'glass',
    name: 'Glass Vow',
    blurb: 'Hit harder, break easier. The Ash Warden takes the throne.',
    risk: '−2 Max HP · Ash Warden boss',
    reward: '+40% damage · +35% score',
    icon: 'icons/fang.png',
    damageMult: 1.4,
    scoreMult: 1.35,
    shardMult: 1.15,
    hpPenalty: 2,
  },
  {
    id: 'swarm',
    name: 'Swarm Pact',
    blurb: 'Every cleared pack calls a second wave.',
    risk: 'Extra foes, then a follow-up wave',
    reward: '+25% score · +20% shards',
    icon: 'icons/whirlwind.png',
    damageMult: 1,
    scoreMult: 1.25,
    shardMult: 1.2,
    hpPenalty: 0,
  },
  {
    id: 'greed',
    name: 'Greed Pact',
    blurb: 'The hearth runs cold. The well pays extra.',
    risk: 'Sanctuary heals only +1 HP and grants no Max HP',
    reward: '+70% shards · +20% score',
    icon: 'icons/crown.png',
    damageMult: 1,
    scoreMult: 1.2,
    shardMult: 1.7,
    hpPenalty: 0,
  },
];

export type ModifierDef = {
  id: ModifierId;
  name: string;
  blurb: string;
  scoreMult: number;
  shardMult: number;
};

export const MODIFIERS: readonly ModifierDef[] = [
  {
    id: 'thickShell',
    name: 'Thick Shell',
    blurb: 'Foes have +35% HP.',
    scoreMult: 1.15,
    shardMult: 1.1,
  },
  {
    id: 'keenHunt',
    name: 'Keen Hunt',
    blurb: 'Telegraphs are shorter and charges are faster.',
    scoreMult: 1.2,
    shardMult: 1.1,
  },
  {
    id: 'bloodPrice',
    name: 'Blood Price',
    blurb: 'Hits deal +1 damage to you. Clean rooms pay more.',
    scoreMult: 1.25,
    shardMult: 1.15,
  },
];

export type WellPact = {
  boon: BoonId;
  curse: CurseId;
  boonName: string;
  curseName: string;
  boonDesc: string;
  curseDesc: string;
  icon: string;
};

const PACTS: readonly WellPact[] = [
  {
    boon: 'ember_sip',
    curse: 'brittle',
    boonName: 'Ember Sip',
    curseName: 'Brittle',
    boonDesc: 'Melee and Spin ignite foes for 2s.',
    curseDesc: '−1 Max HP for the rest of the run.',
    icon: 'icons/cinder.png',
  },
  {
    boon: 'iron_lung',
    curse: 'leaden',
    boonName: 'Iron Lung',
    curseName: 'Leaden',
    boonDesc: '+2 Max HP immediately.',
    curseDesc: '−12% move speed.',
    icon: 'icons/aegis.png',
  },
  {
    boon: 'ghost_step',
    curse: 'dulled',
    boonName: 'Ghost Step',
    curseName: 'Dulled',
    boonDesc: '+18% dodge i-frames.',
    curseDesc: '+28% javelin cooldown.',
    icon: 'icons/cloak.png',
  },
];

export type RunSetup = {
  oath: OathId;
  modifiers: ModifierId[];
};

export function oathById(id: OathId): OathDef {
  return OATHS.find((o) => o.id === id) ?? OATHS[0];
}

export function modifierById(id: ModifierId): ModifierDef {
  const def = MODIFIERS.find((m) => m.id === id);
  if (!def) throw new Error(`Unknown modifier ${id}`);
  return def;
}

export function rollPact(rng: SeededRng): WellPact {
  return rng.pick(PACTS);
}

export function stackMult(oath: OathId, modifiers: readonly ModifierId[], field: 'scoreMult' | 'shardMult'): number {
  let m = oathById(oath)[field];
  for (const id of modifiers) m *= modifierById(id)[field];
  return m;
}

export function loadSetup(store: KeyValueStore): RunSetup {
  try {
    const raw = store.getItem(SETUP_KEY);
    if (!raw) return { oath: 'unbound', modifiers: [] };
    const parsed = JSON.parse(raw) as Partial<RunSetup>;
    const oath = OATHS.some((o) => o.id === parsed.oath) ? (parsed.oath as OathId) : 'unbound';
    const modifiers = (parsed.modifiers ?? []).filter((id): id is ModifierId => MODIFIERS.some((m) => m.id === id));
    return { oath, modifiers };
  } catch {
    return { oath: 'unbound', modifiers: [] };
  }
}

export function saveSetup(setup: RunSetup, store: KeyValueStore): void {
  try {
    store.setItem(SETUP_KEY, JSON.stringify(setup));
  } catch {
    // Ignore private-mode / quota failures.
  }
}

export type GradeLetter = 'S' | 'A' | 'B' | 'C' | 'D';

export function letterGrade(input: {
  won: boolean;
  roomsCleared: number;
  noHitRooms: number;
  damageTaken: number;
  elapsedSec: number;
}): { letter: GradeLetter; reason: string } {
  if (input.won && input.damageTaken <= 3 && input.noHitRooms >= 3 && input.elapsedSec < 480) {
    return { letter: 'S', reason: 'Won clean: three untouched rooms, almost no damage, under 8 minutes.' };
  }
  if (input.won && input.damageTaken <= 8) {
    return { letter: 'A', reason: 'Won while staying ahead of the damage.' };
  }
  if (input.won) {
    return { letter: 'B', reason: 'The boss fell. A cleaner route can still raise the grade.' };
  }
  if (input.roomsCleared >= 3) {
    return { letter: 'C', reason: 'Deep into the run. The next vow can close it.' };
  }
  return { letter: 'D', reason: 'A short run. Take a safer door, or turn a modifier off.' };
}
