/**
 * Story content and timing rules for Pixel Knight Neon.
 *
 * This module deliberately has no imports or browser side effects. The game,
 * dialogue UI, and Node test runner can all use it without a renderer or DOM.
 * Quest keys mirror QUESTS and card keys mirror AREAS; keeping those source
 * tables authoritative avoids importing runtime game data into this pure module.
 */

export type Mood = 'calm' | 'happy' | 'worried' | 'stern' | 'sad';

export type Line = { speaker: string; text: string; mood?: Mood };

export const SPEAKERS: Record<string, { name: string; portrait: string; color: string }> = {
  'Herald of the Sundial': {
    name: 'Herald of the Sundial',
    portrait: 'px/portraits/bell_keeper.png',
    color: '#ffd978',
  },
  'Ash-sealed King': {
    name: 'Ash-sealed King',
    portrait: 'px/portraits/night_watch.png',
    color: '#aebfff',
  },
  'Lantern Rook': {
    name: 'Lantern Rook',
    portrait: 'px/portraits/path_marker_npc.png',
    color: '#d8b4ff',
  },
  narrator: {
    name: 'Narrator',
    portrait: 'px/portraits/dye_merchant.png',
    color: '#f4e6c8',
  },
  lamp_lighter: {
    name: 'Mira the Lamplighter',
    portrait: 'px/portraits/lamp_lighter.png',
    color: '#ffbd75',
  },
  well_keeper: {
    name: 'Well Keeper',
    portrait: 'px/portraits/well_keeper.png',
    color: '#91dcff',
  },
  map_apprentice: {
    name: 'Map Apprentice',
    portrait: 'px/portraits/map_apprentice.png',
    color: '#9ff0c8',
  },
};

/** Short scenes; each box contains one thought and waits for player input. */
export const SCRIPTS: Record<string, readonly Line[]> = {
  intro: [
    {
      speaker: 'narrator',
      text: 'When the last sunset faded, the bells of the old kingdom fell silent.',
      mood: 'sad',
    },
    {
      speaker: 'Herald of the Sundial',
      text: 'Knight, the Sovereign has bound our dawn with two carillon chains.',
      mood: 'stern',
    },
    {
      speaker: 'Herald of the Sundial',
      text: 'Seek the drowned bell first; its Phase Step will open the ash veil.',
      mood: 'calm',
    },
    {
      speaker: 'lamp_lighter',
      text: 'My hearth in the Lantern Sanctuary is yours when the road grows cruel.',
      mood: 'happy',
    },
    {
      speaker: 'Herald of the Sundial',
      text: 'Break both chains, then face the Sovereign beyond the Ash Crypt.',
      mood: 'stern',
    },
  ],
  ending: [
    {
      speaker: 'narrator',
      text: 'The broken chains fall, and the carillon answers with one clear note.',
      mood: 'calm',
    },
    {
      speaker: 'Ash-sealed King',
      text: 'The ash lifts from my dreams. I remember the sun.',
      mood: 'happy',
    },
    {
      speaker: 'Lantern Rook',
      text: 'No warden walks the skybridge now. The high roads belong to everyone.',
      mood: 'happy',
    },
    {
      speaker: 'Herald of the Sundial',
      text: 'You have unbound the dawn, knight. Let its light guide you home.',
      mood: 'happy',
    },
    {
      speaker: 'narrator',
      text: 'Beyond the sanctum, morning touches every banner in the courtyard.',
      mood: 'calm',
    },
  ],
  'drowned-bell:start': [
    {
      speaker: 'Herald of the Sundial',
      text: 'The bell beneath the Flooded Cloister carries our oldest road-charm.',
      mood: 'calm',
    },
    {
      speaker: 'Herald of the Sundial',
      text: 'Take Phase Step from its tower; the ash veil yields only to a ghost.',
      mood: 'stern',
    },
  ],
  'drowned-bell:done': [
    {
      speaker: 'Herald of the Sundial',
      text: 'The bell answers you. Its Phase Step now moves with your blade.',
      mood: 'happy',
    },
    {
      speaker: 'Herald of the Sundial',
      text: 'Return to the courtyard and dash through the cyan curtain in the west.',
      mood: 'calm',
    },
  ],
  'ash-veil:start': [
    {
      speaker: 'Herald of the Sundial',
      text: "Beyond the courtyard's cyan ash veil, my king sleeps beside his effigy.",
      mood: 'worried',
    },
    {
      speaker: 'Herald of the Sundial',
      text: "Claim his Rook Climb; the forge's green north wall leads to the rooks.",
      mood: 'calm',
    },
  ],
  'ash-veil:done': [
    {
      speaker: 'Ash-sealed King',
      text: 'Rook Climb is yours. The green wall above the forge is your road now.',
      mood: 'happy',
    },
  ],
  'rook-perch:start': [
    {
      speaker: 'Ash-sealed King',
      text: 'The Lantern Rookery hangs above the Magma Forge, beyond the green climb.',
      mood: 'calm',
    },
    {
      speaker: 'Ash-sealed King',
      text: 'Take the Hook from the rooks; only its golden rings cross the high gaps.',
      mood: 'stern',
    },
  ],
  'rook-perch:done': [
    {
      speaker: 'Lantern Rook',
      text: 'The Hook knows your hand. Follow the gold ring east to the Chain Belfry.',
      mood: 'happy',
    },
  ],
  'broken-chain:start': [
    {
      speaker: 'Lantern Rook',
      text: 'The Chain Seneschal binds half our dawn to the belfry carillon.',
      mood: 'worried',
    },
    {
      speaker: 'Lantern Rook',
      text: "Cross the eastern gold ring and break the warden's hold on the chain.",
      mood: 'stern',
    },
  ],
  'broken-chain:done': [
    {
      speaker: 'Lantern Rook',
      text: 'The first chain is broken. Its silence opens the Bell Chain Spire.',
      mood: 'happy',
    },
    {
      speaker: 'Lantern Rook',
      text: 'A second Seneschal waits there. One binding still holds the Sovereign.',
      mood: 'worried',
    },
  ],
  'spire:start': [
    {
      speaker: 'Lantern Rook',
      text: 'A second warden walks the skybridge east of the belfry.',
      mood: 'stern',
    },
    {
      speaker: 'Lantern Rook',
      text: 'Defeat it, and both chains binding the Sovereign will be broken.',
      mood: 'calm',
    },
  ],
  'spire:done': [
    {
      speaker: 'Lantern Rook',
      text: 'The second chain falls. The skybridge is free of its warden.',
      mood: 'happy',
    },
    {
      speaker: 'Herald of the Sundial',
      text: 'Return to the Ash Crypt; the throne beyond its north ring is open.',
      mood: 'calm',
    },
  ],
  'sovereign:start': [
    {
      speaker: 'Herald of the Sundial',
      text: 'The chains are broken, but the Sovereign still dreams on the throne.',
      mood: 'worried',
    },
    {
      speaker: 'Herald of the Sundial',
      text: 'Hook the north ring in the Ash Crypt. End this long night at its source.',
      mood: 'stern',
    },
  ],
  'sovereign:done': [
    {
      speaker: 'narrator',
      text: 'The obsidian throne splits, and the first dawn in an age enters.',
      mood: 'happy',
    },
    {
      speaker: 'Herald of the Sundial',
      text: 'It is done. The dawn belongs to the living again.',
      mood: 'happy',
    },
    {
      speaker: 'lamp_lighter',
      text: 'Come home, knight. The sanctuary lantern is burning for you.',
      mood: 'happy',
    },
  ],
};

