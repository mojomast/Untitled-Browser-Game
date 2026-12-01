/// <reference types="vite/client" />
/**
 * Canvas minimap / full-map renderer for Little Fox Neon.
 *
 * The game owns input and simulation; this module only draws. It creates one
 * canvas plus one shared <style> block, and exposes methods the wiring layer
 * calls:
 *   draw(state)                  - paint the current frame
 *   setMarkers(list, icons)      - pins, with icons preloaded from public/
 *   resize(view, hud)            - place the full map clear of HUD panels
 *   setMode('mini' | 'full')     - switch presentation
 *   press()                      - gamepad/keyboard "map" action (toggles)
 *   setVisible(bool)             - show/hide without disposing
 *   dispose()                    - remove every node and listener it added
 *
 * Rendering is caller-driven (no animation loop) and allocation-light: the
 * draw path walks the supplied arrays without map/filter/template literals,
 * uses device-pixel-ratio aware backing stores, and respects
 * `prefers-reduced-motion` by freezing the quest-target pulse.
 */
import type { FogGrid, MarkerKind, Rect } from './mapfog';
import { layoutMap } from './mapfog';

export type MinimapCorner = 'tl' | 'tr' | 'bl' | 'br';
export type MinimapMode = 'mini' | 'full';

export interface MinimapOptions {
  /** Square mini-map size in CSS pixels (clamped 64..512). */
  size?: number;
  corner?: MinimapCorner;
}

/** A zone rectangle in world units, with fog/progress flags. */
export interface MinimapArea {
  id?: string;
  name?: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** False hides the area unless it is visited or current. */
  revealed?: boolean;
  visited?: boolean;
  current?: boolean;
}

/** A single explored map cell in world units (defaults to 1x1). */
export interface MinimapCell {
  x: number;
  z: number;
  w?: number;
  h?: number;
  revealed?: boolean;
  visited?: boolean;
  current?: boolean;
}

export interface MinimapMarker {
  id: string;
  kind: MarkerKind;
  x: number;
  z: number;
  label: string;
}

export interface MinimapPlayer {
  x: number;
  z: number;
  /** Radians; 0 points east, positive turns clockwise on screen. */
  heading?: number;
}

export interface MinimapState {
  areas?: readonly MinimapArea[];
  cells?: readonly MinimapCell[];
  player?: MinimapPlayer;
  playerX?: number;
  playerZ?: number;
  heading?: number;
  fog?: FogGrid;
  questTarget?: { x: number; z: number };
}

const STYLE_ID = 'lfmap-style-v1';

const CSS = `
.lfmap-canvas {
  position: fixed;
  display: block;
  z-index: 9;
  background: #243044;
  border: 2px solid rgba(255, 248, 238, 0.85);
  border-radius: 12px;
  box-shadow: 0 6px 20px rgba(39, 32, 51, 0.28);
  pointer-events: none;
  image-rendering: auto;
}
.lfmap-canvas.lfmap-full {
  z-index: 19;
  background: #1c2430;
  border: 2px solid #eab954;
  border-radius: 16px;
  box-shadow: 0 18px 48px rgba(20, 16, 28, 0.5);
}
@media (prefers-reduced-motion: reduce) {
  .lfmap-canvas {
    transition: none;
    animation: none;
  }
}
`;

let styleElement: HTMLStyleElement | null = null;
let styleUsers = 0;

function acquireStyle(): void {
  styleUsers++;
  if (typeof document === 'undefined') return;
  if (styleElement !== null && styleElement.isConnected) return;
  const existing = document.getElementById(STYLE_ID);
  if (existing instanceof HTMLStyleElement) {
    styleElement = existing;
    return;
  }
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS;
  document.head.appendChild(style);
  styleElement = style;
}

