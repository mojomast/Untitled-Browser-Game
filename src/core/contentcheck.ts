import { AREAS } from '../region.ts';
import { QUESTS } from '../quest.ts';
import { BESTIARY } from '../bestiary.ts';
import { MERCHANT, STOCK } from '../shop.ts';
import { SIDE_QUESTS } from '../sidequests.ts';
import { SET_PIECES } from '../setpieces.ts';
import { BARK_SPOTS, SPEAKERS } from '../story.ts';
import { RELICS } from '../relics.ts';

export const CONTENT_SCHEMA_VERSION = 1;

export type ContentBundle = {
  schemaVersion: number;
  areas: typeof AREAS;
  quests: typeof QUESTS;
  foes: typeof BESTIARY;
  stock: typeof STOCK;
  merchant: typeof MERCHANT;
  sideQuests: typeof SIDE_QUESTS;
  setPieces: typeof SET_PIECES;
  speakers: typeof SPEAKERS;
  relics: typeof RELICS;
  barkSpots: typeof BARK_SPOTS;
};

export function buildContentBundle(): ContentBundle {
  return {
    schemaVersion: CONTENT_SCHEMA_VERSION,
    areas: AREAS,
    quests: QUESTS,
    foes: BESTIARY,
    stock: STOCK,
    merchant: MERCHANT,
    sideQuests: SIDE_QUESTS,
    setPieces: SET_PIECES,
    speakers: SPEAKERS,
    relics: RELICS,
    barkSpots: BARK_SPOTS,
  };
}

function checkDuplicates(values: readonly string[], label: string, issues: string[]): void {
  const seen = new Set<string>();
  const reported = new Set<string>();
  for (const value of values) {
    if (seen.has(value) && !reported.has(value)) {
      issues.push(`duplicate ${label} ${value}`);
      reported.add(value);
    }
    seen.add(value);
  }
}

export function validateContent(b: ContentBundle): string[] {
  const issues: string[] = [];
  const areasById = new Map<string, (typeof AREAS)[number]>();
  for (const area of b.areas) areasById.set(area.id, area);
  const areaIds = new Set(areasById.keys());
  const foeIds = new Set<string>(b.foes.map((foe) => foe.kind));
  const speakerIds = new Set(Object.keys(b.speakers));

  checkDuplicates(b.areas.map((area) => area.id), 'area', issues);
  checkDuplicates(b.stock.map((item) => item.id), 'stock', issues);
  checkDuplicates(b.foes.map((foe) => foe.kind), 'foe', issues);
  checkDuplicates(b.relics.map((relic) => relic.id), 'relic', issues);

  for (const area of b.areas) {
    for (const link of area.links) {
      const target = areasById.get(link.to);
      if (!target) {
        issues.push(`area ${area.id} link ${link.dir} -> ${link.to}: unknown area`);
        continue;
      }
      if (!target.links.some((back) => back.to === area.id)) {
        issues.push(`one-way link ${area.id} -> ${link.to}`);
      }
    }
  }

  for (const quest of b.quests) {
    if (!areaIds.has(quest.target)) {
      issues.push(`quest ${quest.id} target ${quest.target}: unknown area`);
    }
  }

  for (const quest of b.sideQuests) {
    if (!speakerIds.has(quest.giver)) {
      issues.push(`side quest ${quest.id} giver ${quest.giver}: unknown speaker`);
    }
    if (!areaIds.has(quest.area)) {
      issues.push(`side quest ${quest.id} area ${quest.area}: unknown area`);
    }
    if (quest.kind === 'slay' && !foeIds.has(quest.target)) {
      issues.push(`side quest ${quest.id} target ${quest.target}: unknown foe`);
    }
    if (quest.kind === 'visit' && !areaIds.has(quest.target)) {
      issues.push(`side quest ${quest.id} target ${quest.target}: unknown area`);
    }
  }

  for (const setPiece of b.setPieces) {
    if (!areaIds.has(setPiece.area)) {
      issues.push(`set piece ${setPiece.id} area ${setPiece.area}: unknown area`);
    }
    for (const wave of setPiece.waves) {
      for (const foe of wave.foes) {
        if (!foeIds.has(foe.kind)) {
          issues.push(`set piece ${setPiece.id} foe ${foe.kind}: unknown foe`);
        }
      }
    }
  }

  if (!areaIds.has(b.merchant.area)) {
    issues.push(`merchant area ${b.merchant.area}: unknown area`);
  }
  if (!speakerIds.has(b.merchant.speaker)) {
    issues.push(`merchant speaker ${b.merchant.speaker}: unknown speaker`);
  }

  for (const spot of b.barkSpots) {
    if (!speakerIds.has(spot.speaker)) {
      issues.push(`bark spot speaker ${spot.speaker}: unknown speaker`);
    }
    if (!areaIds.has(spot.area)) {
      issues.push(`bark spot area ${spot.area}: unknown area`);
    }
  }

  return issues;
}
