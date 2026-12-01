export type AABB = { minX: number; maxX: number; minZ: number; maxZ: number; phase?: boolean };

export function box(x: number, z: number, hx: number, hz: number): AABB {
  return { minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz };
}

export function overlaps(x: number, z: number, r: number, b: AABB): boolean {
  return x + r > b.minX && x - r < b.maxX && z + r > b.minZ && z - r < b.maxZ;
}

export function hitsAny(x: number, z: number, r: number, boxes: readonly AABB[]): boolean {
  for (const b of boxes) if (overlaps(x, z, r, b)) return true;
  return false;
}

/** Axis-separated slide so circles glide along walls. */
export function moveCircle(
  x: number,
  z: number,
  r: number,
  dx: number,
  dz: number,
  boxes: readonly AABB[],
): { x: number; z: number } {
  let nx = x + dx;
  if (hitsAny(nx, z, r, boxes)) nx = x;
  let nz = z + dz;
  if (hitsAny(nx, nz, r, boxes)) nz = z;
  return { x: nx, z: nz };
}

/** True when the segment between the two points doesn't cross a solid. */
export function lineClear(
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  boxes: readonly AABB[],
): boolean {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const dist = Math.hypot(dx, dz);
  const steps = Math.max(1, Math.ceil(dist / 0.5));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = x0 + dx * t;
    const z = z0 + dz * t;
    for (const b of boxes) {
      if (x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ) return false;
    }
  }
  return true;
}

export function contains(b: AABB, x: number, z: number, pad = 0): boolean {
  return x >= b.minX - pad && x <= b.maxX + pad && z >= b.minZ - pad && z <= b.maxZ + pad;
}
