// Seeded prop scatter for Little Fox Neon.
//
// This module is intentionally PURE: it has no imports (value or type) and uses no
// TS-only runtime syntax, so the approved node test can strip-type import it directly.
// `PropReq`, `Placement`, `KITS` and `kitFor` are a placeholder prop kit; nothing here
// is wired into world.ts yet (a later slice decides the final per-zone dressing).

export type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };
export type PropReq = { kind: string; count: number; radius: number };
export type Placement = { kind: string; x: number; z: number; rot: number; scale: number };

interface ScatterOpts {
  bounds: Rect;
  keepOut: Rect[];
  kinds: PropReq[];
  seed: number;
  edgeBias?: number;
}

/** Inline mulberry32: small, fast, deterministic 32-bit PRNG. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function next(): number {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Circle (cx,cz,r) vs axis-aligned rect overlap test. Conservative: touching counts as a hit. */
function hitsRect(cx: number, cz: number, r: number, b: Rect): boolean {
  const nx = Math.max(b.minX, Math.min(cx, b.maxX));
  const nz = Math.max(b.minZ, Math.min(cz, b.maxZ));
  const dx = cx - nx;
  const dz = cz - nz;
  return dx * dx + dz * dz <= r * r;
}

/**
 * Sample one axis in [lo, hi] with an edge bias.
 * At bias 0 the spread is uniform; higher bias pushes samples toward the two edges
 * via |t|^k (k < 1 keeps mass near |t| = 1).
 */
function sampleAxis(lo: number, hi: number, rand: () => number, edgeBias: number): number {
  const center = (lo + hi) * 0.5;
  const half = (hi - lo) * 0.5;
  const u = rand() * 2 - 1;
  const k = 1 / (1 + Math.max(0, edgeBias));
  const mag = Math.pow(Math.abs(u), k);
  const value = center + (u < 0 ? -mag : mag) * half;
  return value < lo ? lo : value > hi ? hi : value;
}

/**
 * Deterministic, bounded rejection scatter.
 *
 * - Kinds are processed largest radius first so big landmarks reserve space before
 *   small dressing fills the gaps.
 * - Every accepted circle is fully inside `bounds` and clear of every `keepOut` rect.
 * - Accepted circles never overlap (`distance >= r1 + r2`), across kinds too.
 * - Sampling gives up after a bounded number of tries per prop, so a cramped area
 *   simply yields fewer props instead of looping.
 */
export function scatter(opts: ScatterOpts): Placement[] {
  const { bounds, keepOut, kinds, seed } = opts;
  const edgeBias = opts.edgeBias ?? 0.5;
  const rand = mulberry32(seed);

  const ordered = kinds
    .filter((k) => k.count > 0 && k.radius > 0)
    .slice()
    .sort((a, b) => {
      if (b.radius !== a.radius) return b.radius - a.radius;
      return a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0;
    });

  const placed: Placement[] = [];
  const placedRadii: number[] = [];
  const attemptsPerProp = 128;

  for (const req of ordered) {
    const r = req.radius;
    const loX = bounds.minX + r;
    const hiX = bounds.maxX - r;
    const loZ = bounds.minZ + r;
    const hiZ = bounds.maxZ - r;
    // The circle cannot fit at all in this axis: skip this kind entirely.
    if (hiX < loX || hiZ < loZ) continue;

    for (let n = 0; n < req.count; n++) {
      let x = 0;
      let z = 0;
      let found = false;

      for (let attempt = 0; attempt < attemptsPerProp; attempt++) {
        const cx = sampleAxis(loX, hiX, rand, edgeBias);
        const cz = sampleAxis(loZ, hiZ, rand, edgeBias);

        let blocked = false;
        for (const k of keepOut) {
          if (hitsRect(cx, cz, r, k)) {
            blocked = true;
            break;
          }
        }
        if (blocked) continue;

        for (let i = 0; i < placed.length; i++) {
          const p = placed[i];
          const pr = placedRadii[i];
          const dx = cx - p.x;
          const dz = cz - p.z;
          const min = r + pr;
          if (dx * dx + dz * dz < min * min) {
            blocked = true;
            break;
          }
        }
        if (blocked) continue;

        x = cx;
        z = cz;
        found = true;
        break;
      }

      if (!found) continue;

      placed.push({
        kind: req.kind,
        x,
        z,
        rot: rand() * Math.PI * 2,
        scale: 0.75 + rand() * 0.6,
      });
      placedRadii.push(r);
    }
  }

  return placed;
}

