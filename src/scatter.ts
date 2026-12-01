export type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };
export type PropReq = { kind: string; count: number; radius: number };
export type Placement = { kind: string; x: number; z: number; rot: number; scale: number };

const TAU = Math.PI * 2;
const CLEARANCE = 1e-7;
const TRIES_PER_PROP = 160;

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function touchesRect(x: number, z: number, radius: number, rect: Rect): boolean {
  const closestX = Math.max(rect.minX, Math.min(x, rect.maxX));
  const closestZ = Math.max(rect.minZ, Math.min(z, rect.maxZ));
  const dx = x - closestX;
  const dz = z - closestZ;
  const clearRadius = radius + CLEARANCE;
  return dx * dx + dz * dz < clearRadius * clearRadius;
}

export function scatter(opts: {
  bounds: Rect;
  keepOut: Rect[];
  kinds: PropReq[];
  seed: number;
  edgeBias?: number;
}): Placement[] {
  const random = mulberry32(opts.seed);
  const requestedBias = opts.edgeBias ?? 0.5;
  const edgeBias = Number.isFinite(requestedBias) ? Math.max(0, Math.min(1, requestedBias)) : 0.5;
  const requests = opts.kinds
    .map((request, order) => ({ request, order }))
    .sort((a, b) => b.request.radius - a.request.radius || a.order - b.order);
  const placed: { placement: Placement; radius: number }[] = [];
  const output: Placement[] = [];

  for (const { request } of requests) {
    const radius = request.radius;
    const count = Number.isFinite(request.count) ? Math.max(0, Math.floor(request.count)) : 0;
    if (!Number.isFinite(radius) || radius <= 0) continue;

    const minX = opts.bounds.minX + radius;
    const maxX = opts.bounds.maxX - radius;
    const minZ = opts.bounds.minZ + radius;
    const maxZ = opts.bounds.maxZ - radius;
    const spanX = maxX - minX;
    const spanZ = maxZ - minZ;
    if (spanX < 0 || spanZ < 0) continue;

    for (let index = 0; index < count; index += 1) {
      for (let attempt = 0; attempt < TRIES_PER_PROP; attempt += 1) {
        let x: number;
        let z: number;
        if (random() < edgeBias && spanX > 0 && spanZ > 0) {
          const side = Math.floor(random() * 4);
          const depth = random() ** 2;
          if (side < 2) {
            const band = Math.min(4, spanX * 0.35);
            x = side === 0 ? minX + depth * band : maxX - depth * band;
            z = minZ + random() * spanZ;
          } else {
            const band = Math.min(4, spanZ * 0.35);
            x = minX + random() * spanX;
            z = side === 2 ? minZ + depth * band : maxZ - depth * band;
          }
        } else {
          x = minX + random() * spanX;
          z = minZ + random() * spanZ;
        }

        if (x - radius < opts.bounds.minX || x + radius > opts.bounds.maxX
          || z - radius < opts.bounds.minZ || z + radius > opts.bounds.maxZ) {
          continue;
        }

        let blocked = false;
        for (const rect of opts.keepOut) {
          if (touchesRect(x, z, radius, rect)) {
            blocked = true;
            break;
          }
        }
        if (blocked) continue;

        for (const other of placed) {
          const dx = x - other.placement.x;
          const dz = z - other.placement.z;
          const minimum = radius + other.radius + CLEARANCE;
          if (dx * dx + dz * dz < minimum * minimum) {
            blocked = true;
            break;
          }
        }
        if (blocked) continue;

        const placement = {
          kind: request.kind,
          x,
          z,
          rot: random() * TAU,
          scale: 0.75 + random() * 0.6,
        };
        placed.push({ placement, radius });
        output.push(placement);
        break;
      }
    }
  }

  return output;
}

