/**
 * Lore tablets, the Hunter's Journal, and the completion total.
 *
 * This module is deliberately pure: it has no imports and no browser access so
 * the headless test runner can load it directly. The zone ids, foe kinds, and
 * area labels below are hard-coded copies of the world data; update them when
 * zones.ts or bestiary.ts changes.
 */

export type LorePage = {
  id: string;
  area: string;
  title: string;
  body: string;
  x: number;
  z: number;
};

/** Human-readable zone names, keyed by the ids used in zones.ts. */
export const AREA_NAMES: Readonly<Record<string, string>> = {
  court: 'Sunlit Courtyard',
  fen: 'Lantern Fen',
  root: 'Rootway',
  gale: 'Gale Span',
  gloam: 'Gloam Pocket',
  boss: 'Moss Warden Sanctuary',
  orchard: 'Windfall Orchard',
  burrows: 'Rabbit Warrens',
  mire: 'Starlit Mire',
  cliffs: 'Kite Cliffs',
  hollow: 'Ember Hollow',
  bellmead: 'Bellmeadow',
  saltglass: 'Saltglass Reach',
  hush: 'Hush Grove',
};

const AREA_IDS = [
  'court',
  'fen',
  'root',
  'gale',
  'gloam',
  'boss',
  'orchard',
  'burrows',
  'mire',
  'cliffs',
  'hollow',
  'bellmead',
  'saltglass',
  'hush',
];

/**
 * Local, fragmentary records. Placement matters: border warnings sit near the
 * joins, memorials sit where the dead fell, and work orders sit next to the
 * structures they describe.
 */
export const LORE: readonly LorePage[] = [
  {
    id: 'court-gate',
    area: 'court',
    title: 'Border Gate Warning',
    body: "Carved where the meadow meets the sanctuary path: \"Traveller, turn your lantern low. The six columns remember every loud thing. The blossom is not sleeping.\"",
    x: 6.9,
    z: 15.1,
  },
  {
    id: 'court-sundial',
    area: 'court',
    title: 'The Sundial Note',
    body: "A child's chalk note, half rained away: \"The sun stopped at noon and never moved again. Mother says the Warden is sleeping. Do not wake it with your laughing.\"",
    x: -5.8,
    z: 9.1,
  },
  {
    id: 'fen-ferry',
    area: 'fen',
    title: "Ferryman's Warning",
    body: "Scratched into a reed punt: \"Past the seventh lantern the water remembers feet. Pay the bell, not the ferryman. If the moth lights your name, turn back.\"",
    x: -5.2,
    z: 19.0,
  },
  {
    id: 'fen-memorial',
    area: 'fen',
    title: 'Memorial to the Drowned',
    body: "Thirteen smooth stones ring the channel. Each bears a pawprint and a tally: \"We kept the lamps lit so the roots would not cross. The roots crossed anyway.\"",
    x: 4.6,
    z: 24.2,
  },
  {
    id: 'root-workorder',
    area: 'root',
    title: "Tender's Work Order",
    body: "A soil-stained ledger: \"Gate Three will not close. Bind it with root, not rope. The little lamp must stay lit; when it gutters, the earth listens for a heartbeat.\"",
    x: -14.4,
    z: 22.1,
  },
  {
    id: 'gale-launch',
    area: 'gale',
    title: 'Launch Stone Etching',
    body: "Etched beside the pale stone: \"Three gaps, three winds. Take the feather, not the bridge. The kites know which way the world fell.\"",
    x: 16.6,
    z: 17.4,
  },
  {
    id: 'gloam-bars',
    area: 'gloam',
    title: 'Behind the Violet Bars',
    body: "The bars hum like a held breath. A voice beneath them: \"I kept the dark in one room so it would not fill the house. If you can see me, you are already too close.\"",
    x: -7.6,
    z: -23.5,
  },
  {
    id: 'boss-columns',
    area: 'boss',
    title: 'Sanctuary Dedication',
    body: "Six columns, six names worn smooth. The plinth reads: \"Here sleeps the Moss Warden, crowned in blossom, keeper of the last green. Let no lantern burn too near.\"",
    x: 5.9,
    z: -19.9,
  },
  {
    id: 'orchard-ladder',
    area: 'orchard',
    title: 'Toppled Ladder Ledger',
    body: "Nailed to the fallen ladder: \"The pear tree was split by lightning the night the sky-kites rose. We gathered the fruit anyway. The Warden does not eat, but it watches.\"",
    x: -33.8,
    z: 5.2,
  },
  {
    id: 'burrows-door',
    area: 'burrows',
    title: 'Note Beneath the Blue Door',
    body: "A round blue door, nailed shut from the inside. A child's hand writes: \"If the tunnels are quiet, it means the Snapper is listening. Sing to it. It hates singing.\"",
    x: -34.1,
    z: 32.6,
  },
  {
    id: 'mire-observatory',
    area: 'mire',
    title: 'Drowned Observatory Log',
    body: "A waterlogged field log: \"The constellations moved. We charted them until the peat swallowed the lenses. Gloam is not darkness; it is a tide. It came up through the roots.\"",
    x: 36.7,
    z: 18.3,
  },
  {
    id: 'cliffs-kite',
    area: 'cliffs',
    title: 'Ribbon Bell Message',
    body: "A paper ribbon tied to the tallest kite: \"We climbed so high the garden looked like a map. The Keeper below wanted it that way. Do not trust a view that flatters you.\"",
    x: 37.0,
    z: -16.8,
  },
  {
    id: 'hollow-hearth',
    area: 'hollow',
    title: 'Hearth Tree Ember',
    body: "Held inside a red ember: \"When the hearth tree burns without smoke, the Warden dreams the whole valley green. Someone must wake hungry, or the green becomes a cage.\"",
    x: 5.9,
    z: -43.1,
  },
  {
    id: 'bellmead-bell',
    area: 'bellmead',
    title: 'Milkweed Bell Note',
    body: 'Tied to a bell clapper: "The butter marsh rings for a kind paw. Follow the sweet thread. It knows where the quiet grove is hiding."',
    x: 2.2,
    z: 36.2,
  },
  {
    id: 'saltglass-mirror',
    area: 'saltglass',
    title: 'Salt Mirror Shard',
    body: 'Etched on a salt shard: "The hart sleeps until the veil is parted. Step out of the painted rings. The glass crack is only a shortcut."',
    x: 26.2,
    z: 36.2,
  },
  {
    id: 'hush-grove',
    area: 'hush',
    title: 'Hush Grove Marker',
    body: 'Scratched under moss: "Burrowers may pass. The cloud stones hop a crack and nothing wider. The fox keeps this grove quiet."',
    x: -33.2,
    z: -6.2,
  },
];

