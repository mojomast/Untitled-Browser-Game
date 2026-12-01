export type Mood = 'calm' | 'happy' | 'worried' | 'stern' | 'sad';

export type Line = {
  speaker: string;
  text: string;
  mood?: Mood;
};

/** Speaker ids are stable save-independent keys; portrait paths are relative to public/. */
export const SPEAKERS: Record<string, { name: string; portrait: string; color: string }> = {
  narrator: { name: 'The Storyteller', portrait: 'portraits/tea_host.png', color: '#8f3f56' },
  keeper: { name: 'Wella Thatch', portrait: 'portraits/well_keeper.png', color: '#356854' },
  captain: { name: 'Captain Bracken', portrait: 'portraits/ferry_captain.png', color: '#285d78' },
  orchard: { name: 'Pippa Windfall', portrait: 'portraits/orchard_hand.png', color: '#8a4b24' },
  tender: { name: 'Tender Moss', portrait: 'portraits/herb_runner.png', color: '#6a4a82' },
  lamplighter: { name: 'Lumen Fenn', portrait: 'portraits/lamp_lighter.png', color: '#8a5a12' },
  warden: { name: 'Old Warden Rowan', portrait: 'portraits/night_watch.png', color: '#4b426e' },
};

/** Quest and area ids intentionally mirror their data modules without runtime imports. */
export const SCRIPTS: Record<string, readonly Line[]> = {
  intro: [
    {
      speaker: 'narrator',
      text: 'At the edge of morning, a little fox finds a garden lost to gloam.',
      mood: 'calm',
    },
    {
      speaker: 'narrator',
      text: 'Its old warden waits beneath the sanctuary, tangled in sorrowful roots.',
      mood: 'sad',
    },
    {
      speaker: 'keeper',
      text: 'Little fox, my manual will guide you where my tired hands cannot.',
      mood: 'worried',
    },
    {
      speaker: 'keeper',
      text: "Gather the garden's gifts and open the way to the Moss Warden.",
      mood: 'calm',
    },
    {
      speaker: 'lamplighter',
      text: 'Kindle what is dark, little one. I will keep a light for your return.',
      mood: 'happy',
    },
  ],
  ending: [
    {
      speaker: 'warden',
      text: 'The roots are quiet. You have given an old garden room to breathe.',
      mood: 'happy',
    },
    {
      speaker: 'keeper',
      text: 'The manual has a final page now, written by your small paws.',
      mood: 'happy',
    },
    {
      speaker: 'captain',
      text: 'Blackwater runs clear, and every lantern knows the way home.',
      mood: 'calm',
    },
    {
      speaker: 'orchard',
      text: 'Even the split pear tree has set a golden blossom toward the sun.',
      mood: 'happy',
    },
    {
      speaker: 'narrator',
      text: 'Morning returns. Somewhere beyond the hedges, another story stirs.',
      mood: 'calm',
    },
  ],
  'court-manual:start': [
    {
      speaker: 'keeper',
      text: 'That floating page is the first leaf of the manual I wrote for you.',
      mood: 'happy',
    },
    {
      speaker: 'keeper',
      text: "Read it beside the shrine; the garden's old routes begin there.",
      mood: 'calm',
    },
  ],
  'court-manual:done': [
    {
      speaker: 'keeper',
      text: 'Two Sun-Stones, one gate. The page remembers what the ruins forgot.',
      mood: 'happy',
    },
  ],
  'learn-pounce:start': [
    {
      speaker: 'captain',
      text: 'Three cold braziers keep the near bank from answering the fen.',
      mood: 'worried',
    },
    {
      speaker: 'captain',
      text: 'Kindle them all, and their foxfire will teach your paws to pounce.',
      mood: 'calm',
    },
  ],
  'learn-pounce:done': [
    {
      speaker: 'captain',
      text: 'A bright leap! The blackwater is a crossing now, not a wall.',
      mood: 'happy',
    },
  ],
  'fen-bell:start': [
    {
      speaker: 'captain',
      text: 'Pounce the channel, then strike the old bell three times for me.',
      mood: 'calm',
    },
    {
      speaker: 'captain',
      text: "Its note will wake the soft mound on the fen's western edge.",
      mood: 'calm',
    },
  ],
  'fen-bell:done': [
    {
      speaker: 'captain',
      text: 'Three clear notes! Even the sleeping soil has heard you.',
      mood: 'happy',
    },
  ],
  'learn-burrow:start': [
    {
      speaker: 'tender',
      text: 'The bell has loosened the mound at the west edge of the fen.',
      mood: 'calm',
    },
    {
      speaker: 'tender',
      text: 'Meet it gently; the roots below will teach you how to burrow.',
      mood: 'happy',
    },
  ],
  'learn-burrow:done': [
    {
      speaker: 'tender',
      text: 'The earth knows you now. Its narrow doors are yours to open.',
      mood: 'happy',
    },
  ],
  'visit-burrows:start': [
    {
      speaker: 'tender',
      text: 'Burrow through the warrens gate and seek the shrine beneath the hill.',
      mood: 'calm',
    },
    {
      speaker: 'tender',
      text: 'Its quiet light will show you the roots that lead back to Rootway.',
      mood: 'calm',
    },
  ],
  'visit-burrows:done': [
    {
      speaker: 'narrator',
      text: "Under the blue door, the hill's small lantern welcomes the fox.",
      mood: 'happy',
    },
  ],
  'learn-sight:start': [
    {
      speaker: 'tender',
      text: 'Come to my tiny lamp in Rootway, where the hidden paths gather.',
      mood: 'calm',
    },
    {
      speaker: 'tender',
      text: 'Its flame can lend you Sight, and Sight will part the violet bars.',
      mood: 'worried',
    },
  ],
  'learn-sight:done': [
    {
      speaker: 'tender',
      text: 'Look gently, little fox. Even the gloam has something to reveal.',
      mood: 'happy',
    },
  ],
  'gloam-keeper:start': [
    {
      speaker: 'warden',
      text: 'The Keeper beyond the north bars guards a feather of the old gale.',
      mood: 'stern',
    },
    {
      speaker: 'warden',
      text: 'Hold Sight to part the bars; mark and stagger what sorrow binds.',
      mood: 'stern',
    },
  ],
  'gloam-keeper:done': [
    {
      speaker: 'warden',
      text: 'The Keeper bows. Its long watch need not be a lonely one.',
      mood: 'sad',
    },
  ],
  'learn-glide:start': [
    {
      speaker: 'warden',
      text: 'The fallen Keeper offers you its gale feather, freely at last.',
      mood: 'calm',
    },
    {
      speaker: 'warden',
      text: 'Claim it, and the launch stones will carry you across the gaps.',
      mood: 'happy',
    },
  ],
  'learn-glide:done': [
    {
      speaker: 'warden',
      text: 'Four gifts gathered. Now the wide sky can lend you its road.',
      mood: 'happy',
    },
  ],
  'visit-cliffs:start': [
    {
      speaker: 'lamplighter',
      text: 'Glide through the eastern gap and find the shrine on Kite Cliffs.',
      mood: 'calm',
    },
    {
      speaker: 'lamplighter',
      text: "Rest at its shrine before the garden's final test.",
      mood: 'worried',
    },
  ],
  'visit-cliffs:done': [
    {
      speaker: 'lamplighter',
      text: 'The kite bells answer you. Carry their brave song home.',
      mood: 'happy',
    },
  ],
  'moss-warden:start': [
    {
      speaker: 'keeper',
      text: "Light both Sun-Stones to open the sanctuary's northern gate.",
      mood: 'stern',
    },
    {
      speaker: 'keeper',
      text: 'Calm the Moss Warden, and the roots will loosen their hold on morning.',
      mood: 'worried',
    },
  ],
  'moss-warden:done': [
    {
      speaker: 'warden',
      text: 'Little fox, the garden is awake. Rest beneath the blossoms with us.',
      mood: 'happy',
    },
  ],
};

