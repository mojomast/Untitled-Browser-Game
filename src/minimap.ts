/// <reference types="vite/client" />
import { layoutMap } from './mapfog.ts';
import type { FogGrid, MarkerKind, Rect } from './mapfog.ts';

/**
 * Canvas minimap / full region map.
 *
 * The game owns input and calls the public methods; this module never listens
 * for keyboard or gamepad events. It draws a compact corner minimap, or a large
 * map whose rect is chosen by `layoutMap` so it never sits under a HUD panel.
 *
 * Everything is procedural: one canvas, one injected stylesheet, and optional
 * marker images preloaded from `public/px/markers`. `draw` reuses the same
 * context, fonts and colour strings, so steady-state frames allocate nothing
 * beyond the numbers used for geometry.
 */

export type MinimapCorner = 'tl' | 'tr' | 'bl' | 'br';

export type MapCellView = {
  /** Area grid column and row. */
  col: number;
  row: number;
  /** Unexplored cells are skipped when this is false. */
  revealed?: boolean;
  visited?: boolean;
  /** Current room; `current` is accepted as a synonym. */
  here?: boolean;
  current?: boolean;
  title?: string;
  /** One character legend glyph: S, ▲, M, B, ? ... */
  mark?: string;
};

export type MapMarkerView = {
  id: string;
  kind: MarkerKind;
  x: number;
  z: number;
  label: string;
};

export type MinimapState = {
  cells?: readonly MapCellView[];
  areas?: readonly MapCellView[];
  player?: { x: number; z: number; heading?: number };
  /** Flat fallbacks when the game does not pass a `player` object. */
  playerX?: number;
  playerZ?: number;
  heading?: number;
  fog?: FogGrid;
  quest?: { col: number; row: number } | null;
  questTarget?: { col: number; row: number } | null;
  /** World extent used to project markers/player onto the area grid. */
  bounds?: { minX: number; maxX: number; minZ: number; maxZ: number };
};

export type MinimapOptions = {
  size?: number;
  corner?: MinimapCorner;
};

const STYLE_ID = 'minimap-style';
let liveInstances = 0;

const ROOT_CLASS = 'minimap-root';
const CANVAS_CLASS = 'minimap-canvas';
const CORNER_CLASS: Record<MinimapCorner, string> = {
  tl: 'minimap-tl',
  tr: 'minimap-tr',
  bl: 'minimap-bl',
  br: 'minimap-br',
};

