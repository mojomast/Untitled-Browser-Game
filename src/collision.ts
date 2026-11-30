export interface AABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/**
 * Push a circle out of axis-aligned boxes on the XZ plane.
 * Two passes so a corner doesn't leave the circle inside a neighbour.
 */
export function resolveCircle(x: number, z: number, radius: number, boxes: readonly AABB[]): { x: number; z: number } {
  let px = x;
  let pz = z;
  for (let pass = 0; pass < 2; pass++) {
    for (const b of boxes) {
      const cx = clamp(px, b.minX, b.maxX);
      const cz = clamp(pz, b.minZ, b.maxZ);
      let dx = px - cx;
      let dz = pz - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= radius * radius) continue;
      if (d2 < 1e-8) {
        const left = px - b.minX;
        const right = b.maxX - px;
        const down = pz - b.minZ;
        const up = b.maxZ - pz;
        const m = Math.min(left, right, down, up);
        if (m === left) px = b.minX - radius;
        else if (m === right) px = b.maxX + radius;
        else if (m === down) pz = b.minZ - radius;
        else pz = b.maxZ + radius;
      } else {
        const d = Math.sqrt(d2);
        const push = (radius - d) / d;
        px += dx * push;
        pz += dz * push;
      }
    }
  }
  return { x: px, z: pz };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function inArc(
  ox: number,
  oz: number,
  yaw: number,
  range: number,
  halfAngle: number,
  tx: number,
  tz: number,
  targetRadius: number,
): boolean {
  const dx = tx - ox;
  const dz = tz - oz;
  const d = Math.hypot(dx, dz);
  if (d > range + targetRadius) return false;
  if (d < targetRadius + 0.15) return true;
  const ang = Math.atan2(dx, dz);
  return Math.abs(angleDelta(yaw, ang)) < halfAngle;
}

export function angleDelta(from: number, to: number): number {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
