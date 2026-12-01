import type { AreaId, Verb } from '../region.ts';

/**
 * Main quest line for one run. Data-driven and checked against AREAS:
 * each step names a target room and a completion condition, and
 * auditQuests() proves the chain is walkable in order with only the
 * verbs earned by earlier steps.
 */

export type QuestDone =
  | { kind: 'verb'; verb: Verb }
  | { kind: 'clear'; area: AreaId }
  | { kind: 'enter'; area: AreaId }
  | { kind: 'boss' };

export type QuestStep = {
  id: string;
  title: string;
  /** One short line. {dodge} {grapple} are swapped for the live key or button glyph. */
  hint: string;
  /** Flavour, spoken by whoever sets the step. */
  voice: string;
  speaker: string;
  target: AreaId;
  done: QuestDone;
};

export const QUESTS: readonly QuestStep[] = [
  {
    id: 'drowned-bell',
    title: 'The Drowned Bell',
    hint: 'Go east to the Flooded Cloister and take Phase Step from the bell tower.',
    voice: 'The bell under the water still rings for a knight. Go east and listen.',
    speaker: 'Herald of the Sundial',
    target: 'cloister',
    done: { kind: 'verb', verb: 'phase' },
  },
  {
    id: 'ash-veil',
    title: 'Through the Ash Veil',
    hint: 'Back in the Courtyard, dash ({dodge}) through the cyan west curtain. Claim Rook Climb by the effigy.',
    voice: 'The king sleeps behind a curtain of ash. Step through it, not around it.',
    speaker: 'Herald of the Sundial',
    target: 'crypt',
    done: { kind: 'verb', verb: 'climb' },
  },
  {
    id: 'rook-perch',
    title: "The Rook's Perch",
    hint: 'North through the Magma Forge, then climb its green north wall to the Lantern Rookery. Take the Hook.',
    voice: 'Above the forge the rooks keep a hook for those who can climb to it.',
    speaker: 'Ash-sealed King',
    target: 'rookery',
    done: { kind: 'verb', verb: 'grapple' },
  },
  {
    id: 'broken-chain',
    title: 'Break the Chain',
    hint: 'Hook ({grapple}) the gold ring east of the Rookery. Defeat the Chain Seneschal in the Belfry.',
    voice: 'The Seneschal holds the carillon chain. Break its hold and the bells go quiet.',
    speaker: 'Lantern Rook',
    target: 'belfry',
    done: { kind: 'clear', area: 'belfry' },
  },
  {
    id: 'spire',
    title: 'The Second Seneschal',
    hint: 'Hook ({grapple}) east from the Belfry to the Bell Chain Spire and defeat its Seneschal.',
    voice: 'A second warden walks the skybridge. Two chains bind the Sovereign.',
    speaker: 'Lantern Rook',
    target: 'bell-spire',
    done: { kind: 'clear', area: 'bell-spire' },
  },
  {
    id: 'sovereign',
    title: 'Face the Sovereign',
    hint: 'Return to the Ash Crypt and hook ({grapple}) the north ring to the Sanctum. Defeat the Sovereign.',
    voice: 'The chains are broken. The throne behind the crypt is open to you.',
    speaker: 'Herald of the Sundial',
    target: 'sanctum',
    done: { kind: 'boss' },
  },
];