export const AREA_CARDS: Record<string, { title: string; subtitle: string }> = {
  court: { title: 'Sunlit Courtyard', subtitle: 'Where the broken sun dial marks a first step' },
  fen: { title: 'Lantern Fen', subtitle: 'Seven lanterns shimmer beneath the reed arch' },
  root: { title: 'Rootway', subtitle: 'A tiny lamp keeps watch beneath the old root' },
  gale: { title: 'Gale Span', subtitle: 'Pale stones and feathers dare the crossing wind' },
  gloam: { title: 'Gloam Pocket', subtitle: 'Moonlight waits beyond the violet bars' },
  boss: { title: 'Moss Warden Sanctuary', subtitle: 'Blossoms crown the ring of ruined columns' },
  orchard: { title: 'Windfall Orchard', subtitle: 'Golden pears fall beside the lightning-split tree' },
  burrows: { title: 'Rabbit Warrens', subtitle: 'A blue door opens into the stitched hill' },
  mire: { title: 'Starlit Mire', subtitle: 'The drowned observatory still holds the stars' },
  cliffs: { title: 'Kite Cliffs', subtitle: 'Ribbon bells sing above the highest ledge' },
  hollow: { title: 'Ember Hollow', subtitle: 'An ancient hearth tree cradles the last embers' },
  bellmead: { title: 'Bellmeadow', subtitle: 'Milkweed bells ring over a butter-yellow marsh' },
  saltglass: { title: 'Saltglass Reach', subtitle: 'A cracked salt mirror hides the sleeping hart' },
  hush: { title: 'Hush Grove', subtitle: 'A quiet grove behind the orchard burrow' },
};

