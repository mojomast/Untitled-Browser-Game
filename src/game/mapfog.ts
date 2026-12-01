/**
 * Fog-of-war, map markers and HUD-safe map layout for Little Fox Neon.
 *
 * This module is deliberately PURE: it has no imports at all, so the approved
 * `tests/lf-map.test.mjs` can import it directly with
 * `node --experimental-strip-types`. Everything it needs (marker kinds, icon
 * paths, geometry) is hard-coded here; the game's zones live in `zones.ts`
 * and the UI is wired up later by `game.ts`.
 *
 * Coordinates are the top-down world units used by `zones.ts`: `x` east and
 * `z` south. A grid cell is revealed once its centre falls inside the reveal
 * radius, which keeps a walk path's edge stable regardless of where inside a
 * tile the fox happens to stand.
 */

/** Serializable axis-aligned rectangle in screen pixels (CSS units). */
export type Rect = { x: number; y: number; w: number; h: number };

/** The marker families the map understands. */
export type MarkerKind = 'quest' | 'shop' | 'rest' | 'travel' | 'custom' | 'lore' | 'danger';

/**
 * Icon asset paths relative to `public/` (the UI prepends
 * `import.meta.env.BASE_URL`). The storybook-gouache pins already exist under
 * `public/markers/`.
 */
export const MARKER_ICONS: Record<MarkerKind, string> = {
  quest: 'markers/story_pin.png',
  shop: 'markers/trade_pin.png',
  rest: 'markers/rest_pin.png',
  travel: 'markers/trailhead_marker.png',
  custom: 'markers/help_pin.png',
  lore: 'markers/home_pin.png',
  danger: 'markers/danger_pin.png',
};

const MARKER_KINDS: readonly MarkerKind[] = [
  'quest',
  'shop',
  'rest',
  'travel',
  'custom',
  'lore',
  'danger',
];

const CUSTOM_PIN_LIMIT = 12;
const HEX = '0123456789abcdef';

function isMarkerKind(value: string): value is MarkerKind {
  return MARKER_KINDS.indexOf(value as MarkerKind) !== -1;
}

/**
 * A rectangular fog-of-war bit grid aligned to world coordinates.
 *
 * `serialize()` writes a compact hex bit-set (two hex digits per eight cells);
 * `parse()` is intentionally forgiving: anything that is not a complete,
 * valid hex payload for the supplied geometry becomes an empty grid, so a
 * corrupt save can never stop the run from loading.
 */
export class FogGrid {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly cell: number;
  readonly cols: number;
  readonly rows: number;
  /** One byte per cell; 0 = fog, 1 = revealed. */
  readonly bits: Uint8Array;

  constructor(minX: number, maxX: number, minZ: number, maxZ: number, cell: number) {
    const safeCell = Number.isFinite(cell) && cell > 0 ? cell : 1;
    const safeMinX = Number.isFinite(minX) ? minX : 0;
    const safeMaxX = Number.isFinite(maxX) ? maxX : safeMinX;
    const safeMinZ = Number.isFinite(minZ) ? minZ : 0;
    const safeMaxZ = Number.isFinite(maxZ) ? maxZ : safeMinZ;
    this.minX = safeMinX;
    this.maxX = safeMaxX;
    this.minZ = safeMinZ;
    this.maxZ = safeMaxZ;
    this.cell = safeCell;
    this.cols = safeMaxX > safeMinX ? Math.max(1, Math.ceil((safeMaxX - safeMinX) / safeCell)) : 0;
    this.rows = safeMaxZ > safeMinZ ? Math.max(1, Math.ceil((safeMaxZ - safeMinZ) / safeCell)) : 0;
    this.bits = new Uint8Array(this.cols * this.rows);
  }

  private indexOf(x: number, z: number): number {
    if (this.cols === 0 || this.rows === 0) return -1;
    const col = Math.floor((x - this.minX) / this.cell);
    const row = Math.floor((z - this.minZ) / this.cell);
    if (col < 0 || row < 0 || col >= this.cols || row >= this.rows) return -1;
    return row * this.cols + col;
  }

