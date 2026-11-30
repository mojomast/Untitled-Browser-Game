export interface Strike {
  active: boolean;
  id: number;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  radius: number;
  damage: number;
}

export interface Aabb {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface CircleZone {
  x: number;
  z: number;
  r: number;
}

export function emptyStrike(): Strike {
  return { active: false, id: 0, ax: 0, az: 0, bx: 0, bz: 0, radius: 0, damage: 0 };
}
