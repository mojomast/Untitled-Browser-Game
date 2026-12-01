import { CONTENT_LINKS } from './content.ts';
import type { Ability } from './zones';

export interface NavGrid {
  cols: number;
  rows: number;
  blocked: Uint8Array;
}

type GridCell = { c: number; r: number };
type WorldPoint = { x: number; z: number };
type GridOptions = { originX: number; originZ: number; cell: number; cols: number; rows: number; pad: number };
type WaypointOptions = { originX: number; originZ: number; cell: number };

const SQRT_TWO = Math.sqrt(2);
const MOVES = [
  { c: 1, r: 0, cost: 1 },
  { c: -1, r: 0, cost: 1 },
  { c: 0, r: 1, cost: 1 },
  { c: 0, r: -1, cost: 1 },
  { c: 1, r: 1, cost: SQRT_TWO },
  { c: 1, r: -1, cost: SQRT_TWO },
  { c: -1, r: 1, cost: SQRT_TWO },
  { c: -1, r: -1, cost: SQRT_TWO },
] as const;

function dimension(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

export function makeGrid(cols: number, rows: number): NavGrid {
  const width = dimension(cols);
  const height = dimension(rows);
  return { cols: width, rows: height, blocked: new Uint8Array(width * height) };
}

function validCell(g: NavGrid, c: number, r: number): boolean {
  return Number.isInteger(c) && Number.isInteger(r) && c >= 0 && r >= 0 && c < g.cols && r < g.rows;
}

export function setBlocked(g: NavGrid, c: number, r: number, v: boolean): void {
  if (!validCell(g, c, r)) return;
  g.blocked[r * g.cols + c] = v ? 1 : 0;
}

export function isBlocked(g: NavGrid, c: number, r: number): boolean {
  return !validCell(g, c, r) || g.blocked[r * g.cols + c] !== 0;
}

function heuristic(a: GridCell, b: GridCell): number {
  const dc = Math.abs(a.c - b.c);
  const dr = Math.abs(a.r - b.r);
  return Math.max(dc, dr) + (SQRT_TWO - 1) * Math.min(dc, dr);
}

class MinHeap {
  private nodes: number[] = [];
  private costs: number[] = [];

  get length(): number {
    return this.nodes.length;
  }

  push(node: number, cost: number): void {
    let index = this.nodes.length;
    this.nodes.push(node);
    this.costs.push(cost);
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (this.costs[parent] <= cost) break;
      this.nodes[index] = this.nodes[parent];
      this.costs[index] = this.costs[parent];
      index = parent;
    }
    this.nodes[index] = node;
    this.costs[index] = cost;
  }

  pop(): number | null {
    if (this.nodes.length === 0) return null;
    const first = this.nodes[0];
    const node = this.nodes.pop() as number;
    const cost = this.costs.pop() as number;
    if (this.nodes.length === 0) return first;
    let index = 0;
    const length = this.nodes.length;
    while (true) {
      const left = index * 2 + 1;
      if (left >= length) break;
      const right = left + 1;
      let child = left;
      if (right < length && this.costs[right] < this.costs[left]) child = right;
      if (this.costs[child] >= cost) break;
      this.nodes[index] = this.nodes[child];
      this.costs[index] = this.costs[child];
      index = child;
    }
    this.nodes[index] = node;
    this.costs[index] = cost;
    return first;
  }
}

export function findPath(g: NavGrid, from: GridCell, to: GridCell): GridCell[] | null {
  if (isBlocked(g, from.c, from.r) || isBlocked(g, to.c, to.r)) return null;
  const start = from.r * g.cols + from.c;
  const goal = to.r * g.cols + to.c;
  if (start === goal) return [{ c: from.c, r: from.r }];
  const size = g.cols * g.rows;
  const scores = new Float64Array(size);
  scores.fill(Infinity);
  const previous = new Int32Array(size);
  previous.fill(-1);
  const closed = new Uint8Array(size);
  const heap = new MinHeap();
  scores[start] = 0;
  heap.push(start, heuristic(from, to));
  const budget = Math.max(1, size * 12);
  let iterations = 0;
  while (heap.length > 0 && iterations < budget) {
    iterations++;
    const current = heap.pop();
    if (current === null) break;
    if (closed[current] !== 0) continue;
    if (current === goal) {
      const path: GridCell[] = [];
      let cursor = goal;
      while (cursor !== -1) {
        path.push({ c: cursor % g.cols, r: Math.floor(cursor / g.cols) });
        if (cursor === start) break;
        cursor = previous[cursor];
      }
      path.reverse();
      return path;
    }
    closed[current] = 1;
    const c = current % g.cols;
    const r = Math.floor(current / g.cols);
    for (const move of MOVES) {
      const nc = c + move.c;
      const nr = r + move.r;
      if (isBlocked(g, nc, nr)) continue;
      if (move.c !== 0 && move.r !== 0 && (isBlocked(g, c + move.c, r) || isBlocked(g, c, r + move.r))) continue;
      const next = nr * g.cols + nc;
      if (closed[next] !== 0) continue;
      const tentative = scores[current] + move.cost;
      if (tentative >= scores[next]) continue;
      scores[next] = tentative;
      previous[next] = current;
      const h = heuristic({ c: nc, r: nr }, to);
      heap.push(next, tentative + h);
    }
  }
  return null;
}

