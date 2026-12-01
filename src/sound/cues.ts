export type CombatInput = {
  awakeFoes: number;
  bossActive: boolean;
  nearestFoe: number;
  playerHpFrac: number;
};

export function combatLevel(s: CombatInput): 0 | 1 | 2 | 3 {
  if (s.bossActive) return 3;
  if (s.awakeFoes === 0) return 0;
  if (s.nearestFoe < 8 || s.playerHpFrac <= 0.34) return 2;
  return 1;
}