/** Titles match AREAS exactly; subtitles name the landmark or its mood. */
export const AREA_CARDS: Record<string, { title: string; subtitle: string }> = {
  courtyard: { title: 'Sunlit Courtyard', subtitle: 'Allied banners stir around the old sundial' },
  cloister: { title: 'Flooded Cloister', subtitle: 'The drowned bell tolls beneath still water' },
  well: { title: 'Moonwell', subtitle: 'Moonlight gathers in a pact-deep pool' },
  forge: { title: 'Magma Forge', subtitle: 'A crucible rains fire over the anvils' },
  crypt: { title: 'Ash Crypt', subtitle: 'An ash-sealed king dreams beneath stone' },
  rookery: { title: 'Lantern Rookery', subtitle: 'Lantern rooks watch from their high perch' },
  belfry: { title: 'Chain Belfry', subtitle: 'Broken chains silence the great carillon' },
  sanctum: { title: "Sovereign's Sanctum", subtitle: 'The obsidian throne waits beyond the chains' },
  sanctuary: { title: 'Lantern Sanctuary', subtitle: 'An evergreen hearth keeps the dark at bay' },
  vault: { title: 'Plate Vault', subtitle: 'Four sun plates guard a hidden promise' },
  gauntlet: { title: 'Obsidian Gauntlet', subtitle: 'Blades of obsidian line the trial arcade' },
  'cinder-foundry': { title: 'Cinder Foundry', subtitle: 'Cinder hammers fall in a fiery cascade' },
  'cinder-cooling': { title: 'Cooling Gallery', subtitle: 'Warm crucibles rest in a verdant garden' },
  'cinder-cache': { title: 'Ember Reliquary', subtitle: 'A hidden ember glows behind the cinders' },
  'sunken-undercroft': { title: 'Sunken Undercroft', subtitle: 'A sunken saint keeps vigil in the nave' },
  'sunken-mosaic': { title: 'Tide Mosaic', subtitle: 'The tide holds a mosaic beneath its glass' },
  'sunken-cache': { title: 'Pearl Airlock', subtitle: 'Pearls mark a pocket of borrowed air' },
  'bell-spire': { title: 'Bell Chain Spire', subtitle: 'A chain skybridge crosses the open clouds' },
  'bell-chapel': { title: 'Silent Clapper Chapel', subtitle: 'A silent clapper hangs in candlelight' },
  'bell-cache': { title: 'Cloudbound Rope Cache', subtitle: 'Coiled ropes rest above the drifting clouds' },
  'ossuary-garden': { title: 'Ossuary Garden', subtitle: 'Boneflowers bloom in the quiet conservatory' },
  'ossuary-memorial': { title: 'White Root Memorial', subtitle: 'White roots cradle the names of the lost' },
  'ossuary-cache': { title: 'Marrow Glass Cache', subtitle: 'Marrow glass glimmers around a hidden cache' },
  'gale-aerie': { title: 'Gale Aerie', subtitle: 'A stormglass nest hangs in the open wind' },
  'gale-loft': { title: 'Windrelight Loft', subtitle: 'A quiet desk keeps the gale dash ready' },
  'saltglass-cache': { title: 'Saltglass Cache', subtitle: 'Saltglass hides a locket behind the hook' },
};

