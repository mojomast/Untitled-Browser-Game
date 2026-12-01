/**
 * Pure codex data and maths. This module has no DOM use, so the approved Node
 * tests can load it directly and the wiring layer can place lore in rooms with
 * `roomExtent`:
 *
 *   worldX = dx * roomExtent
 *   worldZ = dz * roomExtent
 *
 * dx/dz are fractions of the room's half-extent in [-0.85, 0.85]. They avoid
 * the room centre and the four door midlines so a page never blocks a doorway.
 * Nothing here is Decided in SPEC.md; it is the wave-2 storytelling proposal.
 */

import { LORE } from './content/lore.ts';

export { LORE } from './content/lore.ts';
export type { LorePage } from './content/lore.ts';

/**
 * Hunter's Journal, keyed by bestiary kind. Notes unlock at JOURNAL_TIERS kills.
 * One naturalist voice: plain, curious, a little too fond of danger.
 */
export const JOURNAL: Record<string, { notes: readonly [string, string, string] }> = {
  beetle: {
    notes: [
      'Armoured beetle. Slow to turn, hard to interrupt; the shell is more patience than plate.',
      'It lowers its head and scrapes one foreleg before a charge. That scrape is the only warning you get.',
      'Cross the lane instead of backing away, then strike the exposed flank. A beetle will chase a straight line forever.',
    ],
  },
  skeleton: {
    notes: [
      'Bone skeleton. A leftover guard with no gate left to keep, held together by habit and old orders.',
      'It draws the sword arm back past the shoulder before every slash; the pause is longer than it looks.',
      'Step outside the arc, let the blade pass, and answer in the gap. They rattle when they miss.',
    ],
  },
  wisp: {
    notes: [
      'Fire wisp. A cinder with a grudge, drifting where the forge heat pools and looking for something to burn.',
      'The glow gathers into a bright bead just before it spits a bolt; the bead always leans toward you.',
      'Deflect the bolt or close while it recovers. A wisp has no second thought and very little body.',
    ],
  },
  golem: {
    notes: [
      'Stone golem. Foundry work that kept walking after the shift ended, now mostly masonry with opinions.',
      'It plants both feet and raises the arms overhead; the shadow of the slam disc arrives before the blow.',
      'Leave the disc and use a charged heavy on the recovery. The joints drink lightning but hate a good hammer.',
    ],
  },
  boss: {
    notes: [
      'Sovereign beetle. The old king of the shell court, grown vast on ash and silence beneath the sanctum.',
      'Each charge is announced by a long scrape and a flare of the crown; the safe ground is the centre of the ring.',
      'Stay close inside its slam ring and read each lane. It has one rhythm, and it has never had to change it.',
    ],
  },
  shade: {
    notes: [
      'Crypt shade. A mourner who forgot which side of the veil to stand on, all cold edges and unfinished business.',
      'It blinks out and reappears behind your shoulder; the air goes thin and blue a heartbeat before.',
      'Dash-strike the recovery instead of chasing the blink. A shade cannot follow a knight who refuses to stand still.',
    ],
  },
  moth: {
    notes: [
      'Lantern moth. Drawn to the moonwell and the forge alike, carrying a little cold light on its wings.',
      'It hovers, then drops a glowing disc that spreads slowly across the floor before it blooms.',
      'Keep moving off the disc and throw a javelin. The wings are paper, and paper remembers every hit.',
    ],
  },
  bulwark: {
    notes: [
      'Shield bulwark. A wall that learned to walk, promoted from gate duty and never told the war ended.',
      'It sets the shield square and leans in before a shove; from the front it is only a door with a temper.',
      'Flank it or break the guard with a spin. The arm behind the shield is the only soft part it owns.',
    ],
  },
  lancer: {
    notes: [
      'Crypt lancer. A duelist from the old nave, still practising a charge down an enemy that left centuries ago.',
      'The lance dips and the heel lifts before the thrust; the whole body commits along one bright line.',
      'Sidestep the line and heavy the long recovery. A lancer is bravest when it is already past you.',
    ],
  },
  chanter: {
    notes: [
      "Bell chanter. A singer who keeps the carillon's silence, filling the gap with a ring of borrowed sound.",
      'It draws a circle in the air and hums one rising note; the ring brightens as the note climbs.',
      'Rush the chant and interrupt before silence lands. A chanter alone is only a voice with bad posture.',
    ],
  },
  seneschal: {
    notes: [
      "Chain seneschal. The belfry's warden, half knight and half winch, sworn to hold the carillon shut.",
      'It winds the chain back and shows the hook before the yank; the pull is fast but the aim is honest.',
      'Bait the yank, then punish the thrust recovery. Its chain is long, but its patience is not.',
    ],
  },
  hexer: {
    notes: [
      'Hex acolyte. A scholar of the ash veil who traded a face for a rune and considers it a fair bargain.',
      'It cups both hands and the rune blooms between them; the light stutters twice before the hex leaves.',
      'Keep moving or interrupt the rune with any hit. Standing still is the whole ritual it needs.',
    ],
  },
  gargoyle: {
    notes: [
      'Gargoyle. A chapel ornament that grew bored of the roof and decided the floor was more interesting.',
      'The stone cracks along the wings and it rises; a landing ring marks where it intends to return.',
      'Dodge the ring and heavy the grounded statue. Stone is brave in the air and very slow on its feet.',
    ],
  },
  mite: {
    notes: [
      'Ember mite. A spark that bred in the crucible garden, small enough to ignore and numerous enough to matter.',
      'It skitters in short bursts and flares brighter just before it leaps for your ankles.',
      'Sweep or spin to clear the pack. Killing one is easy; the trick is not letting the others count.',
    ],
  },
  sentinel: {
    notes: [
      'Prism sentinel. A lens given legs by the old watch, set to turn any trespasser into a cautionary story.',
      'It squares its glass toward you and the front face fills with a slow, gathering light.',
      'Flank the lens or hook past the guard. Its front is a sun; its back is only a cabinet of mirrors.',
    ],
  },
  caster: {
    notes: [
      'Rime cantor. A choir leftover that learned to throw winter instead of finishing the hymn.',
      'Frost gathers in a bright disc at its feet, and that disc leans toward you before the bolt leaves.',
      'Step off the disc or strike while it is still singing. The bolt is slow, and the cantor is not.',
    ],
  },
  charger: {
    notes: [
      'Aegis charger. A bulwark that got bored of standing still and decided the shield was a ram.',
      'It squares the shield, stamps once, and the lane in front of it fills before the rush.',
      'Sidestep the lane. The shield only faces forward, and the flank is ordinary plate.',
    ],
  },
  swooper: {
    notes: [
      'Gale swooper. A rook that left the perch and now hunts by falling out of the wind.',
      'It circles overhead, then a ring marks the stones where it means to land.',
      'Leave the ring and heavy the bird while it is still finding its feet.',
    ],
  },
  burrower: {
    notes: [
      'Salt burrower. A thing that lives under the cache floor and treats the surface as a door.',
      'The ground dims, a sand disc opens under you, and the body is simply gone until the pop.',
      'Walk off the disc. It erupts where it aimed, not where you decided to stand.',
    ],
  },
  splitter: {
    notes: [
      'Glass splitter. A jar of mites that learned to walk, badly, and resents being opened.',
      'It leans in and the glass brightens before a short, clumsy slam.',
      'Break it, then sweep the mites. Killing the jar is the start of the fight, not the end.',
    ],
  },
  harrier: {
    notes: [
      'Gale harrier. The rookery’s older sister, nesting in stormglass above the pearl airlock.',
      'While it is proud it dives and throws rime. Past half its health the nest-crown flares and it stays low.',
      'Punish the landing, then the slam. The second phase is slower to leave the floor and angrier about it.',
    ],
  },
};

