import { PLAYER, WORLD } from './config';
import type { Aabb, CircleZone } from './types';

export interface GateFlags {
  gate1: boolean;
  gate2: boolean;
}

function inAabb(x: number, z: number, b: Aabb, r: number): boolean {
  return x >= b.minX + r && x <= b.maxX - r && z >= b.minZ + r && z <= b.maxZ - r;
}

function inCircle(x: number, z: number, c: CircleZone, r: number): boolean {
  return Math.hypot(x - c.x, z - c.z) <= c.r - r;
}

export function allowed(x: number, z: number, radius: number, gates: GateFlags): boolean {
  if (inAabb(x, z, WORLD.vestibule, radius)) return true;
  if (gates.gate1 && inAabb(x, z, WORLD.hall1, radius)) return true;
  if (inCircle(x, z, WORLD.arena, radius)) return true;
  if (gates.gate2 && inAabb(x, z, WORLD.hall2, radius)) return true;
  if (gates.gate2 && inCircle(x, z, WORLD.boss, radius)) return true;
  return false;
}

export interface Blocker {
  x: number;
  z: number;
  r: number;
}

/** Slide a circle along x then z, then push out of pillars and an optional body. */
export function moveCircle(
  x: number,
  z: number,
  dx: number,
  dz: number,
  radius: number,
  gates: GateFlags,
  extra: Blocker | null = null,
): { x: number; z: number } {
  let nx = x + dx;
  let nz = z + dz;
  if (!allowed(nx, nz, radius, gates)) {
    if (allowed(nx, z, radius, gates)) nz = z;
    else if (allowed(x, nz, radius, gates)) nx = x;
    else {
      nx = x;
      nz = z;
    }
  }
  const blocks: Blocker[] = [...WORLD.pillars];
  if (extra) blocks.push(extra);
  for (const p of blocks) {
    let ox = nx - p.x;
    let oz = nz - p.z;
    const d = Math.hypot(ox, oz);
    const min = p.r + radius;
    if (d > 0.0001 && d < min) {
      ox /= d;
      oz /= d;
      const tx = p.x + ox * min;
      const tz = p.z + oz * min;
      if (allowed(tx, tz, radius, gates)) {
        nx = tx;
        nz = tz;
      }
    }
  }
  return { x: nx, z: nz };
}

export function playerRadius(): number {
  return PLAYER.radius;
}