const JOURNAL_KEYS = [
  'slime',
  'beetle',
  'sprite',
  'boss',
  'lurker',
  'moth',
  'snapper',
  'wisp',
  'keeper',
  'thornling',
  'mole',
  'stag',
  'glowcap',
  'bumble',
  'toad',
  'newt',
  'hare',
  'cricket',
  'hart',
];

/**
 * One narrator voice throughout: a patient field hunter who respects the
 * creatures more than the hunt. Note 1 names the beast, note 2 reads its tell,
 * and note 3 gives the counter plus an aside.
 */
export const JOURNAL: Record<string, { notes: readonly [string, string, string] }> = {
  slime: {
    notes: [
      'A translucent pouch of dew and appetite, common wherever the meadow stays damp.',
      'It gathers itself before a lunge, trembling like a held droplet.',
      'Dodge the lunge and clear the splits; a heavy strike pops the whole puddle at once.',
    ],
  },
  beetle: {
    notes: [
      'A lacquered beetle wearing a thicket for a shell; it walks like a small, angry hedge.',
      'It lowers its horn and paw-scrapes the ground before charging in a straight line.',
      'Bait the charge into a wall and punish the crash; the stunned shell opens like a door.',
    ],
  },
  sprite: {
    notes: [
      'A drifting seed-pod with a bright eye, forever shedding pale spores.',
      'It pauses midair and swells before spitting a slow orb of spores.',
      'Deflect the orb or close the distance; it has almost no shell once you are near.',
    ],
  },
  boss: {
    notes: [
      "The valley's crowned gardener, grown huge and patient in the ruined sanctuary.",
      'It lifts both arms before each pattern, and the blossom crown dims a heartbeat early.',
      'Read each pattern and strike during recovery; the blossom opens after a missed slam.',
    ],
  },
  lurker: {
    notes: [
      'A long, reed-coloured ambusher that lies flat among the fen stems.',
      'The reeds bend inward just before it rises and lunges for your ankles.',
      'Wait for the rise, then dodge or parry the lunge; it is clumsy on open water.',
    ],
  },
  moth: {
    notes: [
      "A soft-winged moth that carries a lantern's warmth on its dusty back.",
      'It circles once, then folds its wings tight before diving at the light you carry.',
      'Sidestep the dive and catch it while it recovers; the glow fades when it is frightened.',
    ],
  },
  snapper: {
    notes: [
      'A root-plated burrower that wears the forest floor as armour.',
      'The painted soil bulges and cracks in a ring before it snaps upward.',
      'Leave the painted soil, then land a heavy strike; its shell is only thin on top.',
    ],
  },
  wisp: {
    notes: [
      'A knot of wind and bright thread that never quite touches the ground.',
      'It draws a long breath and the grass leans away before it fires a wind lane.',
      'Step across the lane or glide above it; the wisp must rest after every gust.',
    ],
  },
  keeper: {
    notes: [
      'A tall, quiet warden of the dark, bound behind violet bars it once raised itself.',
      'It holds its staff overhead and the room darkens before the slam lands.',
      'Hold Foxfire Sight through the slam tell; the marked joint cracks under a heavy blow.',
    ],
  },
  thornling: {
    notes: [
      'A walking briar with three bright thorns and a grudge against open ground.',
      'It rattles its thorns and plants itself before throwing them in a wide fan.',
      'Close in or dodge between the three thorns; it cannot throw what it cannot aim.',
    ],
  },
  mole: {
    notes: [
      'A velvet-furred digger that treats the warrens as one long, warm tunnel.',
      'It circles underfoot, and a ring of dirt rises before it breaks the surface.',
      'Step out of the dirt ring and punish its dizziness; the mole hates clean air.',
    ],
  },
  stag: {
    notes: [
      'An antlered grazer grown mossy and territorial in the high orchard.',
      'It paws twice and lowers its antlers before charging down a narrow lane.',
      'Sidestep the arrow lane so it rams a wall; the antlers stay stuck for a breath.',
    ],
  },
  glowcap: {
    notes: [
      'A small, luminous cap that walks on pale roots and hums to its kin.',
      'It pulses brighter and reaches toward its pack before a shielding hum begins.',
      'Kill the glowing support before it shields its pack; the hum dies with the cap.',
    ],
  },
  bumble: {
    notes: [
      'A round pollen bee that drifts over the milkweed and sneezes in gold.',
      'It swells and paints a circle on the grass before the puff pops.',
      'Step out of the swelling pollen puff, then tap it while it wheezes.',
    ],
  },
  toad: {
    notes: [
      'A low mossy toad that treats every footstep as a drum to answer.',
      'It crouches, the painted circle widens, and then the whole body slams.',
      'Leave the painted slam circle and answer with a heavy strike.',
    ],
  },
  newt: {
    notes: [
      'A cinder-bellied newt that keeps its distance and aims with its tail.',
      'The tail glows and a bright line lies on the ground before the ember flies.',
      'Sidestep the glowing tail line or bat the ember back with a swing.',
    ],
  },
  hare: {
    notes: [
      'A ribbon-eared hare that bolts in one straight, honest line.',
      'Both ears fold flat a breath before it commits to the dash.',
      'The ears flatten before the dash. Step aside and punish the stumble.',
    ],
  },
  cricket: {
    notes: [
      'A small singer that stays near its tuft and mends whoever can hear it.',
      'The wings blur and a wide ring grows before the note lands.',
      'Silence the song before the ring mends its friends and nips your paws.',
    ],
  },
  hart: {
    notes: [
      'The guardian of Saltglass Reach, pale as salt and patient as stone.',
      'Its antlers brighten before a sweep, and a wide ring warns of the stomp.',
      'Back out of the antler sweep, then leave the stomp ring and strike.',
    ],
  },
};