export function gridFromWalls(
  walls: { minX: number; maxX: number; minZ: number; maxZ: number }[],
  o: GridOptions,
): NavGrid {
  const g = makeGrid(o.cols, o.rows);
  if (!Number.isFinite(o.cell) || o.cell <= 0) {
    g.blocked.fill(1);
    return g;
  }
  const pad = Number.isFinite(o.pad) ? Math.max(0, o.pad) : 0;
  for (let r = 0; r < g.rows; r++) {
    const minZ = o.originZ + r * o.cell;
    const maxZ = minZ + o.cell;
    for (let c = 0; c < g.cols; c++) {
      const minX = o.originX + c * o.cell;
      const maxX = minX + o.cell;
      for (const wall of walls) {
        if (
          maxX > wall.minX - pad &&
          minX < wall.maxX + pad &&
          maxZ > wall.minZ - pad &&
          minZ < wall.maxZ + pad
        ) {
          g.blocked[r * g.cols + c] = 1;
          break;
        }
      }
    }
  }
  return g;
}

function lineClear(g: NavGrid, from: GridCell, to: GridCell): boolean {
  let c = from.c;
  let r = from.r;
  const dc = to.c - c;
  const dr = to.r - r;
  const stepC = Math.sign(dc);
  const stepR = Math.sign(dr);
  const absC = Math.abs(dc);
  const absR = Math.abs(dr);
  let crossC = stepC === 0 ? Infinity : 0.5 / absC;
  let crossR = stepR === 0 ? Infinity : 0.5 / absR;
  const nextC = stepC === 0 ? Infinity : 1 / absC;
  const nextR = stepR === 0 ? Infinity : 1 / absR;
  const epsilon = 1e-9;
  while (c !== to.c || r !== to.r) {
    if (Math.abs(crossC - crossR) <= epsilon) {
      if (isBlocked(g, c + stepC, r) || isBlocked(g, c, r + stepR)) return false;
      c += stepC;
      r += stepR;
      crossC += nextC;
      crossR += nextR;
    } else if (crossC < crossR) {
      c += stepC;
      crossC += nextC;
    } else {
      r += stepR;
      crossR += nextR;
    }
    if (isBlocked(g, c, r)) return false;
  }
  return true;
}

export function nextWaypoint(g: NavGrid, from: WorldPoint, to: WorldPoint, o: WaypointOptions): WorldPoint | null {
  if (!Number.isFinite(o.cell) || o.cell <= 0) return null;
  const start = { c: Math.floor((from.x - o.originX) / o.cell), r: Math.floor((from.z - o.originZ) / o.cell) };
  const goal = { c: Math.floor((to.x - o.originX) / o.cell), r: Math.floor((to.z - o.originZ) / o.cell) };
  const path = findPath(g, start, goal);
  if (!path) return null;
  if (path.length === 1) return { x: to.x, z: to.z };
  const centre = (cell: GridCell): WorldPoint => ({
    x: o.originX + (cell.c + 0.5) * o.cell,
    z: o.originZ + (cell.r + 0.5) * o.cell,
  });
  for (let i = path.length - 1; i > 0; i--) {
    if (lineClear(g, start, path[i])) return centre(path[i]);
  }
  return centre(path[1]);
}

export const ZONE_LINKS: readonly { a: string; b: string; needs: Ability[] }[] = [
  { a: 'court', b: 'fen', needs: [] },
  { a: 'court', b: 'boss', needs: [] },
  { a: 'court', b: 'orchard', needs: ['pounce'] },
  { a: 'court', b: 'mire', needs: ['sight'] },
  { a: 'fen', b: 'root', needs: ['burrow'] },
  { a: 'fen', b: 'gale', needs: ['glide'] },
  { a: 'root', b: 'burrows', needs: ['burrow'] },
  { a: 'boss', b: 'gloam', needs: ['sight'] },
  { a: 'boss', b: 'cliffs', needs: ['glide'] },
  { a: 'gloam', b: 'hollow', needs: ['sight', 'glide'] },
  ...CONTENT_LINKS,
];

export function zoneRoute(from: string, to: string, have: readonly Ability[]): string[] | null {
  if (from === to) return [from];
  const previous = new Map<string, string | null>();
  const queue = [from];
  previous.set(from, null);
  for (let head = 0; head < queue.length; head++) {
    const zone = queue[head];
    for (const link of ZONE_LINKS) {
      if (!link.needs.every((ability) => have.includes(ability))) continue;
      let next: string | null = null;
      if (link.a === zone) next = link.b;
      else if (link.b === zone) next = link.a;
      if (next === null || previous.has(next)) continue;
      previous.set(next, zone);
      if (next === to) {
        const route = [to];
        let cursor: string | null = zone;
        while (cursor !== null) {
          route.push(cursor);
          cursor = previous.get(cursor) ?? null;
        }
        route.reverse();
        return route;
      }
      queue.push(next);
    }
  }
  return null;
}
