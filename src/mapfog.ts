/**
 * Fog-of-war, map markers and HUD-safe layout maths.
 *
 * Pure module: no imports and no TS-only runtime syntax, so approved node tests
 * can import it directly with `--experimental-strip-types`. It is deliberately
 * independent of three.js, the DOM and the game loop; a later integration pass
 * only needs to call `reveal`, `list` and `layoutMap`.
 *
 * Coordinates are world metres. Fog cells are square samples whose centre is
 * tested against the reveal radius, which keeps a walk from revealing the two
 * cells that merely touch a room edge.
 */

/** The seven marker families used by the map legend and the marker icons. */
export type MarkerKind = 'quest' | 'shop' | 'rest' | 'travel' | 'custom' | 'lore' | 'danger';

/**
 * Icon paths are relative to `public/`; the UI prepends `import.meta.env.BASE_URL`
 * so a sub-path deployment keeps working. `custom` uses the help pin because a
 * player-placed pin is a note to self rather than a shop.
 */
export const MARKER_ICONS: Record<MarkerKind, string> = {
  quest: 'px/markers/story_pin.png',
  shop: 'px/markers/trade_pin.png',
  rest: 'px/markers/rest_pin.png',
  travel: 'px/markers/trailhead_marker.png',
  custom: 'px/markers/help_pin.png',
  lore: 'px/markers/home_pin.png',
  danger: 'px/markers/danger_pin.png',
};

const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

const BASE64_LOOKUP = (() => {
  const table = new Int16Array(128);
  table.fill(-1);
  for (let i = 0; i < BASE64.length; i += 1) table[BASE64.charCodeAt(i)] = i;
  return table;
})();

function encodeBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i] ?? 0;
    const b1 = bytes[i + 1] ?? 0;
    const b2 = bytes[i + 2] ?? 0;
    out += BASE64[b0 >> 2];
    out += BASE64[((b0 & 3) << 4) | (b1 >> 4)];
    out += i + 1 < bytes.length ? BASE64[((b1 & 15) << 2) | (b2 >> 6)] : '=';
    out += i + 2 < bytes.length ? BASE64[b2 & 63] : '=';
  }
  return out;
}

function decodeBase64(text: string): Uint8Array | null {
  const out: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code === 61) break;
    const value = code < 128 ? BASE64_LOOKUP[code] : -1;
    if (value < 0) return null;
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((buffer >> bits) & 255);
      buffer &= bits > 0 ? (1 << bits) - 1 : 0;
    }
  }
  return new Uint8Array(out);
}

const FOG_PREFIX = 'v1.';

/**
 * A bitset of revealed map cells. The serialised form is `v1.` plus base64 of
 * the bitset, which for the shipped 20x20 region grid is well under 200 chars.
 */
export class FogGrid {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly cell: number;
  readonly cols: number;
  readonly rows: number;

  private bits: Uint8Array;
  private revealedCount: number;

  constructor(minX: number, maxX: number, minZ: number, maxZ: number, cell: number) {
    this.minX = minX;
    this.maxX = maxX;
    this.minZ = minZ;
    this.maxZ = maxZ;
    this.cell = Number.isFinite(cell) && cell > 0 ? cell : 1;
    this.cols = Math.max(0, Math.ceil((maxX - minX) / this.cell));
    this.rows = Math.max(0, Math.ceil((maxZ - minZ) / this.cell));
    const bytes = Math.ceil((this.cols * this.rows) / 8);
    this.bits = new Uint8Array(bytes);
    this.revealedCount = 0;
  }

  /** Reveal every cell whose centre lies within `r` of `(x, z)`. */
  reveal(x: number, z: number, r: number): void {
    if (this.cols === 0 || this.rows === 0) return;
    const radius = Number.isFinite(r) && r > 0 ? r : r === Infinity ? Infinity : 0;
    const radiusSq = radius * radius;
    let c0 = Math.floor((x - radius - this.minX) / this.cell) - 1;
    let c1 = Math.ceil((x + radius - this.minX) / this.cell) + 1;
    let r0 = Math.floor((z - radius - this.minZ) / this.cell) - 1;
    let r1 = Math.ceil((z + radius - this.minZ) / this.cell) + 1;
    c0 = Math.max(0, Math.min(this.cols - 1, c0));
    c1 = Math.max(0, Math.min(this.cols - 1, c1));
    r0 = Math.max(0, Math.min(this.rows - 1, r0));
    r1 = Math.max(0, Math.min(this.rows - 1, r1));
    if (!(c0 <= c1) || !(r0 <= r1)) return;
    for (let row = r0; row <= r1; row += 1) {
      const cz = this.minZ + (row + 0.5) * this.cell;
      const dz = cz - z;
      for (let col = c0; col <= c1; col += 1) {
        const cx = this.minX + (col + 0.5) * this.cell;
        const dx = cx - x;
        if (dx * dx + dz * dz > radiusSq + 1e-9) continue;
        this.setBit(row * this.cols + col);
      }
    }
  }