/** Kills required to unlock each journal tier. */
export const JOURNAL_TIERS: readonly number[] = [1, 4, 10];

export function journalTier(kills: number): 0 | 1 | 2 | 3 {
  if (!Number.isFinite(kills) || kills <= 0) return 0;
  if (kills >= JOURNAL_TIERS[2]) return 3;
  if (kills >= JOURNAL_TIERS[1]) return 2;
  if (kills >= JOURNAL_TIERS[0]) return 1;
  return 0;
}

export type CodexState = {
  lore: readonly string[];
  kills: Readonly<Record<string, number>>;
  areas: readonly string[];
  secrets: readonly string[];
  upgrades: readonly string[];
};

function uniqueKnown(values: readonly string[], known?: ReadonlySet<string>): number {
  const seen = new Set<string>();
  for (const value of values) {
    if (known && !known.has(value)) continue;
    seen.add(value);
  }
  return seen.size;
}

function fraction(count: number, total: number): number {
  if (!Number.isFinite(total) || total <= 0) return 0;
  return Math.min(1, Math.max(0, count / total));
}

/**
 * Weighted completion out of 100: areas 30, upgrades 25, lore 20, journal 15,
 * secrets 10. Only known lore ids count, duplicates never overflow a category,
 * and 100 is reserved for a truly complete state.
 */
export function completion(
  s: CodexState,
  totals: { areas: number; secrets: number; upgrades: number },
): number {
  const loreIds = new Set(LORE.map((page) => page.id));
  const areaIds = new Set(AREA_IDS);
  const journalKinds = new Set(JOURNAL_KEYS);

  const areaCount = Math.min(uniqueKnown(s.areas, areaIds), Math.max(0, totals.areas));
  const upgradeCount = Math.min(uniqueKnown(s.upgrades), Math.max(0, totals.upgrades));
  const loreCount = Math.min(uniqueKnown(s.lore, loreIds), LORE.length);
  const secretCount = Math.min(uniqueKnown(s.secrets), Math.max(0, totals.secrets));
  let journalCount = 0;
  for (const kind of journalKinds) {
    if ((s.kills[kind] ?? 0) >= 1) journalCount++;
  }

  const weights =
    30 * fraction(areaCount, totals.areas) +
    25 * fraction(upgradeCount, totals.upgrades) +
    20 * fraction(loreCount, LORE.length) +
    15 * fraction(journalCount, journalKinds.size) +
    10 * fraction(secretCount, totals.secrets);

  const complete =
    areaCount >= totals.areas &&
    upgradeCount >= totals.upgrades &&
    loreCount >= LORE.length &&
    journalCount >= journalKinds.size &&
    secretCount >= totals.secrets;

  if (complete) return 100;
  return Math.min(99, Math.max(0, Math.floor(weights + 1e-9)));
}
