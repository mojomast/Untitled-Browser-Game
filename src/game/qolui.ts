/// <reference types="vite/client" />

/**
 * DOM pieces for the quality-of-life pass: the "Saved" corner toast, the
 * floating damage layer and the hold-to-skip ring.
 *
 * The game owns the simulation (see `qol.ts`); these classes only draw. They
 * build everything with `document.createElement`, inject one shared <style>
 * guarded by a unique id, and expose plain methods so the game can call them
 * from its own update loop (no global key listeners, no gamepad polling).
 */

import type { DamageItem, DmgKind } from './qol';

/** Colours per damage number kind; matches the game palette. */
export type DamagePalette = Record<DmgKind, string>;

export type DamageProjector = (x: number, y: number, z: number) => { x: number; y: number; visible: boolean };

const STYLE_ID = 'lf-qol-style';
const SAVE_VISIBLE_MS = 1500;

const DEFAULT_PALETTE: DamagePalette = {
  hit: '#fff8ee',
  crit: '#eab954',
  heal: '#4fb890',
  player: '#e36a6e',
};

const STYLE_TEXT = `
.lf-qol-damage-layer {
  position: fixed;
  inset: 0;
  z-index: 40;
  overflow: hidden;
  pointer-events: none;
  contain: strict;
  --lf-qol-hit: #fff8ee;
  --lf-qol-crit: #eab954;
  --lf-qol-heal: #4fb890;
  --lf-qol-player: #e36a6e;
}
.lf-qol-dmg {
  position: absolute;
  left: 0;
  top: 0;
  display: block;
  font: 700 22px/1 Georgia, 'Iowan Old Style', Palatino, serif;
  letter-spacing: 0.01em;
  color: var(--lf-qol-hit);
  text-shadow:
    0 2px 0 rgba(39, 32, 51, 0.82),
    0 0 6px rgba(39, 32, 51, 0.55),
    0 0 2px rgba(39, 32, 51, 0.9);
  white-space: nowrap;
  will-change: transform, opacity;
}
.lf-qol-dmg--crit {
  color: var(--lf-qol-crit);
  font-size: 30px;
  text-shadow:
    0 2px 0 rgba(62, 34, 8, 0.85),
    0 0 10px rgba(234, 185, 84, 0.5),
    0 0 3px rgba(62, 34, 8, 0.9);
}
.lf-qol-dmg--heal {
  color: var(--lf-qol-heal);
  font-size: 24px;
}
.lf-qol-dmg--player {
  color: var(--lf-qol-player);
  font-size: 26px;
}

.lf-qol-save {
  position: fixed;
  right: calc(16px + env(safe-area-inset-right));
  bottom: calc(16px + env(safe-area-inset-bottom));
  z-index: 50;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 13px 7px 10px;
  border: 1px solid rgba(255, 248, 238, 0.24);
  border-radius: 999px;
  background: rgba(39, 32, 51, 0.9);
  color: #fff8ee;
  font: 600 12px/1.2 ui-sans-serif, system-ui, -apple-system, sans-serif;
  letter-spacing: 0.03em;
  box-shadow: 0 6px 18px rgba(39, 32, 51, 0.28);
  pointer-events: none;
}
.lf-qol-save[hidden],
.lf-qol-hold[hidden] {
  display: none !important;
}
.lf-qol-save-icon {
  width: 14px;
  height: 14px;
  flex: 0 0 auto;
  border-radius: 50%;
  border: 2px solid #eab954;
  border-top-color: #fff8ee;
  box-sizing: border-box;
  animation: lf-qol-spin 1.1s linear infinite;
}
.lf-qol-save-label {
  text-transform: none;
}

.lf-qol-hold {
  position: fixed;
  left: 50%;
  bottom: calc(12vh + env(safe-area-inset-bottom));
  z-index: 52;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  transform: translateX(-50%);
  padding: 10px 14px 12px;
  border: 1px solid rgba(255, 248, 238, 0.22);
  border-radius: 16px;
  background: rgba(39, 32, 51, 0.88);
  color: #fff8ee;
  font: 600 12px/1.2 ui-sans-serif, system-ui, -apple-system, sans-serif;
  pointer-events: none;
  --lf-qol-p: 0;
  --lf-qol-gold: #eab954;
}
.lf-qol-hold-ring {
  position: relative;
  width: 52px;
  height: 52px;
  border-radius: 50%;
  background: conic-gradient(
    from 0turn,
    var(--lf-qol-gold) 0turn calc(var(--lf-qol-p, 0) * 1turn),
    rgba(255, 248, 238, 0.24) calc(var(--lf-qol-p, 0) * 1turn) 1turn
  );
  transition: background 80ms linear;
}
.lf-qol-hold-ring::after {
  content: '';
  position: absolute;
  inset: 7px;
  border-radius: 50%;
  background: #272033;
  box-shadow: inset 0 0 0 1px rgba(255, 248, 238, 0.16);
}
.lf-qol-hold-label {
  text-align: center;
  max-width: 190px;
}

@media (prefers-reduced-motion: reduce) {
  .lf-qol-save-icon {
    animation: none;
  }
  .lf-qol-hold-ring {
    transition: none;
  }
  .lf-qol-dmg {
    will-change: auto;
  }
}

@keyframes lf-qol-spin {
  to {
    transform: rotate(360deg);
  }
}
`;

