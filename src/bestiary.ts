export type FoeRole = 'fodder' | 'striker' | 'ranged' | 'tank' | 'support' | 'elite' | 'boss';

export type FoeSpec = {
  kind: string;
  name: string;
  hp: number;
  radius: number;
  poise: number;
  teleSeconds: number;
  counter: string;
  role: FoeRole;
  tint: number;
};

export const BESTIARY: readonly FoeSpec[] = [
  { kind: 'beetle', name: 'Armored Beetle', hp: 5, radius: 0.56, poise: 3, teleSeconds: 0.48, counter: 'Dodge across the charge lane, then punish.', role: 'striker', tint: 0x9fbf91 },
  { kind: 'skeleton', name: 'Bone Skeleton', hp: 3, radius: 0.46, poise: 3, teleSeconds: 0.42, counter: 'Step outside the slash arc and counterattack.', role: 'fodder', tint: 0xe4ddca },
  { kind: 'wisp', name: 'Fire Wisp', hp: 3, radius: 0.46, poise: 3, teleSeconds: 0.58, counter: 'Deflect the bolt or close in while it recovers.', role: 'ranged', tint: 0xff9a48 },
  { kind: 'golem', name: 'Stone Golem', hp: 8, radius: 0.78, poise: 7, teleSeconds: 0.68, counter: 'Leave the slam disc and use a charged heavy.', role: 'tank', tint: 0xa7a9b2 },
  { kind: 'boss', name: 'Sovereign Beetle', hp: 18, radius: 1.05, poise: 12, teleSeconds: 0.62, counter: 'Read each lane and stay close inside the slam ring.', role: 'boss', tint: 0xe2bd78 },
  { kind: 'shade', name: 'Crypt Shade', hp: 4, radius: 0.48, poise: 3, teleSeconds: 0.52, counter: 'Track the blink, then dash-strike the recovery.', role: 'striker', tint: 0xa793e8 },
  { kind: 'moth', name: 'Lantern Moth', hp: 3, radius: 0.46, poise: 3, teleSeconds: 0.7, counter: 'Keep moving off the mine and throw a javelin.', role: 'ranged', tint: 0x82d7ed },
  { kind: 'bulwark', name: 'Shield Bulwark', hp: 7, radius: 0.78, poise: 7, teleSeconds: 0.46, counter: 'Flank the shield or break it with a spin.', role: 'tank', tint: 0x86a9d8 },
  { kind: 'lancer', name: 'Crypt Lancer', hp: 4, radius: 0.46, poise: 5, teleSeconds: 0.5, counter: 'Sidestep the thrust and heavy the long recovery.', role: 'striker', tint: 0xe0b568 },
  { kind: 'chanter', name: 'Bell Chanter', hp: 4, radius: 0.46, poise: 3, teleSeconds: 1.15, counter: 'Rush the chant and interrupt before silence lands.', role: 'support', tint: 0xc27be0 },
  { kind: 'seneschal', name: 'Chain Seneschal', hp: 16, radius: 0.9, poise: 10, teleSeconds: 0.62, counter: 'Bait the yank, then punish the thrust recovery.', role: 'elite', tint: 0xd89358 },
  { kind: 'hexer', name: 'Hex Acolyte', hp: 4, radius: 0.46, poise: 3, teleSeconds: 1, counter: 'Keep moving or interrupt the rune with any hit.', role: 'support', tint: 0xb172e8 },
  { kind: 'gargoyle', name: 'Gargoyle', hp: 7, radius: 0.72, poise: 7, teleSeconds: 0.9, counter: 'Dodge the landing ring and heavy the grounded statue.', role: 'tank', tint: 0x9399aa },
  { kind: 'mite', name: 'Ember Mite', hp: 2, radius: 0.32, poise: 1, teleSeconds: 0.35, counter: 'Use spin or sweeping attacks to clear the pack.', role: 'fodder', tint: 0xff7138 },
  { kind: 'sentinel', name: 'Prism Sentinel', hp: 6, radius: 0.55, poise: 6, teleSeconds: 0.9, counter: 'Flank the lens or hook past its frontal guard.', role: 'striker', tint: 0x78d8ef },
  { kind: 'caster', name: 'Rime Cantor', hp: 4, radius: 0.46, poise: 3, teleSeconds: 0.95, counter: 'Leave the frost disc or strike the cantor before the bolt leaves.', role: 'ranged', tint: 0x7ec8ff },
  { kind: 'charger', name: 'Aegis Charger', hp: 7, radius: 0.7, poise: 6, teleSeconds: 0.55, counter: 'Sidestep the shielded rush, then hit the open flank.', role: 'tank', tint: 0x8fd0c2 },
  { kind: 'swooper', name: 'Gale Swooper', hp: 4, radius: 0.44, poise: 3, teleSeconds: 0.82, counter: 'Dodge the landing ring and punish the grounded bird.', role: 'striker', tint: 0x9ad7ff },
  { kind: 'burrower', name: 'Salt Burrower', hp: 5, radius: 0.5, poise: 4, teleSeconds: 1.05, counter: 'Watch the sand disc and step off before it erupts.', role: 'striker', tint: 0xc4a06a },
  { kind: 'splitter', name: 'Glass Splitter', hp: 5, radius: 0.52, poise: 4, teleSeconds: 0.5, counter: 'Break the glass, then sweep the mites that spill out.', role: 'fodder', tint: 0xd0b0e8 },
  { kind: 'harrier', name: 'Gale Harrier', hp: 14, radius: 0.92, poise: 9, teleSeconds: 0.72, counter: 'Phase one dives; phase two slams. Punish each recovery.', role: 'elite', tint: 0x6ec8ff },
];

export function foeSpec(kind: string): FoeSpec {
  const spec = BESTIARY.find((entry) => entry.kind === kind);
  if (!spec) throw new Error(`Unknown foe kind: ${kind}`);
  return spec;
}