function ensureStyle(): void {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .${ROOT_CLASS} {
      position: fixed;
      z-index: 3;
      box-sizing: border-box;
      padding: 5px;
      background: #0e1420f2;
      border: 1.5px solid #e2b15a;
      box-shadow: 0 3px 14px #00000099;
      font-family: system-ui, "Segoe UI", sans-serif;
      color: #f4e6c8;
      pointer-events: none;
    }
    .${ROOT_CLASS}.minimap-full {
      background: #0b1018fa;
      border: 2px solid #e2b15a;
    }
    .${CANVAS_CLASS} {
      display: block;
      image-rendering: pixelated;
    }
    .${ROOT_CLASS}.minimap-tl { top: max(74px, calc(env(safe-area-inset-top) + 66px)); left: max(16px, env(safe-area-inset-left)); }
    .${ROOT_CLASS}.minimap-tr { top: max(74px, calc(env(safe-area-inset-top) + 66px)); right: max(16px, env(safe-area-inset-right)); }
    .${ROOT_CLASS}.minimap-bl { bottom: max(104px, calc(env(safe-area-inset-bottom) + 96px)); left: max(16px, env(safe-area-inset-left)); }
    .${ROOT_CLASS}.minimap-br { bottom: max(104px, calc(env(safe-area-inset-bottom) + 96px)); right: max(16px, env(safe-area-inset-right)); }
    @media (prefers-reduced-motion: reduce) {
      .${ROOT_CLASS}, .${CANVAS_CLASS} { animation: none !important; transition: none !important; }
    }
  `;
  (document.head || document.documentElement).append(style);
}

function releaseStyle(): void {
  liveInstances = Math.max(0, liveInstances - 1);
  if (liveInstances === 0) document.getElementById(STYLE_ID)?.remove();
}

const FONT_MINI = 'bold 9px system-ui, "Segoe UI", sans-serif';
const FONT_FULL = 'bold 12px system-ui, "Segoe UI", sans-serif';
const FONT_LABEL = '600 10px system-ui, "Segoe UI", sans-serif';

const COLOR_PANEL = '#0b1018';
const COLOR_SEEN_FILL = '#101622';
const COLOR_SEEN_STROKE = '#3c4d6b';
const COLOR_VISITED_FILL = '#1c2438';
const COLOR_VISITED_STROKE = '#e2b15a';
const COLOR_HERE_FILL = '#163044';
const COLOR_HERE_STROKE = '#7ce8ff';
const COLOR_QUEST = '#7cffd6';
const COLOR_TEXT = '#d5e6f6';
const COLOR_PLAYER = '#7ce8ff';
const COLOR_PLAYER_EDGE = '#04101a';

function markerColor(kind: MarkerKind): string {
  if (kind === 'quest') return '#7cffd6';
  if (kind === 'shop') return '#ffd978';
  if (kind === 'rest') return '#b0ffd0';
  if (kind === 'travel') return '#8fd8ff';
  if (kind === 'lore') return '#e2dbc0';
  if (kind === 'danger') return '#ff8866';
  return '#f4e6c8';
}

export class Minimap {
  private readonly root: HTMLDivElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly miniSize: number;
  private readonly corner: MinimapCorner;
  private readonly images = new Map<MarkerKind, HTMLImageElement>();
  private readonly onIconLoad = (): void => {
    this.redraw();
  };

  private mode: 'mini' | 'full' = 'mini';
  private dpr = 1;
  private cssW = 1;
  private cssH = 1;
  private state: MinimapState | null = null;
  private markerList: readonly MapMarkerView[] = [];
  private view: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private hudRects: readonly Rect[] = [];
  private reduced = false;
  private disposed = false;
  private projectX = 0;
  private projectY = 0;

  constructor(opts: MinimapOptions = {}) {
    ensureStyle();
    liveInstances += 1;

    this.miniSize = Math.max(96, Math.round(opts.size ?? 168));
    this.corner = opts.corner ?? 'tl';
    this.reduced = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.root = document.createElement('div');
    this.root.className = `${ROOT_CLASS} minimap-mini ${CORNER_CLASS[this.corner]}`;
    this.root.setAttribute('role', 'img');
    this.root.setAttribute('aria-label', 'Region minimap');

    this.canvas = document.createElement('canvas');
    this.canvas.className = CANVAS_CLASS;
    this.canvas.setAttribute('aria-hidden', 'true');
    this.root.append(this.canvas);
    document.body.append(this.root);

    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      this.root.remove();
      releaseStyle();
      throw new Error('Minimap requires a 2D canvas context');
    }
    this.ctx = ctx;
    this.applyMiniGeometry();
  }

  /** Draw the compact corner map or the HUD-safe full map. */
  setMode(mode: 'mini' | 'full'): void {
    if (this.disposed || mode === this.mode) return;
    this.mode = mode;
    if (mode === 'full') {
      this.root.classList.remove('minimap-mini', CORNER_CLASS.tl, CORNER_CLASS.tr, CORNER_CLASS.bl, CORNER_CLASS.br);
      this.root.classList.add('minimap-full');
      this.applyFullGeometry();
    } else {
      this.root.classList.remove('minimap-full');
      this.root.classList.add('minimap-mini', CORNER_CLASS[this.corner]);
      this.applyMiniGeometry();
    }
    this.redraw();
  }

  /** Replace marker data and preload any icons not already in memory. */
  setMarkers(list: readonly MapMarkerView[], icons: Partial<Record<MarkerKind, string>>): void {
    if (this.disposed) return;
    this.markerList = list.slice();
    for (const key of Object.keys(icons) as MarkerKind[]) {
      const path = icons[key];
      if (!path) continue;
      const existing = this.images.get(key);
      if (existing && existing.dataset.src === path) continue;
      const image = new Image();
      image.decoding = 'async';
      image.dataset.src = path;
      image.addEventListener('load', this.onIconLoad);
      image.src = this.assetUrl(path);
      this.images.set(key, image);
    }
    this.redraw();
  }

  /** Store the viewport/HUD boxes and re-place the full map when visible. */
  resize(view: Rect, hud: readonly Rect[]): void {
    if (this.disposed) return;
    this.view = { x: view.x, y: view.y, w: view.w, h: view.h };
    this.hudRects = hud.map((rect) => ({ x: rect.x, y: rect.y, w: rect.w, h: rect.h }));
    if (this.mode === 'full') this.applyFullGeometry();
    this.redraw();
  }

  /** Draw one frame from a snapshot supplied by the game. */
  draw(state: MinimapState): void {
    if (this.disposed) return;
    this.state = state;
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.cssW, this.cssH);
    ctx.fillStyle = COLOR_PANEL;
    ctx.fillRect(0, 0, this.cssW, this.cssH);

    const cells = state.cells ?? state.areas;
    if (!cells || cells.length === 0) {
      this.drawEmpty();
      return;
    }

    let minCol = Infinity;
    let maxCol = -Infinity;
    let minRow = Infinity;
    let maxRow = -Infinity;
    for (let i = 0; i < cells.length; i += 1) {
      const cell = cells[i];
      if (!cell) continue;
      if (cell.col < minCol) minCol = cell.col;
      if (cell.col > maxCol) maxCol = cell.col;
      if (cell.row < minRow) minRow = cell.row;
      if (cell.row > maxRow) maxRow = cell.row;
    }
    if (!Number.isFinite(minCol) || !Number.isFinite(minRow)) {
      this.drawEmpty();
      return;
    }

    const pad = 6;
    const cols = Math.max(1, maxCol - minCol + 1);
    const rows = Math.max(1, maxRow - minRow + 1);
    const cw = (this.cssW - pad * 2) / cols;
    const ch = (this.cssH - pad * 2) / rows;
    const quest = state.quest ?? state.questTarget ?? null;
    const now = this.reduced ? 0 : performance.now();
    const pulse = this.reduced ? 1 : 0.65 + Math.sin(now / 340) * 0.35;

    ctx.font = this.mode === 'full' ? FONT_FULL : FONT_MINI;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 1;

    let hereCol = Number.NaN;
    let hereRow = Number.NaN;

    for (let i = 0; i < cells.length; i += 1) {
      const cell = cells[i];
      if (!cell) continue;
      const here = cell.here === true || cell.current === true;
      const visited = cell.visited === true;
      const revealed = cell.revealed !== false;
      if (!revealed && !visited && !here) continue;

      const x = pad + (cell.col - minCol) * cw;
      const y = pad + (cell.row - minRow) * ch;
      const w = Math.max(1, cw - 1);
      const h = Math.max(1, ch - 1);

      if (here) {
        if (Number.isNaN(hereCol)) {
          hereCol = cell.col;
          hereRow = cell.row;
        }
        ctx.fillStyle = COLOR_HERE_FILL;
        ctx.strokeStyle = COLOR_HERE_STROKE;
      } else if (visited) {
        ctx.fillStyle = COLOR_VISITED_FILL;
        ctx.strokeStyle = COLOR_VISITED_STROKE;
      } else {
        ctx.fillStyle = COLOR_SEEN_FILL;
        ctx.strokeStyle = COLOR_SEEN_STROKE;
      }
      ctx.fillRect(x + 0.5, y + 0.5, w, h);
      ctx.strokeRect(x + 0.5, y + 0.5, w, h);

      if (quest && cell.col === quest.col && cell.row === quest.row) {
        ctx.globalAlpha = pulse;
        ctx.strokeStyle = COLOR_QUEST;
        ctx.lineWidth = 2;
        ctx.strokeRect(x - 0.5, y - 0.5, w + 2, h + 2);
        ctx.lineWidth = 1;
        ctx.globalAlpha = 1;
      }

      if (cell.mark) {
        ctx.fillStyle = here ? '#ffffff' : COLOR_TEXT;
        ctx.fillText(cell.mark, x + w / 2, y + h / 2);
      }
    }

    this.drawMarkers(state, minCol, minRow, cw, ch, pad);
    this.drawPlayer(state, minCol, minRow, cw, ch, pad, hereCol, hereRow);
  }

  /** Remove the element, icons and stylesheet contribution. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const image of this.images.values()) image.removeEventListener('load', this.onIconLoad);
    this.images.clear();
    this.markerList = [];
    this.state = null;
    this.root.remove();
    releaseStyle();
  }

  private drawEmpty(): void {
    const ctx = this.ctx;
    ctx.fillStyle = COLOR_SEEN_STROKE;
    ctx.font = FONT_FULL;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('No map data', this.cssW / 2, this.cssH / 2);
  }

  private drawMarkers(
    state: MinimapState,
    minCol: number,
    minRow: number,
    cw: number,
    ch: number,
    pad: number,
  ): void {
    const ctx = this.ctx;
    const size = this.mode === 'full' ? 16 : 10;
    const half = size / 2;
    for (let i = 0; i < this.markerList.length; i += 1) {
      const marker = this.markerList[i];
      if (!marker) continue;
      this.project(marker.x, marker.z, state, minCol, minRow, cw, ch, pad);
      const x = this.projectX;
      const y = this.projectY;
      if (x < pad - half || y < pad - half || x > this.cssW - pad + half || y > this.cssH - pad + half) continue;
      const image = this.images.get(marker.kind);
      if (image && image.complete && image.naturalWidth > 0) {
        ctx.drawImage(image, x - half, y - half, size, size);
      } else {
        ctx.fillStyle = markerColor(marker.kind);
        ctx.beginPath();
        ctx.arc(x, y, half, 0, Math.PI * 2);
        ctx.fill();
      }
      if (this.mode === 'full' && marker.label) {
        ctx.font = FONT_LABEL;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillStyle = COLOR_TEXT;
        ctx.fillText(marker.label, x, y + half + 2);
        ctx.font = FONT_FULL;
        ctx.textBaseline = 'middle';
      }
    }
  }

  private drawPlayer(
    state: MinimapState,
    minCol: number,
    minRow: number,
    cw: number,
    ch: number,
    pad: number,
    hereCol: number,
    hereRow: number,
  ): void {
    let x = 0;
    let y = 0;
    let heading = state.heading ?? 0;
    let show = false;
    const player = state.player;
    if (player) {
      this.project(player.x, player.z, state, minCol, minRow, cw, ch, pad);
      x = this.projectX;
      y = this.projectY;
      heading = player.heading ?? heading;
      show = true;
    } else if (typeof state.playerX === 'number' && typeof state.playerZ === 'number') {
      this.project(state.playerX, state.playerZ, state, minCol, minRow, cw, ch, pad);
      x = this.projectX;
      y = this.projectY;
      show = true;
    } else if (!Number.isNaN(hereCol)) {
      x = pad + (hereCol - minCol + 0.5) * cw;
      y = pad + (hereRow - minRow + 0.5) * ch;
      show = true;
    }
    if (!show) return;

    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(heading);
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(4.5, 5.5);
    ctx.lineTo(0, 2.8);
    ctx.lineTo(-4.5, 5.5);
    ctx.closePath();
    ctx.fillStyle = COLOR_PLAYER;
    ctx.fill();
    ctx.strokeStyle = COLOR_PLAYER_EDGE;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  private project(
    x: number,
    z: number,
    state: MinimapState,
    minCol: number,
    minRow: number,
    cw: number,
    ch: number,
    pad: number,
  ): void {
    const bounds = state.bounds;
    const fog = state.fog;
    const spanX = this.cssW - pad * 2;
    const spanY = this.cssH - pad * 2;
    if (bounds && bounds.maxX > bounds.minX && bounds.maxZ > bounds.minZ) {
      const fx = (x - bounds.minX) / (bounds.maxX - bounds.minX);
      const fz = (z - bounds.minZ) / (bounds.maxZ - bounds.minZ);
      this.projectX = pad + Math.max(0, Math.min(1, fx)) * spanX;
      this.projectY = pad + Math.max(0, Math.min(1, fz)) * spanY;
      return;
    }
    if (fog && fog.maxX > fog.minX && fog.maxZ > fog.minZ) {
      const fx = (x - fog.minX) / (fog.maxX - fog.minX);
      const fz = (z - fog.minZ) / (fog.maxZ - fog.minZ);
      this.projectX = pad + Math.max(0, Math.min(1, fx)) * spanX;
      this.projectY = pad + Math.max(0, Math.min(1, fz)) * spanY;
      return;
    }
    this.projectX = pad + (x - minCol + 0.5) * cw;
    this.projectY = pad + (z - minRow + 0.5) * ch;
  }

  private redraw(): void {
    if (this.disposed || !this.state) return;
    this.draw(this.state);
  }

  private applyMiniGeometry(): void {
    const size = `${this.miniSize}px`;
    this.root.style.left = '';
    this.root.style.top = '';
    this.root.style.right = '';
    this.root.style.bottom = '';
    this.root.style.width = size;
    this.root.style.height = size;
    this.setCanvasSize(this.miniSize, this.miniSize);
  }

  private applyFullGeometry(): void {
    const view = this.view.w > 0 && this.view.h > 0
      ? this.view
      : { x: 0, y: 0, w: Math.max(1, window.innerWidth), h: Math.max(1, window.innerHeight) };
    const rect = layoutMap(view, this.hudRects, 0.8);
    this.root.style.left = `${Math.round(rect.x)}px`;
    this.root.style.top = `${Math.round(rect.y)}px`;
    this.root.style.right = '';
    this.root.style.bottom = '';
    this.root.style.width = `${Math.round(rect.w)}px`;
    this.root.style.height = `${Math.round(rect.h)}px`;
    this.setCanvasSize(Math.max(1, rect.w - 12), Math.max(1, rect.h - 12));
  }

  private setCanvasSize(cssW: number, cssH: number): void {
    this.cssW = Math.max(1, cssW);
    this.cssH = Math.max(1, cssH);
    this.dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    this.canvas.style.width = `${this.cssW}px`;
    this.canvas.style.height = `${this.cssH}px`;
    const pixelW = Math.max(1, Math.round(this.cssW * this.dpr));
    const pixelH = Math.max(1, Math.round(this.cssH * this.dpr));
    if (this.canvas.width !== pixelW) this.canvas.width = pixelW;
    if (this.canvas.height !== pixelH) this.canvas.height = pixelH;
  }

  private assetUrl(path: string): string {
    if (/^(?:https?:|data:|blob:)/.test(path)) return path;
    const base = import.meta.env.BASE_URL || '/';
    const relative = path.replace(/^\.?\//, '');
    return base.endsWith('/') ? base + relative : `${base}/${relative}`;
  }
}
