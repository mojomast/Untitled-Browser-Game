import type { MetaState } from './meta';
import type { SeededRng } from './rng';

export type RelicId =
  | 'cinder_edge'
  | 'glacial_signet'
  | 'storm_coil'
  | 'thermal_shock'
  | 'executioner_fang'
  | 'phantom_cloak'
  | 'vampiric_chalice'
  | 'aegis_crest'
  | 'ricochet_rune'
  | 'whirlwind_talisman'
  | 'heavy_gauntlets'
  | 'greed_crown'
  | 'mirror_sigil';

export type RelicTag = 'Ember' | 'Frost' | 'Volt' | 'Crit' | 'Aegis' | 'Mobility';

export type RelicDef = {
  id: RelicId;
  name: string;
  socket: 'Attack' | 'Spin' | 'Dash' | 'Javelin' | 'Passive';
  tag: RelicTag;
  icon: string;
  desc: string;
  synergyWith: RelicId[];
  synergyHint?: string;
};

export const RELICS: readonly RelicDef[] = [
  {
    id: 'cinder_edge',
    name: 'Cinder Edge',
    socket: 'Attack',
    tag: 'Ember',
    icon: 'icons/cinder.png',
    desc: 'Melee strikes ignite enemies with Burn (2 dmg over 3s).',
    synergyWith: ['thermal_shock', 'executioner_fang', 'whirlwind_talisman'],
    synergyHint: 'Triggers Thermal Shock & Executioner crits',
  },
  {
    id: 'glacial_signet',
    name: 'Glacial Signet',
    socket: 'Javelin',
    tag: 'Frost',
    icon: 'icons/glacial.png',
    desc: 'Javelin & Spin Chill foes (-42% speed for 4s) and deal +1 dmg.',
    synergyWith: ['thermal_shock', 'executioner_fang', 'ricochet_rune'],
    synergyHint: 'Primes Thermal Shock shatter novas',
  },
  {
    id: 'storm_coil',
    name: 'Storm Coil',
    socket: 'Attack',
    tag: 'Volt',
    icon: 'icons/storm.png',
    desc: 'Every 3rd hit or Dash-Strike arcs Chain Lightning (2 dmg) to 2 foes.',
    synergyWith: ['thermal_shock', 'phantom_cloak', 'executioner_fang'],
    synergyHint: 'Detonates Chilled foes with Thermal Shock',
  },
  {
    id: 'thermal_shock',
    name: 'Thermal Shock',
    socket: 'Passive',
    tag: 'Ember',
    icon: 'icons/thermal.png',
    desc: 'SYNERGY: Hitting a Chilled foe with Burn or Volt triggers a +4 AoE Shatter Nova!',
    synergyWith: ['cinder_edge', 'glacial_signet', 'storm_coil'],
    synergyHint: 'Combine Frost + Ember or Volt',
  },
  {
    id: 'executioner_fang',
    name: "Executioner's Fang",
    socket: 'Attack',
    tag: 'Crit',
    icon: 'icons/fang.png',
    desc: 'SYNERGY: +65% Critical Damage against any Burned, Chilled, or Shocked enemy.',
    synergyWith: ['cinder_edge', 'glacial_signet', 'storm_coil', 'phantom_cloak'],
    synergyHint: 'Huge multiplier with any status applier',
  },
  {
    id: 'phantom_cloak',
    name: 'Phantom Cloak',
    socket: 'Dash',
    tag: 'Mobility',
    icon: 'icons/cloak.png',
    desc: 'Dodge grants +20% i-frames; Perfect Dodge gives Haste & guaranteed next Crit.',
    synergyWith: ['storm_coil', 'executioner_fang'],
    synergyHint: 'Pairs with Dash-Strike & Crit builds',
  },
  {
    id: 'vampiric_chalice',
    name: 'Vampiric Chalice',
    socket: 'Passive',
    tag: 'Aegis',
    icon: 'icons/chalice.png',
    desc: 'Restore +1 HP every 5 kills and +1 HP on every room clear.',
    synergyWith: ['aegis_crest', 'greed_crown'],
  },
  {
    id: 'aegis_crest',
    name: 'Aegis Crest',
    socket: 'Passive',
    tag: 'Aegis',
    icon: 'icons/aegis.png',
    desc: 'Gain +1 regenerating Shield Pip per room that blocks any hit.',
    synergyWith: ['vampiric_chalice', 'heavy_gauntlets'],
  },
  {
    id: 'ricochet_rune',
    name: 'Ricochet Rune',
    socket: 'Javelin',
    tag: 'Volt',
    icon: 'icons/ricochet.png',
    desc: 'Runic Javelin bounces to +2 targets and recharges 45% faster on melee hits.',
    synergyWith: ['glacial_signet', 'thermal_shock'],
    synergyHint: 'Spreads Glacial Chill across whole rooms',
  },
  {
    id: 'whirlwind_talisman',
    name: 'Whirlwind Talisman',
    socket: 'Spin',
    tag: 'Ember',
    icon: 'icons/whirlwind.png',
    desc: 'Spin emits 4 burning ember bolts and cools down 28% faster.',
    synergyWith: ['cinder_edge', 'heavy_gauntlets', 'thermal_shock'],
    synergyHint: 'Ignites groups & triggers Shatter Nova',
  },
  {
    id: 'heavy_gauntlets',
    name: 'Heavy Gauntlets',
    socket: 'Attack',
    tag: 'Crit',
    icon: 'icons/gauntlet.png',
    desc: '+1 dmg on 3rd Combo & Spin, +45% knockback; Wall Slams deal +2 bonus dmg.',
    synergyWith: ['whirlwind_talisman', 'aegis_crest'],
  },
  {
    id: 'greed_crown',
    name: 'Greed Crown',
    socket: 'Passive',
    tag: 'Mobility',
    icon: 'icons/crown.png',
    desc: '+50% Score & Ember Shards earned, plus +14% Move Speed.',
    synergyWith: ['vampiric_chalice', 'phantom_cloak'],
  },
  {
    id: 'mirror_sigil',
    name: 'Mirror Sigil',
    socket: 'Dash',
    tag: 'Crit',
    icon: 'icons/javelin.png',
    desc: 'Perfect Dodges charge Riposte twice as fast. Riposte deals +2 and refunds 30 focus on a kill.',
    synergyWith: ['phantom_cloak', 'executioner_fang'],
    synergyHint: 'Turns perfect dodges into a second Riposte',
  },
];