export const BARKS: Record<string, readonly string[]> = {
  lamp_lighter: [
    'The hearth is safe. Rest while it burns.',
    'Even a small lantern can answer the dark.',
    'The courtyard lies north of this sanctuary.',
    'A rested knight makes fewer grave mistakes.',
  ],
  well_keeper: [
    'The Moonwell offers a boon, but never for free.',
    'Listen to the water before you make a vow.',
    'The flooded cloister is just west of here.',
    'Moonlight remembers every promise made here.',
  ],
  map_apprentice: [
    "Gold rooms on my map are ones you've walked.",
    'Green walls want Rook Climb. Gold rings want the Hook.',
    'Every shortcut makes the old roads kinder.',
    'Dashed routes show the next step toward your quest.',
  ],
};

/** Initial standing places for the non-player characters who bark. */
export const BARK_SPOTS: readonly { speaker: string; area: string }[] = [
  { speaker: 'lamp_lighter', area: 'sanctuary' },
  { speaker: 'well_keeper', area: 'well' },
  { speaker: 'map_apprentice', area: 'courtyard' },
];

export const TEXT_SPEEDS = { slow: 30, normal: 45, fast: 60, instant: Infinity };

export type TextSpeed = keyof typeof TEXT_SPEEDS;

function punctuationPause(character: string): number {
  if (character === ',' || character === ';' || character === ':') return 0.12;
  if (character === '.' || character === '!' || character === '?') return 0.3;
  return 0;
}

/**
 * Seconds needed to reveal the whole string, including punctuation pauses.
 * Terminal punctuation has no following character, so it adds no extra pause.
 */
export function revealTime(text: string, cps: number): number {
  if (text.length === 0 || cps === Infinity) return 0;
  if (!Number.isFinite(cps) || cps <= 0) return Infinity;

  let time = 0;
  for (let i = 0; i < text.length; i += 1) {
    time += 1 / cps;
    if (i < text.length - 1) time += punctuationPause(text.charAt(i));
  }
  return time;
}

/**
 * Number of characters visible at an elapsed time. This walks the same
 * cumulative timeline as revealTime, so punctuation holds are monotonic and
 * revealCount(text, revealTime(text, cps), cps) is always text.length.
 */
export function revealCount(text: string, elapsed: number, cps: number): number {
  if (text.length === 0) return 0;
  if (cps === Infinity) return text.length;
  if (elapsed <= 0 || Number.isNaN(elapsed) || !Number.isFinite(cps) || cps <= 0) return 0;

  const timeSoFar = Number.isFinite(elapsed) ? elapsed : Infinity;
  let time = 0;
  for (let i = 0; i < text.length; i += 1) {
    time += 1 / cps;
    if (timeSoFar < time) return i;
    if (i < text.length - 1) time += punctuationPause(text.charAt(i));
  }
  return text.length;
}

type BarkState = {
  nextIndex: number;
  lastPickedAt: number | null;
  quiet: boolean;
};

/** Cycles each speaker's lines independently, with no random or shared timers. */
export class BarkScheduler {
  readonly cooldown: number;
  private readonly states = new Map<string, BarkState>();

  constructor(cooldown = 6) {
    this.cooldown = Math.max(0, cooldown);
  }

  pick(speaker: string, now: number): string | null {
    const lines = BARKS[speaker];
    if (!lines || lines.length === 0) return null;

    let state = this.states.get(speaker);
    if (!state) {
      state = { nextIndex: 0, lastPickedAt: null, quiet: false };
      this.states.set(speaker, state);
    }
    if (state.quiet) return null;
    if (state.lastPickedAt !== null && now - state.lastPickedAt < this.cooldown) return null;

    const line = lines[state.nextIndex]!;
    state.nextIndex = (state.nextIndex + 1) % lines.length;
    state.lastPickedAt = now;
    return line;
  }

  quiet(speaker: string): void {
    let state = this.states.get(speaker);
    if (!state) {
      state = { nextIndex: 0, lastPickedAt: null, quiet: false };
      this.states.set(speaker, state);
    }
    state.quiet = true;
  }
}
