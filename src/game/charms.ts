export type CharmId =
  | 'sunfire'
  | 'froststep'
  | 'gale'
  | 'mirror'
  | 'storm'
  | 'thornbloom'
  | 'whirlwind'
  | 'compass';

export type SynergyId = 'steam_burst' | 'tempest_parry' | 'blossom_cyclone';

export interface CharmSpec {
  id: CharmId;
  name: string;
  slot: 'Attack' | 'Dodge' | 'Block' | 'Body' | 'Loot';
  color: string;
  icon: string;
  desc: string;
}

export interface SynergySpec {
  id: SynergyId;
  name: string;
  pair: [CharmId, CharmId];
  color: string;
  desc: string;
}

export const CHARMS: readonly CharmSpec[] = [
  {
    id: 'sunfire',
    name: 'Sunfire Edge',
    slot: 'Attack',
    color: '#ff8a4c',
    icon: '☀',
    desc: 'Sword hits ignite foes, scorching them for bonus burn damage over time.',
  },
  {
    id: 'froststep',
    name: 'Froststep Dew',
    slot: 'Dodge',
    color: '#78e0ff',
    icon: '❄',
    desc: 'Dodge rolls leave a shimmering frost ring that chills & slows nearby foes.',
  },
  {
    id: 'gale',
    name: 'Gale Ribbon',
    slot: 'Attack',
    color: '#88f0b4',
    icon: '〰',
    desc: '+20% swiftness and +28% wider sword cleave range.',
  },
  {
    id: 'mirror',
    name: 'Mirror Buckler',
    slot: 'Block',
    color: '#a8d8ff',
    icon: '◈',
    desc: 'Wider timed parry window; parrying blasts nearby foes with a shockwave.',
  },
  {
    id: 'storm',
    name: 'Storm Crest',
    slot: 'Attack',
    color: '#d9a4ff',
    icon: '⚡',
    desc: 'Every 3rd combo finisher chains lightning to up to 3 nearby enemies.',
  },
  {
    id: 'thornbloom',
    name: 'Thornbloom Heart',
    slot: 'Body',
    color: '#ff94b8',
    icon: '✿',
    desc: '+2 Max Hearts immediately, heals 2 hearts, and slain foes can drop heal dew.',
  },
  {
    id: 'whirlwind',
    name: 'Whirlwind Fang',
    slot: 'Dodge',
    color: '#ffe27a',
    icon: '✦',
    desc: 'Dash-Strikes strike for +1 bonus damage and fire a crescent wind blade.',
  },
  {
    id: 'compass',
    name: 'Golden Compass',
    slot: 'Loot',
    color: '#f7c95c',
    icon: '✧',
    desc: '+50% Sun Shards & Combo score, and hidden relics chime brightly nearby.',
  },
] as const;

export const SYNERGIES: readonly SynergySpec[] = [
  {
    id: 'steam_burst',
    name: 'Steam Burst',
    pair: ['sunfire', 'froststep'],
    color: '#ffb4dc',
    desc: 'Striking a chilled foe with Sunfire (or chilling a burning foe) triggers a 3-damage Steam Nova!',
  },
  {
    id: 'tempest_parry',
    name: 'Tempest Parry',
    pair: ['mirror', 'storm'],
    color: '#b8c8ff',
    desc: 'Blocking or parrying unleashes a room-wide chain-lightning counter!',
  },
  {
    id: 'blossom_cyclone',
    name: 'Blossom Cyclone',
    pair: ['gale', 'whirlwind'],
    color: '#a6ffcf',
    desc: 'Dash-Strikes unleash a 360° whirlwind cleave with double range!',
  },
] as const;

export function charmById(id: CharmId): CharmSpec {
  return CHARMS.find((c) => c.id === id) ?? CHARMS[0];
}

export class BuildState {
  readonly charms = new Set<CharmId>();
  readonly synergies = new Set<SynergyId>();

  has(id: CharmId): boolean {
    return this.charms.has(id);
  }

  hasSynergy(id: SynergyId): boolean {
    return this.synergies.has(id);
  }

  /** Adds a charm and returns any newly unlocked Duo Synergy. */
  add(id: CharmId): SynergySpec | null {
    this.charms.add(id);
    for (const syn of SYNERGIES) {
      if (this.synergies.has(syn.id)) continue;
      if (this.charms.has(syn.pair[0]) && this.charms.has(syn.pair[1])) {
        this.synergies.add(syn.id);
        return syn;
      }
    }
    return null;
  }

  reset(): void {
    this.charms.clear();
    this.synergies.clear();
  }

  /** Picks 3 unowned charms deterministically from a seeded PRNG, slightly favoring synergy completions. */
  rollOffer(rand: () => number): CharmSpec[] {
    const pool = CHARMS.filter((c) => !this.charms.has(c.id));
    if (pool.length <= 3) return pool;

    // Sort with synergy-completing charm boosted to improve fun buildcraft discovery
    const weighted = pool.map((c) => {
      const completesSynergy = SYNERGIES.some(
        (s) =>
          !this.synergies.has(s.id) &&
          ((s.pair[0] === c.id && this.charms.has(s.pair[1])) || (s.pair[1] === c.id && this.charms.has(s.pair[0]))),
      );
      return { charm: c, key: rand() + (completesSynergy ? 0.55 : 0) };
    });
    weighted.sort((a, b) => b.key - a.key);
    return weighted.slice(0, 3).map((w) => w.charm);
  }

  bladeColor(): string {
    if (this.hasSynergy('steam_burst')) return '#ff9fd8';
    if (this.hasSynergy('blossom_cyclone')) return '#94ffd0';
    if (this.has('storm')) return '#d59eff';
    if (this.has('sunfire')) return '#ff9554';
    if (this.has('whirlwind')) return '#ffe57a';
    if (this.has('gale')) return '#8bf2bc';
    return '#fff2cf';
  }
}
