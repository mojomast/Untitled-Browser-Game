export type DifficultyId = 'story' | 'normal' | 'hard';

export type Difficulty = {
  id: DifficultyId;
  name: string;
  /** One line, <= 80 characters, shown under the mode name. */
  blurb: string;
  /** Multiplier on foe health. */
  foeHp: number;
  /** Multiplier on foe damage. */
  foeDamage: number;
  /** Multiplier on telegraph wind-up time (>1 is longer and fairer). */
  teleScale: number;
  /** Multiplier on shrine / campfire healing. */
  heal: number;
};

export const DIFFICULTIES: readonly Difficulty[] = [
  {
    id: 'story',
    name: 'Story',
    blurb: 'Gentler foes, longer tells and generous heals for a first run.',
    foeHp: 0.8,
    foeDamage: 0.5,
    teleScale: 1.35,
    heal: 1.5,
  },
  {
    id: 'normal',
    name: 'Normal',
    blurb: "The intended knight's trial: fair tells, steady pressure.",
    foeHp: 1,
    foeDamage: 1,
    teleScale: 1,
    heal: 1,
  },
  {
    id: 'hard',
    name: 'Hard',
    blurb: 'Aggressive foes and short tells for a seasoned knight.',
    foeHp: 1.35,
    foeDamage: 1.5,
    teleScale: 0.85,
    heal: 0.75,
  },
];