export const KITS: Record<string, PropReq[]> = {
  courtyard: [
    { kind: 'pillar', count: 6, radius: 0.9 },
    { kind: 'arch', count: 2, radius: 1.2 },
    { kind: 'statue', count: 2, radius: 0.8 },
    { kind: 'broken_pillar', count: 4, radius: 0.65 },
    { kind: 'brazier', count: 4, radius: 0.5 },
    { kind: 'banner', count: 6, radius: 0.45 },
    { kind: 'rubble', count: 12, radius: 0.35 },
    { kind: 'reed', count: 10, radius: 0.25 },
  ],
  crypt: [
    { kind: 'statue', count: 2, radius: 0.8 },
    { kind: 'broken_pillar', count: 5, radius: 0.65 },
    { kind: 'gravestone', count: 10, radius: 0.45 },
    { kind: 'candle_rack', count: 6, radius: 0.4 },
    { kind: 'rubble', count: 10, radius: 0.35 },
    { kind: 'bones', count: 14, radius: 0.3 },
    { kind: 'mushroom', count: 12, radius: 0.25 },
  ],
  forge: [
    { kind: 'obelisk', count: 2, radius: 0.85 },
    { kind: 'anvil', count: 4, radius: 0.7 },
    { kind: 'crate_stack', count: 6, radius: 0.7 },
    { kind: 'brazier', count: 6, radius: 0.5 },
    { kind: 'rubble', count: 14, radius: 0.35 },
    { kind: 'chain_post', count: 8, radius: 0.35 },
  ],
  puzzle: [
    { kind: 'arch', count: 2, radius: 1.2 },
    { kind: 'pillar', count: 4, radius: 0.9 },
    { kind: 'crate_stack', count: 8, radius: 0.7 },
    { kind: 'banner', count: 4, radius: 0.45 },
    { kind: 'rune_stone', count: 8, radius: 0.4 },
    { kind: 'candle_rack', count: 4, radius: 0.4 },
  ],
  sanctuary: [
    { kind: 'arch', count: 2, radius: 1.2 },
    { kind: 'statue', count: 2, radius: 0.8 },
    { kind: 'rune_stone', count: 6, radius: 0.4 },
    { kind: 'candle_rack', count: 8, radius: 0.4 },
    { kind: 'lily', count: 12, radius: 0.3 },
    { kind: 'reed', count: 12, radius: 0.25 },
    { kind: 'mushroom', count: 10, radius: 0.25 },
  ],
  elite: [
    { kind: 'obelisk', count: 4, radius: 0.85 },
    { kind: 'broken_pillar', count: 4, radius: 0.65 },
    { kind: 'crystal_cluster', count: 8, radius: 0.55 },
    { kind: 'banner', count: 6, radius: 0.45 },
    { kind: 'chain_post', count: 8, radius: 0.35 },
    { kind: 'bones', count: 10, radius: 0.3 },
  ],
  boss: [
    { kind: 'arch', count: 2, radius: 1.2 },
    { kind: 'pillar', count: 6, radius: 0.9 },
    { kind: 'obelisk', count: 4, radius: 0.85 },
    { kind: 'statue', count: 4, radius: 0.8 },
    { kind: 'brazier', count: 6, radius: 0.5 },
    { kind: 'bones', count: 12, radius: 0.3 },
  ],
  well: [
    { kind: 'crystal_cluster', count: 8, radius: 0.55 },
    { kind: 'gravestone', count: 4, radius: 0.45 },
    { kind: 'rune_stone', count: 6, radius: 0.4 },
    { kind: 'candle_rack', count: 4, radius: 0.4 },
    { kind: 'lily', count: 14, radius: 0.3 },
    { kind: 'reed', count: 14, radius: 0.25 },
    { kind: 'mushroom', count: 12, radius: 0.25 },
  ],
};

export function kitFor(kind: string): PropReq[] {
  return Object.prototype.hasOwnProperty.call(KITS, kind) ? KITS[kind] : KITS.courtyard;
}
