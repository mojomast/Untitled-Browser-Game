export type Wave = {
  foes: { kind: string; count: number }[];
  /** Seconds to wait after the start or previous clear before spawning. */
  delay: number;
};

export type SetPiece = {
  id: string;
  area: string;
  title: string;
  intro: string;
  outro: string;
  waves: Wave[];
  reward: { shards: number; item?: string };
  /** Optional environment key interpreted by the scene wiring. */
  hazard?: string;
};

/**
 * Every wave combines battlefield roles, and every finale adds the elite
 * Seneschal to a different supporting cast. Wave health rises within each
 * encounter without relying on large count spikes.
 */
export const SET_PIECES: readonly SetPiece[] = [
  {
    id: 'rookery-last-vigil',
    area: 'rookery',
    title: "The Rooks' Last Vigil",
    intro: 'The perch seals. Lantern wings gather above the broken rook ledger.',
    outro: 'The last lantern lands. The rookery opens its high road to the belfry.',
    waves: [
      { foes: [{ kind: 'moth', count: 2 }, { kind: 'lancer', count: 2 }], delay: 0.8 },
      { foes: [{ kind: 'gargoyle', count: 1 }, { kind: 'moth', count: 3 }], delay: 1.2 },
      {
        foes: [{ kind: 'bulwark', count: 1 }, { kind: 'shade', count: 2 }, { kind: 'sentinel', count: 1 }],
        delay: 1.6,
      },
      {
        foes: [{ kind: 'seneschal', count: 1 }, { kind: 'moth', count: 2 }, { kind: 'shade', count: 2 }],
        delay: 2.2,
      },
    ],
    reward: { shards: 24, item: 'phantom_cloak' },
    hazard: 'gusts',
  },
  {
    id: 'belfry-carillon-lockdown',
    area: 'belfry',
    title: 'Carillon Lockdown',
    intro: 'Chains bar the doors as the silent carillon hums with borrowed voices.',
    outro: 'The borrowed voices break. One chain hangs slack above the open doors.',
    waves: [
      { foes: [{ kind: 'skeleton', count: 4 }, { kind: 'chanter', count: 1 }], delay: 1 },
      { foes: [{ kind: 'bulwark', count: 1 }, { kind: 'wisp', count: 3 }], delay: 1.4 },
      {
        foes: [{ kind: 'beetle', count: 1 }, { kind: 'lancer', count: 2 }, { kind: 'hexer', count: 2 }],
        delay: 1.8,
      },
      {
        foes: [{ kind: 'seneschal', count: 1 }, { kind: 'gargoyle', count: 1 }, { kind: 'chanter', count: 1 }],
        delay: 2.4,
      },
    ],
    reward: { shards: 32, item: 'storm_coil' },
    hazard: 'resonance',
  },
  {
    id: 'gauntlet-third-bell',
    area: 'gauntlet',
    title: 'The Third Bell Drill',
    intro: 'Obsidian blades rise around the arcade. The third bell begins its drill.',
    outro: 'The drill is broken. The blade arcade salutes a knight it could not stop.',
    waves: [
      { foes: [{ kind: 'beetle', count: 2 }, { kind: 'wisp', count: 2 }], delay: 0.8 },
      { foes: [{ kind: 'bulwark', count: 1 }, { kind: 'sentinel', count: 2 }], delay: 1.2 },
      {
        foes: [{ kind: 'mite', count: 6 }, { kind: 'golem', count: 1 }, { kind: 'hexer', count: 1 }],
        delay: 1.6,
      },
      {
        foes: [{ kind: 'seneschal', count: 1 }, { kind: 'bulwark', count: 1 }, { kind: 'wisp', count: 2 }],
        delay: 2.2,
      },
    ],
    reward: { shards: 28, item: 'heavy_gauntlets' },
    hazard: 'blades',
  },
  {
    id: 'bell-spire-last-watch',
    area: 'bell-spire',
    title: 'Skybridge Last Watch',
    intro: 'The skybridge seals above the clouds. The last watch takes its stations.',
    outro: 'The watch is ended. Wind moves freely through the unbound skybridge.',
    waves: [
      { foes: [{ kind: 'shade', count: 2 }, { kind: 'moth', count: 2 }], delay: 1 },
      { foes: [{ kind: 'gargoyle', count: 2 }, { kind: 'hexer', count: 1 }], delay: 1.4 },
      {
        foes: [{ kind: 'sentinel', count: 2 }, { kind: 'lancer', count: 2 }, { kind: 'chanter', count: 1 }],
        delay: 1.8,
      },
      {
        foes: [{ kind: 'seneschal', count: 1 }, { kind: 'gargoyle', count: 1 }, { kind: 'moth', count: 2 }],
        delay: 2.6,
      },
    ],
    reward: { shards: 40, item: 'mirror_sigil' },
    hazard: 'gusts',
  },
];
