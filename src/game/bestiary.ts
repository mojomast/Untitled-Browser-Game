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
  {
    kind: 'slime',
    name: 'Dew Slime',
    hp: 2,
    radius: 0.64,
    poise: 3,
    teleSeconds: 0.52,
    counter: 'Dodge the lunge, then clear the smaller splits.',
    role: 'fodder',
    tint: 0x66cfa8,
  },
  {
    kind: 'beetle',
    name: 'Bramble Beetle',
    hp: 4,
    radius: 0.58,
    poise: 7,
    teleSeconds: 0.6,
    counter: 'Bait its charge into a wall and punish the crash.',
    role: 'elite',
    tint: 0x5876b8,
  },
  {
    kind: 'sprite',
    name: 'Spore Sprite',
    hp: 2,
    radius: 0.44,
    poise: 2.6,
    teleSeconds: 0.66,
    counter: 'Deflect its spore orb or close the distance.',
    role: 'ranged',
    tint: 0xe8789a,
  },
  {
    kind: 'boss',
    name: 'Moss Warden',
    hp: 14,
    radius: 1.24,
    poise: 12,
    teleSeconds: 0.68,
    counter: 'Read each pattern and strike during recovery.',
    role: 'boss',
    tint: 0xc298d6,
  },
  {
    kind: 'lurker',
    name: 'Reed Lurker',
    hp: 3,
    radius: 0.52,
    poise: 4,
    teleSeconds: 0.64,
    counter: 'Wait for the rise, then dodge or parry the lunge.',
    role: 'striker',
    tint: 0x3d4a38,
  },
  {
    kind: 'moth',
    name: 'Lantern Moth',
    hp: 2,
    radius: 0.4,
    poise: 2.6,
    teleSeconds: 0.62,
    counter: 'Sidestep the dive and catch it while it recovers.',
    role: 'striker',
    tint: 0xf4e2a8,
  },
  {
    kind: 'snapper',
    name: 'Soil Snapper',
    hp: 6,
    radius: 0.7,
    poise: 6,
    teleSeconds: 0.72,
    counter: 'Leave the painted soil, then use a heavy strike.',
    role: 'tank',
    tint: 0x6a5344,
  },
  {
    kind: 'wisp',
    name: 'Gale Wisp',
    hp: 3,
    radius: 0.42,
    poise: 3.4,
    teleSeconds: 0.58,
    counter: 'Step across the wind lane or glide above it.',
    role: 'ranged',
    tint: 0xd7fff6,
  },
  {
    kind: 'keeper',
    name: 'Gloam Keeper',
    hp: 14,
    radius: 0.78,
    poise: 9,
    teleSeconds: 0.82,
    counter: 'Hold Foxfire Sight through its slam tell.',
    role: 'elite',
    tint: 0x3a3558,
  },
  {
    kind: 'thornling',
    name: 'Thornling',
    hp: 3,
    radius: 0.48,
    poise: 3.2,
    teleSeconds: 0.8,
    counter: 'Close in or dodge between the three thorns.',
    role: 'ranged',
    tint: 0xa84f78,
  },
  {
    kind: 'mole',
    name: 'Burrow Mole',
    hp: 4,
    radius: 0.55,
    poise: 4.2,
    teleSeconds: 0.7,
    counter: 'Step out of the dirt ring and punish its dizziness.',
    role: 'striker',
    tint: 0x9b6848,
  },
  {
    kind: 'stag',
    name: 'Moss Stag',
    hp: 8,
    radius: 0.82,
    poise: 8,
    teleSeconds: 0.75,
    counter: 'Sidestep the arrow lane so it rams a wall.',
    role: 'tank',
    tint: 0x64865a,
  },
  {
    kind: 'glowcap',
    name: 'Glowcap',
    hp: 2,
    radius: 0.46,
    poise: 2.2,
    teleSeconds: 0.55,
    counter: 'Kill the glowing support before it shields its pack.',
    role: 'support',
    tint: 0x8d72d8,
  },
];

export function foeSpec(kind: string): FoeSpec {
  const spec = BESTIARY.find((entry) => entry.kind === kind);
  if (!spec) throw new Error(`Unknown foe kind: ${kind}`);
  return spec;
}