export const BARKS: Record<string, readonly string[]> = {
  keeper: [
    'The manual always leaves room for muddy pawprints.',
    'Two bright stones can wake a very old gate.',
    'The courtyard shrine is a safe place to catch your breath.',
  ],
  captain: [
    'Seven lanterns, and not one likes a wet tail.',
    'Mind the blackwater until your paws learn to fly.',
    'A bell sounds best when rung with a little courage.',
    'The west mound has been muttering in its sleep.',
  ],
  tender: [
    'Roots remember every gentle footstep.',
    'A tiny lamp can reveal a very large secret.',
    'If a path hides, try looking with foxfire.',
  ],
  orchard: [
    'Mind the ladder; it retired before I did.',
    'Golden pears always land beside the patient.',
    'The split tree still blooms after every storm.',
  ],
  lamplighter: [
    'One kindled flame makes the next path kinder.',
    'I trim the wicks; you brighten the way.',
    'Ribbon bells make fine company on a high ledge.',
  ],
};

export const BARK_SPOTS: readonly { speaker: string; area: string }[] = [
  { speaker: 'keeper', area: 'court' },
  { speaker: 'captain', area: 'fen' },
  { speaker: 'tender', area: 'root' },
  { speaker: 'orchard', area: 'orchard' },
  { speaker: 'lamplighter', area: 'cliffs' },
];

export const TEXT_SPEEDS = { slow: 30, normal: 45, fast: 60, instant: Infinity };

export type TextSpeed = keyof typeof TEXT_SPEEDS;

function punctuationPause(character: string): number {
  if (character === ',' || character === ';' || character === ':') return 0.12;
  if (character === '.' || character === '!' || character === '?') return 0.3;
  return 0;
}

/** Returns the full reveal duration, including pauses after non-terminal punctuation. */
export function revealTime(text: string, cps: number): number {
  if (text.length === 0 || cps === Infinity) return 0;
  if (!Number.isFinite(cps) || cps <= 0) return Infinity;
  let seconds = text.length / cps;
  for (let index = 0; index < text.length - 1; index++) {
    seconds += punctuationPause(text[index]);
  }
  return seconds;
}

/** Converts elapsed seconds to a clamped, monotonic visible-character count. */
export function revealCount(text: string, elapsed: number, cps: number): number {
  if (text.length === 0) return 0;
  if (cps === Infinity) return text.length;
  if (elapsed <= 0 || !Number.isFinite(cps) || cps <= 0 || Number.isNaN(elapsed)) return 0;
  if (elapsed >= revealTime(text, cps)) return text.length;
  const secondsPerCharacter = 1 / cps;
  let cursor = 0;
  let count = 0;
  for (let index = 0; index < text.length; index++) {
    cursor += secondsPerCharacter;
    if (cursor > elapsed + 1e-12) break;
    count = index + 1;
    if (index < text.length - 1) cursor += punctuationPause(text[index]);
  }
  return count;
}

/** Cycles each speaker's barks independently, with cooldown and permanent quieting. */
export class BarkScheduler {
  private cooldown: number;
  private nextLine = new Map<string, number>();
  private readyAt = new Map<string, number>();
  private quieted = new Set<string>();

  constructor(cooldown = 6) {
    this.cooldown = Number.isFinite(cooldown) ? Math.max(0, cooldown) : 6;
  }

  pick(speaker: string, now: number): string | null {
    const lines = BARKS[speaker];
    if (!lines || lines.length === 0 || this.quieted.has(speaker)) return null;
    if (now < (this.readyAt.get(speaker) ?? -Infinity)) return null;
    const index = this.nextLine.get(speaker) ?? 0;
    const line = lines[index % lines.length];
    this.nextLine.set(speaker, (index + 1) % lines.length);
    this.readyAt.set(speaker, now + this.cooldown);
    return line;
  }

  quiet(speaker: string): void {
    this.quieted.add(speaker);
  }
}