  /** Reveals every cell whose centre lies within `r` of `(x, z)`. */
  reveal(x: number, z: number, r: number): void {
    if (this.cols === 0 || this.rows === 0) return;
    if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(r) || r < 0) return;
    const firstCol = Math.max(0, Math.floor((x - r - this.minX) / this.cell));
    const lastCol = Math.min(this.cols - 1, Math.floor((x + r - this.minX) / this.cell));
    const firstRow = Math.max(0, Math.floor((z - r - this.minZ) / this.cell));
    const lastRow = Math.min(this.rows - 1, Math.floor((z + r - this.minZ) / this.cell));
    const rSq = r * r + 1e-9;
    for (let row = firstRow; row <= lastRow; row++) {
      const cz = this.minZ + (row + 0.5) * this.cell;
      const dz = cz - z;
      const rowBase = row * this.cols;
      for (let col = firstCol; col <= lastCol; col++) {
        const cx = this.minX + (col + 0.5) * this.cell;
        const dx = cx - x;
        if (dx * dx + dz * dz <= rSq) this.bits[rowBase + col] = 1;
      }
    }
  }

  isRevealed(x: number, z: number): boolean {
    const index = this.indexOf(x, z);
    return index !== -1 && this.bits[index] !== 0;
  }

  /** Fraction of the grid revealed, 0..1 (0 for an empty grid). */
  explored(): number {
    const total = this.bits.length;
    if (total === 0) return 0;
    let revealed = 0;
    for (let i = 0; i < total; i++) {
      if (this.bits[i] !== 0) revealed++;
    }
    return revealed / total;
  }

  /** Compact hex bit-set; 400 cells become 100 characters. */
  serialize(): string {
    const total = this.bits.length;
    if (total === 0) return '';
    let out = '';
    for (let base = 0; base < total; base += 8) {
      let byte = 0;
      for (let bit = 0; bit < 8; bit++) {
        const index = base + bit;
        if (index < total && this.bits[index] !== 0) byte |= 1 << (7 - bit);
      }
      out += HEX[(byte >> 4) & 15] + HEX[byte & 15];
    }
    return out;
  }

  /** Tolerant inverse of `serialize()`; malformed input yields empty fog. */
  static parse(str: string, minX: number, maxX: number, minZ: number, maxZ: number, cell: number): FogGrid {
    const grid = new FogGrid(minX, maxX, minZ, maxZ, cell);
    if (typeof str !== 'string') return grid;
    const total = grid.bits.length;
    if (total === 0) return grid;
    const raw = str.trim().toLowerCase();
    const needed = Math.ceil(total / 8) * 2;
    if (raw.length < needed) return grid;
    for (let i = 0; i < needed; i++) {
      if (HEX.indexOf(raw.charAt(i)) === -1) return grid;
    }
    for (let base = 0; base < total; base += 8) {
      const at = (base / 8) * 2;
      const byte = (HEX.indexOf(raw.charAt(at)) << 4) | HEX.indexOf(raw.charAt(at + 1));
      for (let bit = 0; bit < 8; bit++) {
        const index = base + bit;
        if (index >= total) break;
        if ((byte & (1 << (7 - bit))) !== 0) grid.bits[index] = 1;
      }
    }
    return grid;
  }
}

export type Marker = { id: string; kind: MarkerKind; x: number; z: number; label: string };

/**
 * Ordered collection of map pins. Insertion order is the draw order, custom
 * pins are capped at twelve (the oldest custom pin is dropped first), and
 * unknown kinds are rejected with `null` rather than silently accepted.
 */
export class MarkerSet {
  items: Marker[] = [];
  private seq = 1;

  private nextId(): string {
    let id = `mk${this.seq++}`;
    for (let guard = 0; guard < 1000000; guard++) {
      let clash = false;
      for (const item of this.items) {
        if (item.id === id) {
          clash = true;
          break;
        }
      }
      if (!clash) return id;
      id = `mk${this.seq++}`;
    }
    return `mk${this.seq++}`;
  }

