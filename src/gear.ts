/**
 * World-found upgrades. They live in the meta save beside the sanctuary shop,
 * and a run applies them through the same build stats as relics.
 * Placeholder pickups for the Gale wing, not locked in SPEC.md.
 */

export type GearId = 'dash-strike' | 'charm-slot';

export type WorldGear = {
  dashStrike: boolean;
  charmSlot: boolean;
};

export const EMPTY_GEAR: WorldGear = {
  dashStrike: false,
  charmSlot: false,
};

export const GEAR_PLACEMENTS: Readonly<Record<string, { id: GearId; x: number; z: number; label: string }>> = {
  'gale-loft': { id: 'dash-strike', x: -6.4, z: 5.4, label: 'GALE DASH' },
  'saltglass-cache': { id: 'charm-slot', x: -5.4, z: 4.8, label: 'HEART LOCKET' },
};

export function readGear(value: unknown): WorldGear {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return { ...EMPTY_GEAR };
  const record = value as Record<string, unknown>;
  return {
    dashStrike: record.dashStrike === true,
    charmSlot: record.charmSlot === true,
  };
}

export function hasGear(gear: WorldGear, id: GearId): boolean {
  return id === 'dash-strike' ? gear.dashStrike : gear.charmSlot;
}

export function grantGear(gear: WorldGear, id: GearId): WorldGear {
  if (hasGear(gear, id)) return gear;
  return id === 'dash-strike' ? { ...gear, dashStrike: true } : { ...gear, charmSlot: true };
}
