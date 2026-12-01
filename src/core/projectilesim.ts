import { hitsAny, type AABB } from '../collision.ts';

export type ProjectileOwner = 'player' | 'enemy';
export type ProjectileKind = 'javelin' | 'firebolt' | 'ember';

export type ProjectileState = {
  id: number;
  owner: ProjectileOwner;
  kind: ProjectileKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  r: number;
  damage: number;
  life: number;
  pierce: number;
  bounces: number;
  deflected: boolean;
  hitIds: Set<number>;
};

export type SpawnOpts = {
  owner: ProjectileOwner;
  kind: ProjectileKind;
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  speed: number;
  damage: number;
  life?: number;
  pierce?: number;
  bounces?: number;
};

export function makeProjectile(id: number, o: SpawnOpts): ProjectileState {
  return {
    id,
    owner: o.owner,
    kind: o.kind,
    x: o.x,
    y: 0.85,
    z: o.z,
    vx: o.dirX * o.speed,
    vz: o.dirZ * o.speed,
    r: o.kind === 'javelin' ? 0.34 : 0.28,
    damage: o.damage,
    life: o.life ?? 1.8,
    pierce: o.pierce ?? 1,
    bounces: o.bounces ?? 0,
    deflected: false,
    hitIds: new Set<number>(),
  };
}

export function deflectProjectile(p: ProjectileState, dirX: number, dirZ: number): void {
  const spd = Math.max(13, Math.hypot(p.vx, p.vz) * 1.65);
  p.owner = 'player';
  p.deflected = true;
  p.vx = dirX * spd;
  p.vz = dirZ * spd;
  p.damage = Math.max(3, p.damage * 2);
  p.life = 1.6;
  p.hitIds.clear();
}

export function stepProjectile(p: ProjectileState, dt: number, solids: readonly AABB[]): 'expired' | 'flying' | 'wall' {
  p.life -= dt;
  if (p.life <= 0) return 'expired';
  p.x += p.vx * dt;
  p.z += p.vz * dt;
  return hitsAny(p.x, p.z, p.r * 0.65, solids) ? 'wall' : 'flying';
}