  /** True when the cell containing `(x, z)` has been revealed. */
  isRevealed(x: number, z: number): boolean {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
    const col = Math.floor((x - this.minX) / this.cell);
    const row = Math.floor((z - this.minZ) / this.cell);
    if (col < 0 || row < 0 || col >= this.cols || row >= this.rows) return false;
    return this.getBit(row * this.cols + col);
  }

  /** Fraction of the whole grid that has been revealed, 0..1. */
  explored(): number {
    const total = this.cols * this.rows;
    return total > 0 ? this.revealedCount / total : 0;
  }

  /** Compact, portable bitset string. */
  serialize(): string {
    return FOG_PREFIX + encodeBase64(this.bits);
  }

  /** Rebuild a grid; malformed or mismatched strings produce an empty grid. */
  static parse(
    str: string,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    cell: number,
  ): FogGrid {
    const grid = new FogGrid(minX, maxX, minZ, maxZ, cell);
    if (typeof str !== 'string' || !str.startsWith(FOG_PREFIX)) return grid;
    try {
      const bytes = decodeBase64(str.slice(FOG_PREFIX.length));
      if (!bytes) return grid;
      const needed = Math.ceil((grid.cols * grid.rows) / 8);
      if (bytes.length < needed) return grid;
      grid.bits = bytes.slice(0, needed);
      let count = 0;
      for (let i = 0; i < needed; i += 1) {
        let byte = grid.bits[i] ?? 0;
        while (byte !== 0) {
          count += byte & 1;
          byte >>= 1;
        }
      }
      grid.revealedCount = count;
    } catch {
      return new FogGrid(minX, maxX, minZ, maxZ, cell);
    }
    return grid;
  }

  private setBit(index: number): void {
    const byte = index >> 3;
    const mask = 1 << (index & 7);
    const before = this.bits[byte] ?? 0;
    if ((before & mask) !== 0) return;
    this.bits[byte] = before | mask;
    this.revealedCount += 1;
  }

  private getBit(index: number): boolean {
    const byte = index >> 3;
    return ((this.bits[byte] ?? 0) & (1 << (index & 7))) !== 0;
  }
}

export type MapMarker = {
  id: string;
  kind: MarkerKind;
  x: number;
  z: number;
  label: string;
};

const CUSTOM_CAP = 12;

function isMarkerKind(value: unknown): value is MarkerKind {
  return typeof value === 'string' && Object.hasOwn(MARKER_ICONS, value);
}

/**
 * Ordered marker collection. Player "custom" pins are capped at twelve; the
 * thirteenth evicts the oldest custom pin (its id is remembered so a delayed
 * `remove` still reports that it was taken away by the cap).
 */
export class MarkerSet {
  private pins: MapMarker[] = [];
  private evicted = new Set<string>();
  private nextId = 1;
  private customCount = 0;

  /** Add a marker. Unknown kinds are rejected with null. */
  add(kind: MarkerKind | string, x: number, z: number, label: string): string | null {
    if (!isMarkerKind(kind)) return null;
    if (kind === 'custom' && this.customCount >= CUSTOM_CAP) {
      const oldest = this.pins.findIndex((pin) => pin.kind === 'custom');
      if (oldest >= 0) {
        const removed = this.pins.splice(oldest, 1)[0];
        if (removed) {
          this.evicted.add(removed.id);
          this.customCount -= 1;
        }
      }
    }
    const id = `m${this.nextId}`;
    this.nextId += 1;
    this.pins.push({ id, kind, x, z, label });
    if (kind === 'custom') this.customCount += 1;
    return id;
  }

  /** Remove by id. Also succeeds once for a pin evicted by the custom cap. */
  remove(id: string): boolean {
    const index = this.pins.findIndex((pin) => pin.id === id);
    if (index >= 0) {
      const [removed] = this.pins.splice(index, 1);
      if (removed && removed.kind === 'custom') this.customCount -= 1;
      return true;
    }
    return this.evicted.delete(id);
  }

  /** Markers in insertion order. */
  list(): MapMarker[] {
    return this.pins.map((pin) => ({ ...pin }));
  }