export function getRelicDef(id: RelicId): RelicDef {
  const def = RELICS.find((r) => r.id === id);
  if (!def) throw new Error(`Unknown relic ${id}`);
  return def;
}

export function hasSynergy(candidate: RelicDef, owned: readonly RelicId[]): boolean {
  return candidate.synergyWith.some((id) => owned.includes(id));
}

export function rollRelicOffers(rng: SeededRng, owned: readonly RelicId[], count = 3): RelicDef[] {
  const pool = RELICS.filter((r) => !owned.includes(r.id));
  if (pool.length <= count) return rng.shuffle(pool);

  // Mildly weight synergy relics if player already has >= 1 relic so builds come alive fast
  const synergyPool = pool.filter((r) => hasSynergy(r, owned));
  const picks: RelicDef[] = [];
  if (owned.length > 0 && synergyPool.length > 0) {
    picks.push(rng.pick(synergyPool));
  }
  const rest = rng.shuffle(pool.filter((r) => !picks.includes(r)));
  while (picks.length < count && rest.length > 0) {
    picks.push(rest.shift()!);
  }
  return rng.shuffle(picks);
}

export type BuildStats = {
  maxHpBonus: number;
  roomShields: number;
  moveSpeedMult: number;
  dodgeCdMult: number;
  dodgeIFrameMult: number;
  spinCdMult: number;
  javelinCdMult: number;
  javelinPierce: number;
  javelinBounces: number;
  javelinDamageBonus: number;
  baseCritChance: number;
  statusCritMult: number;
  finisherBonusDmg: number;
  knockbackMult: number;
  wallSlamBonus: number;
  scoreMult: number;
  hasBurn: boolean;
  hasChill: boolean;
  hasChainLightning: boolean;
  hasThermalShock: boolean;
  hasPhantomCloak: boolean;
  hasVampiric: boolean;
  hasWhirlwindBolts: boolean;
  hasRicochet: boolean;
  perfectFocusMult: number;
  riposteBonus: number;
  riposteRefund: boolean;
  /** Gale Dash: the dodge itself strikes and leaves a trail. */
  dashStrike: boolean;
};

export function computeBuildStats(owned: readonly RelicId[], meta: MetaState): BuildStats {
  const has = (id: RelicId) => owned.includes(id);
  const up = meta.upgrades;
  const gear = meta.gear ?? { dashStrike: false, charmSlot: false };
  return {
    maxHpBonus: up.vitality + (gear.charmSlot ? 1 : 0),
    roomShields: up.aegisWard + (has('aegis_crest') ? 1 : 0) + (gear.charmSlot ? 1 : 0),
    moveSpeedMult: 1 + up.swiftBoots * 0.08 + (has('greed_crown') ? 0.14 : 0),
    dodgeCdMult: Math.max(0.65, 1 - up.swiftBoots * 0.1),
    dodgeIFrameMult: has('phantom_cloak') ? 1.22 : 1,
    spinCdMult: has('whirlwind_talisman') ? 0.72 : 1,
    javelinCdMult: Math.max(0.5, 1 - up.arcaneQuiver * 0.15),
    javelinPierce: 1 + up.arcaneQuiver,
    javelinBounces: has('ricochet_rune') ? 2 : 0,
    javelinDamageBonus: has('glacial_signet') ? 1 : 0,
    baseCritChance: 0.08 + up.keenEdge * 0.1,
    statusCritMult: has('executioner_fang') ? 1.65 : 1.0,
    finisherBonusDmg: has('heavy_gauntlets') ? 1 : 0,
    knockbackMult: has('heavy_gauntlets') ? 1.45 : 1,
    wallSlamBonus: has('heavy_gauntlets') ? 2 : 1,
    scoreMult: has('greed_crown') ? 1.5 : 1,
    hasBurn: has('cinder_edge'),
    hasChill: has('glacial_signet'),
    hasChainLightning: has('storm_coil'),
    hasThermalShock: has('thermal_shock'),
    hasPhantomCloak: has('phantom_cloak'),
    hasVampiric: has('vampiric_chalice'),
    hasWhirlwindBolts: has('whirlwind_talisman'),
    hasRicochet: has('ricochet_rune'),
    perfectFocusMult: has('mirror_sigil') ? 2 : 1,
    riposteBonus: has('mirror_sigil') ? 2 : 0,
    riposteRefund: has('mirror_sigil'),
    dashStrike: gear.dashStrike,
  };
}
