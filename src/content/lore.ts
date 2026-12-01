import type { AreaId } from '../region.ts';

export type LorePage = {
  id: string;
  area: AreaId;
  title: string;
  body: string;
  /** Fraction of the room half-extent on the local x axis. */
  dx: number;
  /** Fraction of the room half-extent on the local z axis. */
  dz: number;
};

/**
 * Hollow Knight style fragments: local, non-chronological, in-world voices.
 * Together they sketch the drowned bell, the two chains, the ash-sealed king
 * and the Sovereign waiting under the sanctum. Each names a real landmark
 * from region.ts.
 */

export const LORE: readonly LorePage[] = [
  {
    id: 'courtyard-vow',
    area: 'courtyard',
    title: 'The Sundial Vow',
    dx: 0.55,
    dz: -0.35,
    body:
      'Banners of six houses were nailed to this dial, and six hands swore to hold the courtyard. ' +
      'Only the shadow of the gnomon still keeps the watch. If the bell beneath the water rings, ' +
      'do not answer it alone.',
  },
  {
    id: 'cloister-tide',
    area: 'cloister',
    title: 'A Warning at the Tide',
    dx: -0.62,
    dz: 0.48,
    body:
      'The water rose to the second stair the night the bell was drowned. We rang it once to warn ' +
      'the courtyard. Something under the nave rang back, an octave low. Keep to the dry stones, ' +
      'and do not follow a lantern that has no moth.',
  },
  {
    id: 'forge-order',
    area: 'forge',
    title: 'Crucible Work Order',
    dx: 0.42,
    dz: -0.66,
    body:
      'Shift four: keep the crucible at white heat. The chain links come up from the crypt faster ' +
      'than we can quench them, and the Seneschal counts every one. If the cinder hammer stops, ' +
      'leave the gallery. Do not look into the crucible for a face.',
  },
  {
    id: 'crypt-king',
    area: 'crypt',
    title: 'The Sealed King',
    dx: -0.58,
    dz: -0.44,
    body:
      'Here the king was laid, with ash packed into the seams of the stone and a vow cut over his ' +
      'hands. He asked not to be woken. The effigy has no eyes because the sculptors could not ' +
      'bear to carve what watched them.',
  },
  {
    id: 'rookery-ledger',
    area: 'rookery',
    title: "Rook's Ledger",
    dx: 0.52,
    dz: 0.57,
    body:
      'Rook tally: eleven birds before the smoke, nine after. The perch holds a hook for whoever ' +
      'climbs this high, and the birds will trade it for a quiet hour. South is the forge. East is ' +
      'the belfry, and the belfry is not ours.',
  },
  {
    id: 'belfry-charge',
    area: 'belfry',
    title: "The Seneschal's Charge",
    dx: -0.52,
    dz: 0.62,
    body:
      'I am set to keep the carillon silent until the Sovereign wakes. The chain is my hand, the ' +
      'bell is my throat, and the skybridge is my spine. Break one and the others will still find ' +
      'you. Break all three, and I will know your name.',
  },
  {
    id: 'sanctum-edict',
    area: 'sanctum',
    title: 'Edict of the Obsidian Throne',
    dx: 0.5,
    dz: -0.52,
    body:
      'Let no knight pass the ash veil until the two chains are broken. Let no chain be broken ' +
      'until the two Seneschals are still. The throne was carved from a single night, and the ' +
      'Sovereign has been sitting in it ever since, listening to the bells not ring.',
  },
  {
    id: 'sanctuary-hearth',
    area: 'sanctuary',
    title: "Hearthkeeper's Note",
    dx: -0.62,
    dz: -0.52,
    body:
      'Rest here as long as you like; the hearth does not count the hours. Leave a shard if you ' +
      'have one, and take a breath if you do not. The old road west goes under the water now. I ' +
      'keep the lantern lit for the ones who come back up.',
  },
  {
    id: 'vault-inventory',
    area: 'vault',
    title: 'Sun Lock Inventory',
    dx: 0.56,
    dz: 0.36,
    body:
      'Four plates, four shadows, one noon. The lock was built to open only when every plate is ' +
      'pressed at once, which is a riddle for people with more hands than sense. Inside: two ' +
      'shards, a map, and a letter I was told to burn. I did not burn it.',
  },
  {
    id: 'well-pact',
    area: 'well',
    title: 'The Moonwell Pact',
    dx: -0.46,
    dz: 0.56,
    body:
      'Drink at the new moon and the well will show you the road you did not take. Drink at the ' +
      'full and it will show you the one you did. The pact is simple: you give it a memory, it ' +
      'gives you a shortcut, and neither of you mentions the price again.',
  },
  {
    id: 'gauntlet-drill',
    area: 'gauntlet',
    title: 'Obsidian Drill',
    dx: 0.62,
    dz: 0.52,
    body:
      'Blade arcade, third bell. Two lines of obsidian, one chanter, no retreat. We drilled here ' +
      'until the floor remembered our boots. If the chanter\'s ring closes, the whole arcade goes ' +
      'quiet, and quiet is how the Seneschal hears you.',
  },
  {
    id: 'foundry-roster',
    area: 'cinder-foundry',
    title: 'Cinder Shift Roster',
    dx: -0.52,
    dz: -0.58,
    body:
      'Night shift: stoke, pour, quench, repeat. The hammer waterfall drowned out the shouting, so ' +
      'we learned to read lips. When the crucible garden bloomed green, the foreman said it was a ' +
      'good omen. The foreman is not on the next roster.',
  },
  {
    id: 'cooling-ticket',
    area: 'cinder-cooling',
    title: 'Ticket to the Garden',
    dx: 0.46,
    dz: -0.5,
    body:
      'One cooling gallery, two hours, no armour. The crucible garden is the only green thing left ' +
      'in the foundry, and the moths have found it too. Take the north door if the heat follows ' +
      'you. Take the south door if it does not.',
  },
  {
    id: 'undercroft-ledger',
    area: 'sunken-undercroft',
    title: 'Ledger of the Sunken Nave',
    dx: -0.56,
    dz: 0.42,
    body:
      'Sixth flood. The saint\'s nave is under three steps of water and the mosaic still points ' +
      'the way out. We moved the reliquary up, then down, then gave up. If you can read the tide ' +
      'marks, the lowest one is a door, not a stain.',
  },
  {
    id: 'spire-watch',
    area: 'bell-spire',
    title: 'Skybridge Watch',
    dx: 0.56,
    dz: -0.52,
    body:
      'From the skybridge you can see both chains at once, and the Sovereign\'s light under the ' +
      'crypt. The second Seneschal walks this span at night. It does not look down. That is not ' +
      'mercy; it is a promise that the drop is longer than you think.',
  },
  {
    id: 'ossuary-child',
    area: 'ossuary-garden',
    title: "A Child's Note",
    dx: -0.52,
    dz: -0.62,
    body:
      'I planted a boneflower for my brother where the white roots turn. The gardener says flowers ' +
      'do not grow from names, but this one did. If you find it, say his name out loud. It is Teo. ' +
      'He was very small, and he was not afraid of the dark.',
  },
];
