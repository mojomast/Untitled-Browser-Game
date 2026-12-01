export type SideKind = 'slay' | 'visit' | 'collect' | 'arena';

export type SideReward = {
  /** Shards paid on turn-in, scaled to the shop / meta-upgrade prices. */
  shards: number;
  /** A NEW lore page id (the wiring bee appends it to the codex). */
  lore?: string;
  loreTitle?: string;
  /** 40..360 characters of side-story prose. */
  loreBody?: string;
  /** Optional unique item id, when a quest hands over something. */
  item?: string;
};

export type SideLines = {
  /** 1..4 short lines, each 2..90 characters. */
  offer: readonly string[];
  progress: readonly string[];
  done: readonly string[];
};

export type SideQuest = {
  id: string;
  /** Title shown in the quest log; <= 32 characters. */
  title: string;
  /** SPEAKERS key of the NPC who asks. */
  giver: string;
  /** AREAS id where that giver stands. */
  area: string;
  kind: SideKind;
  /**
   * slay: a non-boss bestiary kind.
   * visit: an area id.
   * collect: the literal 'lore' (any lore pickup counts).
   * arena: a set-piece id of the form `arena:<area id>`.
   */
  target: string;
  /** How many matching events are needed; integer 1..30. */
  count: number;
  reward: SideReward;
  lines: SideLines;
};

/**
 * Givers are spread over six different rooms. Three are the BARK_SPOTS NPCs
 * who already stand in the world; the other three are story speakers who can be
 * placed at their landmark room without a new character. Every reward pairs
 * shards with a unique side-story page, so the payoff is both mechanical and
 * narrative.
 */
export const SIDE_QUESTS: readonly SideQuest[] = [
  {
    id: 'beetle-tally',
    title: 'Beetle Tally',
    giver: 'map_apprentice',
    area: 'courtyard',
    kind: 'slay',
    target: 'beetle',
    count: 6,
    reward: {
      shards: 30,
      lore: 'side-beetle-tally',
      loreTitle: "The Mapmaker's Margin",
      loreBody:
        'The apprentice drew every shell on this map, then drew them again when I asked why. ' +
        'Each beetle is a doorway on a page that remembers what the courtyard forgot. Six shells, ' +
        'six old roads, and one hand still learning to hold the pen.',
    },
    lines: {
      offer: [
        'Six armoured beetles are chewing the courtyard map lines.',
        'Clear them and I will show you the margin I never dared fold.',
      ],
      progress: ['Still counting shells. The margin is patient.'],
      done: [
        'Six shells, six clean roads. The margin is yours now.',
        'Read it before the ink remembers it is only ink.',
      ],
    },
  },
  {
    id: 'hearth-stories',
    title: 'Hearth Stories',
    giver: 'lamp_lighter',
    area: 'sanctuary',
    kind: 'collect',
    target: 'lore',
    count: 3,
    reward: {
      shards: 25,
      lore: 'side-hearth-stories',
      loreTitle: 'The Shelf by the Hearth',
      loreBody:
        'Mira keeps a shelf of pages travelers left by the hearth. She reads them aloud on cold ' +
        'nights so the names stay warm. Three pages are missing; she says their owners are not ' +
        'lost, only late. The lantern is lit either way.',
    },
    lines: {
      offer: [
        'Bring me three pages from the old rooms, any pages.',
        'I read aloud on cold nights, and the shelf is running thin.',
      ],
      progress: ['Any page with a voice still on it will do.'],
      done: [
        'Three pages. The shelf will have a warm night again.',
        'Leave a shard, take a breath. That is the hearth rule.',
      ],
    },
  },
  {
    id: 'tide-pilgrimage',
    title: 'Pilgrimage to the Tide',
    giver: 'well_keeper',
    area: 'well',
    kind: 'visit',
    target: 'sunken-mosaic',
    count: 1,
    reward: {
      shards: 40,
      lore: 'side-well-moon',
      loreTitle: 'The Glass Pilgrims',
      loreBody:
        'The Well Keeper swears the tide mosaic was laid by pilgrims who drank here first. They ' +
        'painted the route in glass so no one would forget the road beneath the water. Moonlight ' +
        'still finds it on the lowest step.',
    },
    lines: {
      offer: [
        'Walk the drowned descent to the Tide Mosaic and stand on it.',
        'The pool has been quiet since the last pilgrim turned back.',
      ],
      progress: ['The mosaic is south of the undercroft. Follow the water.'],
      done: [
        'You stood where the glass remembers the moon. The pool is awake.',
        'Take this. It was promised to whoever finished the road.',
      ],
    },
  },
  {
    id: 'silence-the-choir',
    title: 'Silence the Choir',
    giver: 'Lantern Rook',
    area: 'rookery',
    kind: 'slay',
    target: 'chanter',
    count: 4,
    reward: {
      shards: 45,
      lore: 'side-rook-choir',
      loreTitle: 'The Rook Ledger',
      loreBody:
        'The rooks keep a ledger of every voice that tried to silence the belfry. Chanters are ' +
        'numbered in the margin, not named. When the last mark is crossed, the ledger will be ' +
        'closed, and the birds will permit one song.',
    },
    lines: {
      offer: [
        'Four chanters still hold the belfry silence together.',
        'Quiet them and the rooks will owe you a song.',
      ],
      progress: ['Fewer voices every pass. The rooks are counting.'],
      done: [
        'The ledger is closed. One song is yours to ask for.',
        'Listen close; the birds do not repeat themselves.',
      ],
    },
  },
  {
    id: 'gauntlet-vow',
    title: 'The Gauntlet Vow',
    giver: 'Ash-sealed King',
    area: 'crypt',
    kind: 'arena',
    target: 'arena:gauntlet',
    count: 1,
    reward: {
      shards: 60,
      lore: 'side-king-gauntlet',
      loreTitle: 'The Vow Under the Blades',
      loreBody:
        'The king carved his vow into the gauntlet floor where no ash could reach it. Every blade ' +
        'in the arcade was once a promise he could not keep. Clear the drill, and the stone will ' +
        'remember which of them was his.',
    },
    lines: {
      offer: [
        'Clear the Obsidian Gauntlet in one unbroken run.',
        'My vow is cut beneath those blades. Bring it back to me.',
      ],
      progress: ['The arcade seals until the last wave falls. Do not retreat.'],
      done: [
        'The stone remembered. My vow is lighter than it was.',
        'Spend this as a king would: badly, and on someone else.',
      ],
    },
  },
  {
    id: 'chapel-lamp',
    title: 'A Lamp for the Chapel',
    giver: 'Herald of the Sundial',
    area: 'cloister',
    kind: 'visit',
    target: 'bell-chapel',
    count: 1,
    reward: {
      shards: 30,
      lore: 'side-herald-lamp',
      loreTitle: 'The Lamp Before the Chains',
      loreBody:
        'The Herald set a lamp in the Silent Clapper Chapel before the chains were forged, and has ' +
        'never been able to return. If a knight lights it again, the chapel will know the dawn was ' +
        'not a rumor. He asks only that you stand a moment in the quiet.',
    },
    lines: {
      offer: [
        'Reach the Silent Clapper Chapel and stand in its quiet.',
        'I left a lamp there before the chains. See if it still holds.',
      ],
      progress: ['East of the second spire, past the skybridge.'],
      done: [
        'Then the quiet kept it. The dawn was never only a rumor.',
        'Take this, and carry the chapel a little further.',
      ],
    },
  },
];