function releaseStyle(): void {
  styleUsers = Math.max(0, styleUsers - 1);
  if (styleUsers > 0) return;
  if (styleElement !== null) {
    styleElement.remove();
    styleElement = null;
    return;
  }
  if (typeof document !== 'undefined') document.getElementById(STYLE_ID)?.remove();
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export class Minimap {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly size: number;
  private corner: MinimapCorner;
  private mode: MinimapMode = 'mini';
  private cssW = 0;
  private cssH = 0;
  private dpr = 1;
  private images: { [kind: string]: HTMLImageElement } = {};
  private markers: readonly MinimapMarker[] = [];
  private lastState: MinimapState | null = null;
  private view: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private hud: readonly Rect[] = [];
  private reducedMotion = false;
  private readonly mediaQuery: MediaQueryList | null;
  private readonly onMotionChange: (event: MediaQueryListEvent) => void;
  private disposed = false;
  private visible = true;

  constructor(opts: MinimapOptions = {}) {
    this.size = clamp(opts.size === undefined ? 168 : opts.size, 64, 512);
    const requestedCorner = opts.corner;
    this.corner =
      requestedCorner === 'tl' || requestedCorner === 'tr' || requestedCorner === 'bl' || requestedCorner === 'br'
        ? requestedCorner
        : 'tr';

    acquireStyle();

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'lfmap-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');

    this.mediaQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    this.reducedMotion = this.mediaQuery !== null && this.mediaQuery.matches;
    this.onMotionChange = (event: MediaQueryListEvent): void => {
      this.reducedMotion = event.matches;
      this.render();
    };
    const media = this.mediaQuery;
    if (media !== null) media.addEventListener('change', this.onMotionChange);

    this.applyCorner();
    this.applySize();
  }

  /** Paints one frame from the supplied world state. */
  draw(state: MinimapState): void {
    this.lastState = state;
    this.render();
  }

  /**
   * Sets the pins and their icon paths (relative to `public/`). Icons are
   * preloaded once per kind through the Vite base URL; a missing/failed icon
   * falls back to a coloured dot so the map never loses a pin.
   */
  setMarkers(list: readonly MinimapMarker[], icons: Readonly<Record<string, string>>): void {
    this.markers = list;
    for (const marker of list) {
      if (this.images[marker.kind] !== undefined) continue;
      const path = icons[marker.kind];
      if (typeof path !== 'string' || path.length === 0) continue;
      const image = new Image();
      image.decoding = 'async';
      image.onload = (): void => {
        if (!this.disposed) this.render();
      };
      image.src = import.meta.env.BASE_URL + path;
      this.images[marker.kind] = image;
    }
    this.render();
  }

  /**
   * Supplies the viewport and current HUD rectangles for full-map mode. The
   * canvas is placed by `layoutMap`, so it can never sit under a HUD panel.
   */
  resize(view: Rect, hud: readonly Rect[]): void {
    this.view = { x: view.x, y: view.y, w: view.w, h: view.h };
    this.hud = hud.slice();
    if (this.mode === 'full') this.layoutFull();
  }

  setMode(mode: MinimapMode): void {
    if (mode === this.mode) {
      if (mode === 'full') this.layoutFull();
      return;
    }
    this.mode = mode;
    if (mode === 'full') {
      this.canvas.classList.add('lfmap-full');
      if (this.view.w <= 0 || this.view.h <= 0) {
        if (typeof window !== 'undefined') {
          this.view = { x: 0, y: 0, w: window.innerWidth, h: window.innerHeight };
          this.hud = [];
        }
      }
      this.layoutFull();
    } else {
      this.canvas.classList.remove('lfmap-full');
      this.applySize();
      this.applyCorner();
      this.render();
    }
  }

  /** Map button action: toggles mini/full and returns the new mode. */
  press(): MinimapMode {
    this.setMode(this.mode === 'mini' ? 'full' : 'mini');
    return this.mode;
  }

  setVisible(show: boolean): void {
    this.visible = show;
    this.canvas.style.display = show ? 'block' : 'none';
    if (show) this.render();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const media = this.mediaQuery;
    if (media !== null) media.removeEventListener('change', this.onMotionChange);
    this.canvas.remove();
    this.images = {};
    this.markers = [];
    this.lastState = null;
    releaseStyle();
  }

  private applyCorner(): void {
    const style = this.canvas.style;
    style.left = 'auto';
    style.right = 'auto';
    style.top = 'auto';
    style.bottom = 'auto';
    const pad = '14px';
    if (this.corner === 'tl') {
      style.left = pad;
      style.top = pad;
    } else if (this.corner === 'bl') {
      style.left = pad;
      style.bottom = pad;
    } else if (this.corner === 'br') {
      style.right = pad;
      style.bottom = pad;
    } else {
      style.right = pad;
      style.top = pad;
    }
  }

  private applySize(): void {
    const style = this.canvas.style;
    this.cssW = this.size;
    this.cssH = this.size;
    style.width = `${this.size}px`;
    style.height = `${this.size}px`;
    this.syncBacking();
    this.render();
  }

  private layoutFull(): void {
    const rect = layoutMap(this.view, this.hud, 0.82);
    if (rect.w < 2 || rect.h < 2) {
      this.canvas.style.display = 'none';
      return;
    }
    const style = this.canvas.style;
    style.display = this.visible ? 'block' : 'none';
    style.left = `${rect.x}px`;
    style.top = `${rect.y}px`;
    style.right = 'auto';
    style.bottom = 'auto';
    style.width = `${rect.w}px`;
    style.height = `${rect.h}px`;
    this.cssW = rect.w;
    this.cssH = rect.h;
    this.syncBacking();
    this.render();
  }

  private syncBacking(): void {
    const dpr =
      typeof window !== 'undefined' && Number.isFinite(window.devicePixelRatio)
        ? Math.max(1, Math.min(3, window.devicePixelRatio))
        : 1;
    this.dpr = dpr;
    const width = Math.max(1, Math.round(this.cssW * dpr));
    const height = Math.max(1, Math.round(this.cssH * dpr));
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
  }

  private render(): void {
    if (this.disposed) return;
    const ctx = this.ctx;
    const state = this.lastState;
    if (ctx === null || state === null || !this.visible) return;

    const player = state.player;
    const playerX = player ? player.x : typeof state.playerX === 'number' ? state.playerX : 0;
    const playerZ = player ? player.z : typeof state.playerZ === 'number' ? state.playerZ : 0;
    const heading = player && typeof player.heading === 'number' ? player.heading : typeof state.heading === 'number' ? state.heading : 0;
    const hasPlayer = player !== undefined || typeof state.playerX === 'number' || typeof state.playerZ === 'number';
    const fog = state.fog;

    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    let hasBounds = false;

    const areas = state.areas;
    if (areas !== undefined) {
      for (let i = 0; i < areas.length; i++) {
        const area = areas[i];
        if (!(area.maxX > area.minX) || !(area.maxZ > area.minZ)) continue;
        if (!hasBounds) {
          minX = area.minX;
          maxX = area.maxX;
          minZ = area.minZ;
          maxZ = area.maxZ;
          hasBounds = true;
        } else {
          if (area.minX < minX) minX = area.minX;
          if (area.maxX > maxX) maxX = area.maxX;
          if (area.minZ < minZ) minZ = area.minZ;
          if (area.maxZ > maxZ) maxZ = area.maxZ;
        }
      }
    }

    const cells = state.cells;
    if (cells !== undefined) {
      for (let i = 0; i < cells.length; i++) {
        const cell = cells[i];
        const cw = cell.w === undefined ? 1 : cell.w;
        const ch = cell.h === undefined ? 1 : cell.h;
        const ex = cell.x + cw;
        const ez = cell.z + ch;
        if (!hasBounds) {
          minX = cell.x;
          maxX = ex;
          minZ = cell.z;
          maxZ = ez;
          hasBounds = true;
        } else {
          if (cell.x < minX) minX = cell.x;
          if (ex > maxX) maxX = ex;
          if (cell.z < minZ) minZ = cell.z;
          if (ez > maxZ) maxZ = ez;
        }
      }
    }

    if (!hasBounds && fog !== undefined && fog.maxX > fog.minX && fog.maxZ > fog.minZ) {
      minX = fog.minX;
      maxX = fog.maxX;
      minZ = fog.minZ;
      maxZ = fog.maxZ;
      hasBounds = true;
    }

    if (!hasBounds) {
      minX = playerX - 12;
      maxX = playerX + 12;
      minZ = playerZ - 12;
      maxZ = playerZ + 12;
    }
    if (!(maxX > minX)) maxX = minX + 1;
    if (!(maxZ > minZ)) maxZ = minZ + 1;

    const dpr = this.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const width = this.cssW;
    const height = this.cssH;
    ctx.fillStyle = this.mode === 'full' ? '#1c2430' : '#243044';
    ctx.fillRect(0, 0, width, height);

    const pad = this.mode === 'full' ? 32 : 10;
    const innerW = Math.max(1, width - pad * 2);
    const innerH = Math.max(1, height - pad * 2);
    const worldW = maxX - minX;
    const worldH = maxZ - minZ;
    const scale = Math.min(innerW / worldW, innerH / worldH);
    const drawW = worldW * scale;
    const drawH = worldH * scale;
    const offX = pad + (innerW - drawW) / 2 - minX * scale;
    const offY = pad + (innerH - drawH) / 2 - minZ * scale;

    ctx.fillStyle = '#243044';
    ctx.fillRect(offX + minX * scale, offY + minZ * scale, drawW, drawH);

    if (areas !== undefined) {
      for (let i = 0; i < areas.length; i++) {
        const area = areas[i];
        if (!(area.maxX > area.minX) || !(area.maxZ > area.minZ)) continue;
        const visited = area.visited === true;
        const current = area.current === true;
        let seen = area.revealed !== false;
        if (fog !== undefined) {
          if (current || visited) {
            seen = true;
          } else {
            const cx = (area.minX + area.maxX) * 0.5;
            const cz = (area.minZ + area.maxZ) * 0.5;
            if (!fog.isRevealed(cx, cz)) seen = false;
          }
        }
        if (!seen) continue;
        const x = area.minX * scale + offX;
        const y = area.minZ * scale + offY;
        const w = (area.maxX - area.minX) * scale;
        const h = (area.maxZ - area.minZ) * scale;
        if (current) {
          ctx.fillStyle = 'rgba(234, 185, 84, 0.78)';
        } else if (visited) {
          ctx.fillStyle = 'rgba(79, 184, 144, 0.62)';
        } else {
          ctx.fillStyle = 'rgba(191, 227, 252, 0.26)';
        }
        ctx.fillRect(x, y, w, h);
        ctx.lineWidth = current ? 2.5 : 1;
        ctx.strokeStyle = current ? '#ffe08a' : visited ? 'rgba(79, 184, 144, 0.9)' : 'rgba(191, 227, 252, 0.55)';
        ctx.strokeRect(x + 0.5, y + 0.5, Math.max(0, w - 1), Math.max(0, h - 1));
      }
    }

    if (cells !== undefined) {
      for (let i = 0; i < cells.length; i++) {
        const cell = cells[i];
        const cw = cell.w === undefined ? 1 : cell.w;
        const ch = cell.h === undefined ? 1 : cell.h;
        const visited = cell.visited === true;
        const current = cell.current === true;
        let seen = cell.revealed !== false;
        if (fog !== undefined) {
          if (current || visited) {
            seen = true;
          } else {
            const cx = cell.x + cw * 0.5;
            const cz = cell.z + ch * 0.5;
            if (!fog.isRevealed(cx, cz)) seen = false;
          }
        }
        if (!seen) continue;
        const x = cell.x * scale + offX;
        const y = cell.z * scale + offY;
        const w = cw * scale;
        const h = ch * scale;
        if (current) {
          ctx.fillStyle = '#eab954';
        } else if (visited) {
          ctx.fillStyle = 'rgba(79, 184, 144, 0.8)';
        } else {
          ctx.fillStyle = 'rgba(143, 191, 138, 0.72)';
        }
        ctx.fillRect(x, y, w + 0.5, h + 0.5);
      }
    }

    const markerSize = this.mode === 'full' ? 18 : 12;
    const showLabels = this.mode === 'full';
    ctx.font = '11px Georgia, "Iowan Old Style", Palatino, serif';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < this.markers.length; i++) {
      const marker = this.markers[i];
      if (fog !== undefined && !fog.isRevealed(marker.x, marker.z)) continue;
      const x = marker.x * scale + offX;
      const y = marker.z * scale + offY;
      if (x < -markerSize || x > width + markerSize || y < -markerSize || y > height + markerSize) continue;
      const image = this.images[marker.kind];
      if (image !== undefined && image.complete && image.naturalWidth > 0) {
        ctx.drawImage(image, x - markerSize * 0.5, y - markerSize * 0.5, markerSize, markerSize);
      } else {
        ctx.fillStyle = markerColour(marker.kind);
        ctx.beginPath();
        ctx.arc(x, y, markerSize * 0.32, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(20, 16, 28, 0.65)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      if (showLabels) {
        ctx.fillStyle = '#fff8ee';
        ctx.fillText(marker.label, x + markerSize * 0.65, y + 1);
      }
    }

    const quest = state.questTarget;
    if (quest !== undefined) {
      const visible = fog === undefined || fog.isRevealed(quest.x, quest.z);
      if (visible) {
        const x = quest.x * scale + offX;
        const y = quest.z * scale + offY;
        const pulse = this.reducedMotion ? 1 : 1 + Math.sin(performance.now() / 320) * 0.18;
        ctx.strokeStyle = '#ffe08a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, (this.mode === 'full' ? 9 : 6) * pulse, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    if (hasPlayer) {
      const x = playerX * scale + offX;
      const y = playerZ * scale + offY;
      const radius = this.mode === 'full' ? 8 : 6;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Number.isFinite(heading) ? heading : 0);
      ctx.beginPath();
      ctx.moveTo(radius, 0);
      ctx.lineTo(-radius * 0.72, radius * 0.62);
      ctx.lineTo(-radius * 0.36, 0);
      ctx.lineTo(-radius * 0.72, -radius * 0.62);
      ctx.closePath();
      ctx.fillStyle = '#ff7a3c';
      ctx.fill();
      ctx.strokeStyle = '#272033';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    }
  }
}

function markerColour(kind: MarkerKind): string {
  if (kind === 'quest') return '#ffe08a';
  if (kind === 'shop') return '#eab954';
  if (kind === 'rest') return '#4fb890';
  if (kind === 'travel') return '#bfe3fc';
  if (kind === 'lore') return '#d7b8ff';
  if (kind === 'danger') return '#e36a6e';
  return '#f29142';
}