  serialize(): string {
    return JSON.stringify({ v: 1, n: this.nextId, p: this.pins });
  }

  /** Tolerant parser: anything unreadable becomes an empty marker set. */
  static parse(str: string): MarkerSet {
    const set = new MarkerSet();
    if (typeof str !== 'string') return set;
    try {
      const raw: unknown = JSON.parse(str);
      if (!raw || typeof raw !== 'object') return set;
      const record = raw as { n?: unknown; p?: unknown };
      const pins = Array.isArray(record.p) ? record.p : [];
      for (const entry of pins) {
        if (!entry || typeof entry !== 'object') continue;
        const pin = entry as Record<string, unknown>;
        const id = pin.id;
        const kind = pin.kind;
        const x = pin.x;
        const z = pin.z;
        if (typeof id !== 'string' || !isMarkerKind(kind)) continue;
        if (typeof x !== 'number' || !Number.isFinite(x)) continue;
        if (typeof z !== 'number' || !Number.isFinite(z)) continue;
        const label = typeof pin.label === 'string' ? pin.label : '';
        set.pins.push({ id, kind, x, z, label });
        if (kind === 'custom') set.customCount += 1;
      }
      const storedNext = typeof record.n === 'number' && Number.isFinite(record.n) ? record.n : 1;
      set.nextId = Math.max(1, Math.floor(storedNext));
      for (const pin of set.pins) {
        const numeric = Number.parseInt(pin.id.replace(/^m/, ''), 10);
        if (Number.isFinite(numeric) && numeric >= set.nextId) set.nextId = numeric + 1;
      }
    } catch {
      return new MarkerSet();
    }
    return set;
  }
}

export type Rect = { x: number; y: number; w: number; h: number };

function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

function pushUnique(values: number[], value: number): void {
  if (!values.includes(value)) values.push(value);
}

/**
 * Largest map rectangle that stays inside `view` and clear of every HUD rect.
 *
 * The search scales the maximum allowed box down in 1/40ths, then tries the
 * centre plus every view/HUD edge alignment. The first scale with a clear
 * position wins, so the result has the biggest area the free space can hold.
 * If the HUD leaves no room at all a zero-area rect at the view origin is
 * returned; that still never overlaps a HUD panel.
 */
export function layoutMap(view: Rect, hud: readonly Rect[], maxFrac: number): Rect {
  if (!(view.w > 0) || !(view.h > 0)) return { x: view.x, y: view.y, w: 0, h: 0 };
  const frac = Math.max(0, Math.min(1, Number.isFinite(maxFrac) ? maxFrac : 1));
  const maxW = view.w * frac;
  const maxH = view.h * frac;
  if (!(maxW > 0) || !(maxH > 0)) return { x: view.x, y: view.y, w: 0, h: 0 };

  for (let step = 40; step >= 2; step -= 1) {
    const scale = step / 40;
    const w = Math.max(1, Math.floor(maxW * scale));
    const h = Math.max(1, Math.floor(maxH * scale));
    if (w > view.w || h > view.h) continue;

    const xs: number[] = [];
    pushUnique(xs, Math.floor(view.x));
    pushUnique(xs, Math.floor(view.x + view.w - w));
    pushUnique(xs, Math.floor(view.x + (view.w - w) / 2));
    const ys: number[] = [];
    pushUnique(ys, Math.floor(view.y));
    pushUnique(ys, Math.floor(view.y + view.h - h));
    pushUnique(ys, Math.floor(view.y + (view.h - h) / 2));
    for (const panel of hud) {
      pushUnique(xs, Math.floor(panel.x));
      pushUnique(xs, Math.floor(panel.x + panel.w));
      pushUnique(xs, Math.floor(panel.x - w));
      pushUnique(xs, Math.floor(panel.x + panel.w - w));
      pushUnique(ys, Math.floor(panel.y));
      pushUnique(ys, Math.floor(panel.y + panel.h));
      pushUnique(ys, Math.floor(panel.y - h));
      pushUnique(ys, Math.floor(panel.y + panel.h - h));
    }

    for (const y of ys) {
      if (y < view.y || y + h > view.y + view.h) continue;
      for (const x of xs) {
        if (x < view.x || x + w > view.x + view.w) continue;
        const rect: Rect = { x, y, w, h };
        let blocked = false;
        for (const panel of hud) {
          if (overlaps(rect, panel)) {
            blocked = true;
            break;
          }
        }
        if (!blocked) return rect;
      }
    }
  }

  return { x: view.x, y: view.y, w: 0, h: 0 };
}
