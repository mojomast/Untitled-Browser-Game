import type { Ability, ZoneDef } from './zones';

export type QuestKind = 'learn' | 'visit' | 'puzzle' | 'boss';

export interface QuestStep {
  id: string;
  kind: QuestKind;
  title: string;
  hint: string;
  zone: string;
  target: { x: number; z: number };
  grants?: Ability;
  done: string;
}

export const QUESTS: readonly QuestStep[] = [
  {
    id: 'court-manual',
    kind: 'visit',
    title: 'Read the garden manual',
    hint: 'Find the floating page beside the courtyard shrine.',
    zone: 'court',
    target: { x: -2.8, z: 11.5 },
    done: 'manual',
  },
  {
    id: 'learn-pounce',
    kind: 'learn',
    title: 'Learn Foxfire Pounce',
    hint: 'Kindle all three braziers along the near bank of Lantern Fen.',
    zone: 'fen',
    target: { x: 0.15, z: 17.85 },
    grants: 'pounce',
    done: 'pounce',
  },
  {
    id: 'fen-bell',
    kind: 'puzzle',
    title: 'Cross the blackwater',
    hint: 'Pounce across the channel and strike the fen bell three times.',
    zone: 'fen',
    target: { x: 0, z: 23.62 },
    done: 'bell',
  },
  {
    id: 'learn-burrow',
    kind: 'learn',
    title: 'Learn Burrow',
    hint: 'After the bell, interact with the soft mound at the west edge of the fen.',
    zone: 'fen',
    target: { x: -6, z: 20.15 },
    grants: 'burrow',
    done: 'burrow',
  },
  {
    id: 'visit-burrows',
    kind: 'visit',
    title: 'Explore the Rabbit Warrens',
    hint: 'Burrow through the warrens gate and visit the shrine beneath the hill.',
    zone: 'burrows',
    target: { x: -28, z: 28 },
    done: 'enter:burrows',
  },
  {
    id: 'learn-sight',
    kind: 'learn',
    title: 'Learn Foxfire Sight',
    hint: 'Return to Rootway and speak with the tender beside the tiny lamp.',
    zone: 'root',
    target: { x: -13.55, z: 20.35 },
    grants: 'sight',
    done: 'sight',
  },
  {
    id: 'gloam-keeper',
    kind: 'boss',
    title: 'Defeat the Gloam Keeper',
    hint: 'Hold Sight to part the north bars, then mark and stagger the Keeper.',
    zone: 'gloam',
    target: { x: -4.35, z: -25.15 },
    done: 'keeper',
  },
  {
    id: 'learn-glide',
    kind: 'learn',
    title: 'Claim the gale feather',
    hint: 'The fallen Keeper teaches Glide; launch stones carry you over gaps.',
    zone: 'gloam',
    target: { x: -5.15, z: -24.55 },
    grants: 'glide',
    done: 'glide',
  },
  {
    id: 'visit-cliffs',
    kind: 'visit',
    title: 'Reach the Kite Cliffs',
    hint: 'Glide through the eastern gap and find the cliff shrine.',
    zone: 'cliffs',
    target: { x: 33, z: -11 },
    done: 'enter:cliffs',
  },
  {
    id: 'moss-warden',
    kind: 'boss',
    title: 'Defeat the Moss Warden',
    hint: 'Light both Sun-Stones, pass the northern gate, and calm the sanctuary.',
    zone: 'boss',
    target: { x: 0, z: -17.4 },
    done: 'boss',
  },
];

export function clampStep(i: number): number {
  if (Number.isNaN(i)) return 0;
  return Math.min(QUESTS.length, Math.max(0, Math.floor(i)));
}

export function currentStep(i: number): QuestStep | null {
  const index = clampStep(i);
  return index < QUESTS.length ? QUESTS[index] : null;
}

export function validateQuests(zones: readonly ZoneDef[] = []): string[] {
  const errors: string[] = [];
  if (QUESTS.length < 8) errors.push('The quest chain needs at least eight steps.');
  const ids = new Set<string>();
  const grants: Ability[] = [];
  const have: Ability[] = [];
  let bossCount = 0;
  for (const step of QUESTS) {
    if (ids.has(step.id)) errors.push(`${step.id}: duplicate id.`);
    ids.add(step.id);
    if (step.title.length < 4 || step.hint.length < 10) errors.push(`${step.id}: missing objective copy.`);
    if (!Number.isFinite(step.target.x) || !Number.isFinite(step.target.z)) errors.push(`${step.id}: invalid target.`);
    const zone = zones.find((entry) => entry.id === step.zone);
    if (zones.length > 0 && !zone) errors.push(`${step.id}: unknown zone ${step.zone}.`);
    if (zone) {
      const rect = zone.rect;
      if (step.target.x < rect.minX || step.target.x > rect.maxX || step.target.z < rect.minZ || step.target.z > rect.maxZ) {
        errors.push(`${step.id}: target lies outside ${step.zone}.`);
      }
      const missing = zone.needs.filter((ability) => !have.includes(ability));
      if (missing.length > 0) errors.push(`${step.id}: requires ${missing.join(', ')} too early.`);
    }
    if (step.kind === 'boss') bossCount++;
    if (step.grants) {
      grants.push(step.grants);
      have.push(step.grants);
    }
  }
  const expected: Ability[] = ['pounce', 'burrow', 'sight', 'glide'];
  if (grants.length !== expected.length || grants.some((ability, index) => ability !== expected[index])) {
    errors.push('Abilities must be granted once each in gate order.');
  }
  if (bossCount < 2) errors.push('The chain needs both boss beats.');
  if (QUESTS[QUESTS.length - 1]?.kind !== 'boss') errors.push('The final quest must be the Moss Warden.');
  return errors;
}