  /** Adds a pin; returns its id, or `null` for an unknown kind. */
  add(kind: MarkerKind | string, x: number, z: number, label: string): string | null {
    if (typeof kind !== 'string' || !isMarkerKind(kind)) return null;
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    if (kind === 'custom') {
      let customCount = 0;
      let firstCustom = -1;
      let oldestReplaceable = -1;
      for (let i = 0; i < this.items.length; i++) {
        if (this.items[i].kind !== 'custom') continue;
        if (firstCustom === -1) {
          // The first custom pin is the player's anchor (usually "home") and
          // stays put; the cap replaces the oldest *other* custom pin.
          firstCustom = i;
        } else if (oldestReplaceable === -1) {
          oldestReplaceable = i;
        }
        customCount++;
      }
      if (customCount >= CUSTOM_PIN_LIMIT) {
        const drop = oldestReplaceable === -1 ? firstCustom : oldestReplaceable;
        if (drop !== -1) this.items.splice(drop, 1);
      }
    }
    const id = this.nextId();
    this.items.push({ id, kind, x, z, label: typeof label === 'string' ? label : String(label) });
    return id;
  }

  remove(id: string): boolean {
    for (let i = 0; i < this.items.length; i++) {
      if (this.items[i].id === id) {
        this.items.splice(i, 1);
        return true;
      }
    }
    return false;
  }

  /** A copy in insertion order, safe for the caller to keep. */
  list(): Marker[] {
    return this.items.map((item) => ({ id: item.id, kind: item.kind, x: item.x, z: item.z, label: item.label }));
  }

  serialize(): string {
    return JSON.stringify({ v: 1, items: this.items });
  }

  static parse(str: string): MarkerSet {
    const set = new MarkerSet();
    if (typeof str !== 'string' || str.length === 0) return set;
    let parsed: unknown;
    try {
      parsed = JSON.parse(str) as unknown;
    } catch {
      return set;
    }
    let items: unknown;
    if (Array.isArray(parsed)) {
      items = parsed;
    } else if (parsed !== null && typeof parsed === 'object') {
      const candidate = (parsed as { items?: unknown }).items;
      if (Array.isArray(candidate)) items = candidate;
    }
    if (!Array.isArray(items)) return set;
    for (const raw of items) {
      if (raw === null || typeof raw !== 'object') continue;
      const entry = raw as { id?: unknown; kind?: unknown; x?: unknown; z?: unknown; label?: unknown };
      const kind = typeof entry.kind === 'string' ? entry.kind : '';
      if (!isMarkerKind(kind)) continue;
      const x = Number(entry.x);
      const z = Number(entry.z);
      if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
      const id = typeof entry.id === 'string' && entry.id.length > 0 ? entry.id : `mk${set.seq++}`;
      let duplicate = false;
      for (const existing of set.items) {
        if (existing.id === id) {
          duplicate = true;
          break;
        }
      }
      if (duplicate) continue;
      const label = typeof entry.label === 'string' ? entry.label : String(entry.label ?? '');
      set.items.push({ id, kind, x, z, label });
    }
    return set;
  }
}

type Band = { a: number; b: number };