let styleUsers = 0;

function acquireStyle(): void {
  if (typeof document === 'undefined') return;
  styleUsers += 1;
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = STYLE_TEXT;
  document.head.appendChild(style);
}

function releaseStyle(): void {
  if (typeof document === 'undefined') return;
  styleUsers = Math.max(0, styleUsers - 1);
  if (styleUsers === 0) document.getElementById(STYLE_ID)?.remove();
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/** Formats a damage value without trailing float noise. */
function formatValue(value: number, kind: DmgKind): string {
  const rounded = Math.round(value * 10) / 10;
  const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  if (kind === 'heal') return `+${text}`;
  if (kind === 'player') return `-${text}`;
  return text;
}

/* --------------------------------------------------------------------------
 * Saved toast
 * ----------------------------------------------------------------------- */

/** Small corner confirmation after an autosave, announced politely. */
export class SaveIndicator {
  private readonly container: HTMLDivElement;
  private readonly label: HTMLSpanElement;
  private timer = 0;
  private disposed = false;

  constructor() {
    acquireStyle();
    const container = document.createElement('div');
    container.className = 'lf-qol-save';
    container.setAttribute('role', 'status');
    container.setAttribute('aria-live', 'polite');
    container.setAttribute('aria-atomic', 'true');
    container.hidden = true;

    const icon = document.createElement('span');
    icon.className = 'lf-qol-save-icon';
    icon.setAttribute('aria-hidden', 'true');

    const label = document.createElement('span');
    label.className = 'lf-qol-save-label';
    label.textContent = 'Saved';

    container.append(icon, label);
    document.body.appendChild(container);
    this.container = container;
    this.label = label;
  }

  /** Shows the toast for about 1.5 s, restarting the timer on repeat calls. */
  show(): void {
    if (this.disposed) return;
    if (this.timer !== 0) window.clearTimeout(this.timer);
    this.container.hidden = false;
    this.label.textContent = 'Saved';
    this.timer = window.setTimeout(() => {
      this.timer = 0;
      if (!this.disposed) this.container.hidden = true;
    }, SAVE_VISIBLE_MS);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.timer !== 0) window.clearTimeout(this.timer);
    this.timer = 0;
    this.container.remove();
    releaseStyle();
  }
}

/* --------------------------------------------------------------------------
 * Damage layer
 * ----------------------------------------------------------------------- */

/** Pooled DOM spans for floating damage numbers. */
export class DamageLayer {
  private readonly container: HTMLDivElement;
  private readonly spans: HTMLSpanElement[] = [];
  private readonly palette: DamagePalette = { ...DEFAULT_PALETTE };
  private disposed = false;