/**
 * Placeholder prop kit per zone. Counts and radii are deliberately modest; a later
 * dressing pass can retune them. `meadow` is the fallback for unknown zones.
 */
export const KITS: Record<string, PropReq[]> = {
  court: [
    { kind: 'stone_fox_statue', count: 2, radius: 0.8 },
    { kind: 'lantern_post', count: 4, radius: 0.3 },
    { kind: 'flower_patch', count: 10, radius: 0.45 },
    { kind: 'mossy_rock', count: 5, radius: 0.6 },
  ],
  meadow: [
    { kind: 'stump', count: 2, radius: 0.6 },
    { kind: 'berry_bush', count: 5, radius: 0.55 },
    { kind: 'toadstool_ring', count: 4, radius: 0.5 },
    { kind: 'fern', count: 8, radius: 0.45 },
    { kind: 'flower_patch', count: 12, radius: 0.42 },
    { kind: 'mushroom', count: 10, radius: 0.28 },
  ],
  fen: [
    { kind: 'mossy_rock', count: 5, radius: 0.55 },
    { kind: 'toadstool_ring', count: 3, radius: 0.5 },
    { kind: 'lily_pad', count: 8, radius: 0.4 },
    { kind: 'reed', count: 14, radius: 0.35 },
    { kind: 'cattail', count: 10, radius: 0.3 },
    { kind: 'mushroom', count: 6, radius: 0.28 },
  ],
  root: [
    { kind: 'root_arch', count: 2, radius: 0.85 },
    { kind: 'log', count: 4, radius: 0.6 },
    { kind: 'mossy_rock', count: 6, radius: 0.55 },
    { kind: 'fern', count: 10, radius: 0.45 },
    { kind: 'mushroom', count: 10, radius: 0.28 },
  ],
  gale: [
    { kind: 'fern', count: 8, radius: 0.45 },
    { kind: 'flower_patch', count: 12, radius: 0.4 },
    { kind: 'wind_chime', count: 6, radius: 0.35 },
    { kind: 'pinwheel', count: 8, radius: 0.3 },
    { kind: 'kite_pole', count: 3, radius: 0.3 },
  ],
  gloam: [
    { kind: 'bone_tree', count: 3, radius: 0.7 },
    { kind: 'crystal', count: 6, radius: 0.45 },
    { kind: 'fern', count: 6, radius: 0.4 },
    { kind: 'ghost_lantern', count: 6, radius: 0.4 },
    { kind: 'mushroom', count: 8, radius: 0.28 },
  ],
  keeper: [
    { kind: 'stone_fox_statue', count: 2, radius: 0.8 },
    { kind: 'mossy_rock', count: 6, radius: 0.55 },
    { kind: 'crystal', count: 6, radius: 0.45 },
    { kind: 'fern', count: 6, radius: 0.4 },
    { kind: 'lantern_post', count: 4, radius: 0.3 },
  ],
  boss: [
    { kind: 'root_arch', count: 2, radius: 0.85 },
    { kind: 'stone_fox_statue', count: 2, radius: 0.8 },
    { kind: 'bone_tree', count: 4, radius: 0.7 },
    { kind: 'crystal', count: 8, radius: 0.45 },
    { kind: 'ghost_lantern', count: 4, radius: 0.4 },
  ],
  bellmead: [
    { kind: 'flower_patch', count: 8, radius: 0.42 },
    { kind: 'reed', count: 8, radius: 0.35 },
    { kind: 'cattail', count: 6, radius: 0.3 },
    { kind: 'wind_chime', count: 4, radius: 0.35 },
    { kind: 'mushroom', count: 6, radius: 0.28 },
  ],
  saltglass: [
    { kind: 'crystal', count: 8, radius: 0.42 },
    { kind: 'lantern_post', count: 3, radius: 0.3 },
    { kind: 'lily_pad', count: 6, radius: 0.4 },
    { kind: 'fern', count: 6, radius: 0.4 },
    { kind: 'stone_fox_statue', count: 1, radius: 0.8 },
  ],
  hush: [
    { kind: 'fern', count: 8, radius: 0.42 },
    { kind: 'mushroom', count: 8, radius: 0.28 },
    { kind: 'stump', count: 3, radius: 0.55 },
    { kind: 'mossy_rock', count: 5, radius: 0.5 },
    { kind: 'berry_bush', count: 4, radius: 0.5 },
  ],
};

export function kitFor(zone: string): PropReq[] {
  return KITS[zone] ?? KITS.meadow;
}