function finite(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

/**
 * Tallest vertical span for a fixed horizontal slice `[x, x + w]`. HUD rects
 * that cross that slice carve the view's height into free intervals; the
 * tallest interval (capped at `maxH`, centred inside the interval) wins.
 */
function tallestFree(
  x: number,
  w: number,
  viewY: number,
  viewH: number,
  maxH: number,
  hud: readonly Rect[],
): Band | null {
  let bands: Band[] = [{ a: viewY, b: viewY + viewH }];
  for (const block of hud) {
    const blockX = finite(block.x);
    const blockY = finite(block.y);
    const blockW = Math.max(0, finite(block.w));
    const blockH = Math.max(0, finite(block.h));
    if (!(x < blockX + blockW && blockX < x + w)) continue;
    const a = Math.max(viewY, blockY);
    const b = Math.min(viewY + viewH, blockY + blockH);
    if (b <= a) continue;
    const next: Band[] = [];
    for (const band of bands) {
      if (b <= band.a || a >= band.b) {
        next.push(band);
        continue;
      }
      if (band.a < a) next.push({ a: band.a, b: a });
      if (band.b > b) next.push({ a: b, b: band.b });
    }
    bands = next;
  }
  let best: Band | null = null;
  for (const band of bands) {
    const length = band.b - band.a;
    if (length <= 0) continue;
    if (best === null || length > best.b - best.a) best = band;
  }
  if (best === null) return null;
  const length = best.b - best.a;
  const h = Math.min(maxH, length);
  return { a: best.a + (length - h) / 2, b: h };
}

function pushUnique(values: number[], value: number): void {
  if (!Number.isFinite(value)) return;
  for (const existing of values) {
    if (Math.abs(existing - value) < 1e-6) return;
  }
  values.push(value);
}

/**
 * Largest map rectangle that stays inside `view`, grows to at most
 * `maxFrac` of the view on each axis, and overlaps no HUD rect.
 *
 * The search enumerates left edges (view edges, centre, and each HUD edge,
 * shifted so the map's right edge can rest against the HUD) and widths (each
 * HUD edge relative to that left edge), so the chosen rect is flush with the
 * obstacles instead of merely sampled. For every `(x, w)` the tallest free
 * vertical band is measured. Ties prefer the position nearest the view
 * centre, which keeps the "centred first" intent.
 */
export function layoutMap(view: Rect, hud: readonly Rect[], maxFrac: number): Rect {
  const vx = finite(view.x);
  const vy = finite(view.y);
  const vw = Math.max(0, finite(view.w));
  const vh = Math.max(0, finite(view.h));
  const frac = Number.isFinite(maxFrac) ? Math.min(1, Math.max(0, maxFrac)) : 1;
  const maxW = vw * frac;
  const maxH = vh * frac;
  if (maxW <= 0 || maxH <= 0) return { x: vx, y: vy, w: 0, h: 0 };

  const xMin = vx;
  const xMax = vx + vw - maxW;
  const xs: number[] = [];
  const addX = (value: number): void => {
    pushUnique(xs, Math.min(xMax, Math.max(xMin, value)));
  };
  addX(vx);
  addX(vx + (vw - maxW) / 2);
  addX(xMax);
  for (const block of hud) {
    const blockX = finite(block.x);
    const blockW = Math.max(0, finite(block.w));
    addX(blockX);
    addX(blockX + blockW);
    addX(blockX - maxW);
    addX(blockX + blockW - maxW);
  }

  const centreX = vx + vw / 2;
  const centreY = vy + vh / 2;
  let best: Rect = { x: vx, y: vy, w: 0, h: 0 };
  let bestArea = 0;
  let bestDist = Infinity;

  for (const x of xs) {
    const widths: number[] = [];
    const addW = (value: number): void => {
      const clamped = Math.min(maxW, Math.max(0, value));
      pushUnique(widths, clamped);
    };
    addW(maxW);
    addW(vx + vw - x);
    for (const block of hud) {
      const blockX = finite(block.x);
      const blockW = Math.max(0, finite(block.w));
      addW(blockX - x);
      addW(blockX + blockW - x);
    }

    for (const w of widths) {
      if (w <= 0) continue;
      const band = tallestFree(x, w, vy, vh, maxH, hud);
      if (band === null) continue;
      const h = band.b;
      const area = w * h;
      const cx = x + w / 2;
      const cy = band.a + h / 2;
      const dist = (cx - centreX) * (cx - centreX) + (cy - centreY) * (cy - centreY);
      if (area > bestArea + 1e-9 || (Math.abs(area - bestArea) <= 1e-9 && dist < bestDist)) {
        best = { x, y: band.a, w, h };
        bestArea = area;
        bestDist = dist;
      }
    }
  }

  if (bestArea > 0) return best;

  // No positive rect fits: return a zero-size point that is still HUD-free.
  for (let row = 0; row <= 12; row++) {
    for (let col = 0; col <= 12; col++) {
      const px = vx + (vw * col) / 12;
      const py = vy + (vh * row) / 12;
      let blocked = false;
      for (const block of hud) {
        const blockX = finite(block.x);
        const blockY = finite(block.y);
        const blockW = Math.max(0, finite(block.w));
        const blockH = Math.max(0, finite(block.h));
        if (px >= blockX && px <= blockX + blockW && py >= blockY && py <= blockY + blockH) {
          blocked = true;
          break;
        }
      }
      if (!blocked) return { x: px, y: py, w: 0, h: 0 };
    }
  }
  return { x: vx, y: vy, w: 0, h: 0 };
}