/** Kill counts at which journal tiers 1, 2 and 3 unlock. */
export const JOURNAL_TIERS = [1, 4, 10];

/** 0 until the first kill, then tiers 1..3 at 1, 4 and 10 kills. */
export function journalTier(kills: number): 0 | 1 | 2 | 3 {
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

const LORE_IDS: ReadonlySet<string> = new Set(LORE.map((page) => page.id));
const JOURNAL_KINDS: readonly string[] = Object.keys(JOURNAL);

function fraction(count: number, total: number): number {
  if (total <= 0) return 1;
  return Math.min(1, Math.max(0, count / total));
}

/**
 * Weighted completion percentage: areas 30, upgrades 25, lore 20, journal 15,
 * secrets 10. Unknown lore ids and duplicate entries do not count. Every
 * fraction is clamped to 1, and 100 is only returned when all five are full
 * (with a small epsilon so floating point cannot strand a finished run at 99).
 */
export function completion(
  s: CodexState,
  totals: { areas: number; secrets: number; upgrades: number },
): number {
  const loreCount = new Set(s.lore.filter((id) => LORE_IDS.has(id))).size;
  const journalCount = JOURNAL_KINDS.filter((kind) => (s.kills[kind] || 0) > 0).length;

  const parts: readonly [number, number][] = [
    [fraction(new Set(s.areas).size, totals.areas), 30],
    [fraction(new Set(s.upgrades).size, totals.upgrades), 25],
    [fraction(loreCount, LORE.length), 20],
    [fraction(journalCount, JOURNAL_KINDS.length), 15],
    [fraction(new Set(s.secrets).size, totals.secrets), 10],
  ];

  if (parts.every(([value]) => value >= 1 - 1e-9)) return 100;
  const score = parts.reduce((sum, [value, weight]) => sum + value * weight, 0);
  return Math.max(0, Math.min(99, Math.floor(score + 1e-9)));
}
