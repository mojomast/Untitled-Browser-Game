import { RELICS } from './content/relics.ts';
import type { RelicDef, RelicId } from './content/relics.ts';
import type { MetaState } from './meta';
import type { SeededRng } from './rng';

export { RELICS } from './content/relics.ts';
export type { RelicDef, RelicId, RelicTag } from './content/relics.ts';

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