  constructor() {
    acquireStyle();
    const container = document.createElement('div');
    container.className = 'lf-qol-damage-layer';
    container.setAttribute('aria-hidden', 'true');
    document.body.appendChild(container);
    this.container = container;
    this.applyPalette();
  }

  /**
   * Places every visible item at its projected screen position. Extra pooled
   * spans are hidden; the palette argument updates the layer colours.
   */
  render(items: readonly DamageItem[], project: DamageProjector, palette?: DamagePalette): void {
    if (this.disposed) return;
    if (palette) {
      this.palette.hit = palette.hit;
      this.palette.crit = palette.crit;
      this.palette.heal = palette.heal;
      this.palette.player = palette.player;
      this.applyPalette();
    }

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const span = this.spanAt(i);
      const point = project(item.x, item.y, item.z);
      if (!point.visible || !Number.isFinite(point.x) || !Number.isFinite(point.y)) {
        span.style.display = 'none';
        continue;
      }

      const t = clamp01(item.age / (item.life > 0 ? item.life : 1));
      const alpha = t < 0.35 ? 1 : Math.max(0, 1 - (t - 0.35) / 0.65);
      span.className = `lf-qol-dmg lf-qol-dmg--${item.kind}`;
      span.textContent = formatValue(item.value, item.kind);
      span.style.display = 'block';
      span.style.opacity = String(alpha);
      span.style.transform = `translate3d(${point.x}px, ${point.y}px, 0) translate(-50%, -50%)`;
    }

    for (let i = items.length; i < this.spans.length; i++) {
      this.spans[i].style.display = 'none';
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.spans.length = 0;
    this.container.remove();
    releaseStyle();
  }

  private spanAt(index: number): HTMLSpanElement {
    let span = this.spans[index];
    if (!span) {
      span = document.createElement('span');
      span.className = 'lf-qol-dmg';
      span.setAttribute('aria-hidden', 'true');
      this.container.appendChild(span);
      this.spans[index] = span;
    }
    return span;
  }

  private applyPalette(): void {
    this.container.style.setProperty('--lf-qol-hit', this.palette.hit);
    this.container.style.setProperty('--lf-qol-crit', this.palette.crit);
    this.container.style.setProperty('--lf-qol-heal', this.palette.heal);
    this.container.style.setProperty('--lf-qol-player', this.palette.player);
  }
}

/* --------------------------------------------------------------------------
 * Hold-to-skip ring
 * ----------------------------------------------------------------------- */

/** Progress ring with a "Hold to skip" label for cutscenes. */
export class HoldRing {
  private readonly container: HTMLDivElement;
  private readonly label: HTMLSpanElement;
  private disposed = false;

  constructor() {
    acquireStyle();
    const container = document.createElement('div');
    container.className = 'lf-qol-hold';
    container.setAttribute('role', 'progressbar');
    container.setAttribute('aria-valuemin', '0');
    container.setAttribute('aria-valuemax', '100');
    container.setAttribute('aria-valuenow', '0');
    container.setAttribute('aria-label', 'Hold to skip');
    container.hidden = true;

    const ring = document.createElement('div');
    ring.className = 'lf-qol-hold-ring';
    ring.setAttribute('aria-hidden', 'true');

    const label = document.createElement('span');
    label.className = 'lf-qol-hold-label';
    label.textContent = 'Hold to skip';

    container.append(ring, label);
    document.body.appendChild(container);
    this.container = container;
    this.label = label;
  }

  /** Updates the arc (0..1) and label, and shows the ring. */
  set(progress: number, label?: string): void {
    if (this.disposed) return;
    const p = clamp01(progress);
    const text = label ?? 'Hold to skip';
    this.container.hidden = false;
    this.container.style.setProperty('--lf-qol-p', String(p));
    this.container.setAttribute('aria-valuenow', String(Math.round(p * 100)));
    this.container.setAttribute('aria-label', text);
    this.label.textContent = text;
  }

  hide(): void {
    if (this.disposed) return;
    this.container.hidden = true;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.container.remove();
    releaseStyle();
  }
}
