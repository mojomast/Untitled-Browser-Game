/**
 * DOM shell for the quality-of-life systems in `qol.ts`.
 *
 * Everything here is pooled and appended to the DOM by the owning module; the
 * game only calls `show()`, `render()`, `set()` and `hide()`. No global keys are
 * bound and no game modules are imported, so a later pass can wire this in
 * without touching the HUD. Colours and the font stack mirror `index.html`.
 */

import type { DamageItem } from './qol.ts';

export type DamagePalette = {
  hit: string;
  crit: string;
  heal: string;
  player: string;
};

export type ProjectedPoint = { x: number; y: number; visible: boolean };
export type Projector = (x: number, y: number, z: number) => ProjectedPoint;

const STYLE_ID = 'pk-qolui-style';
const SAVE_VISIBLE_MS = 1500;

const DEFAULT_PALETTE: DamagePalette = {
  hit: '#fff4da',
  crit: '#ffe04a',
  heal: '#6affb0',
  player: '#ff5a52',
};

const STYLE_TEXT = `
.pk-qol-save {
  position: fixed; right: max(12px, env(safe-area-inset-right)); bottom: max(12px, env(safe-area-inset-bottom));
  z-index: 55; display: flex; align-items: center; gap: 7px; padding: 5px 11px;
  color: #f4e6c8; background: #141926ee; border: 1px solid #e2b15a; border-radius: 4px;
  font: 700 12px/1.2 system-ui, "Segoe UI", sans-serif; letter-spacing: 0.06em;
  opacity: 0; transform: translateY(4px); transition: opacity 180ms ease, transform 180ms ease;
  pointer-events: none;
}
.pk-qol-save[data-visible="true"] { opacity: 1; transform: none; }
.pk-qol-save-icon { color: #ffd978; animation: pk-qol-spin 900ms linear infinite; }
@keyframes pk-qol-spin { to { transform: rotate(360deg); } }

.pk-qol-layer {
  position: fixed; inset: 0; z-index: 45; overflow: hidden; pointer-events: none;
  font-family: system-ui, "Segoe UI", sans-serif;
}
.pk-qol-dmg {
  position: absolute; left: 0; top: 0; display: none; white-space: nowrap;
  font-weight: 800; font-variant-numeric: tabular-nums; line-height: 1;
  text-shadow: 0 1px 3px #000a, 0 0 8px #000c;
  transform-origin: 50% 50%; will-change: transform, opacity;
}

.pk-qol-hold {
  position: fixed; left: 50%; bottom: max(11%, env(safe-area-inset-bottom));
  z-index: 55; display: flex; flex-direction: column; align-items: center; gap: 9px;
  padding: 10px 16px; color: #f4e6c8; background: #141926e6; border: 1px solid #e2b15a;
  border-radius: 6px; box-shadow: 0 8px 24px #0008; transform: translateX(-50%);
}
.pk-qol-hold[hidden] { display: none; }
.pk-qol-hold-ring {
  width: 54px; height: 54px; border-radius: 50%; display: grid; place-items: center;
  background: conic-gradient(#7ce8ff var(--pk-qol-progress, 0deg), #2a3448 0);
}
.pk-qol-hold-ring::after { content: ""; width: 40px; height: 40px; border-radius: 50%; background: #141926; }
.pk-qol-hold-label {
  font: 700 12px/1.2 system-ui, "Segoe UI", sans-serif; letter-spacing: 0.08em;
  animation: pk-qol-pulse 1200ms ease-in-out infinite;
}
@keyframes pk-qol-pulse { 50% { opacity: 0.55; } }

@media (prefers-reduced-motion: reduce) {
  .pk-qol-save, .pk-qol-save-icon, .pk-qol-hold-label {
    animation: none !important; transition: none !important;
  }
}
`;

let styleElement: HTMLStyleElement | null = null;
let styleUsers = 0;

function acquireStyle(): void {
  styleUsers += 1;
  if (styleElement) return;
  const existing = document.getElementById(STYLE_ID);
  if (existing instanceof HTMLStyleElement) {
    styleElement = existing;
    return;
  }
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = STYLE_TEXT;
  document.head.appendChild(style);
  styleElement = style;
}

function releaseStyle(): void {
  styleUsers = Math.max(0, styleUsers - 1);
  if (styleUsers === 0 && styleElement) {
    styleElement.remove();
    styleElement = null;
  }
}

function formatValue(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

/**
 * Small corner confirmation for autosaves. `show()` restarts a ~1.5 s timer and
 * re-announces "Saved" through an aria-live polite status region.
 */
export class SaveIndicator {
  private root: HTMLDivElement;
  private text: HTMLSpanElement;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(parent: HTMLElement = document.body) {
    acquireStyle();
    this.root = document.createElement('div');
    this.root.className = 'pk-qol-save';
    this.root.dataset.visible = 'false';
    this.root.setAttribute('role', 'status');
    this.root.setAttribute('aria-live', 'polite');

    const icon = document.createElement('span');
    icon.className = 'pk-qol-save-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = '✒';

    this.text = document.createElement('span');
    this.text.className = 'pk-qol-save-text';

    this.root.append(icon, this.text);
    parent.appendChild(this.root);
  }

  show(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.text.textContent = 'Saved';
    this.root.dataset.visible = 'true';
    this.timer = setTimeout(() => {
      this.root.dataset.visible = 'false';
      this.text.textContent = '';
      this.timer = null;
    }, SAVE_VISIBLE_MS);
  }

  dispose(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.root.remove();
    releaseStyle();
  }
}

/**
 * Pooled floating damage text. The game passes `DamageNumbers.items()` and a
 * projector that turns world coordinates into viewport pixels. Spans are reused
 * so a busy fight never allocates DOM.
 */
export class DamageLayer {
  private root: HTMLDivElement;
  private readonly pool: HTMLSpanElement[] = [];

  constructor(parent: HTMLElement = document.body) {
    acquireStyle();
    this.root = document.createElement('div');
    this.root.className = 'pk-qol-layer';
    this.root.setAttribute('aria-hidden', 'true');
    parent.appendChild(this.root);
  }

  render(items: readonly DamageItem[], project: Projector, palette: DamagePalette = DEFAULT_PALETTE): void {
    let used = 0;
    for (const item of items) {
      const point = project(item.x, item.y, item.z);
      if (!point.visible) continue;

      let span = this.pool[used];
      if (!span) {
        span = document.createElement('span');
        span.className = 'pk-qol-dmg';
        this.root.appendChild(span);
        this.pool.push(span);
      }
      used += 1;

      const crit = item.kind === 'crit';
      const size = crit ? 24 : item.kind === 'player' ? 18 : 16;
      const life = item.life > 0 ? item.life : 1;
      const fade = 1 - Math.min(1, Math.max(0, item.age / life));

      span.textContent = formatValue(item.value);
      span.style.display = 'block';
      span.style.color = palette[item.kind];
      span.style.fontSize = `${size}px`;
      span.style.opacity = String(0.35 + 0.65 * fade);
      span.style.transform = `translate3d(${point.x}px, ${point.y}px, 0) translate(-50%, -50%)`;
    }

    for (let i = used; i < this.pool.length; i++) {
      const span = this.pool[i];
      if (span) span.style.display = 'none';
    }
  }

  dispose(): void {
    this.pool.length = 0;
    this.root.remove();
    releaseStyle();
  }
}

/**
 * Ring + label used for "Hold to skip". `set()` shows it at a 0..1 progress;
 * the ring is a conic gradient driven by a CSS custom property, so updating is
 * cheap and needs no per-frame DOM rebuild.
 */
export class HoldRing {
  private root: HTMLDivElement;
  private label: HTMLSpanElement;

  constructor(parent: HTMLElement = document.body) {
    acquireStyle();
    this.root = document.createElement('div');
    this.root.className = 'pk-qol-hold';
    this.root.hidden = true;
    this.root.setAttribute('role', 'progressbar');
    this.root.setAttribute('aria-label', 'Hold to skip');
    this.root.setAttribute('aria-valuemin', '0');
    this.root.setAttribute('aria-valuemax', '100');
    this.root.setAttribute('aria-valuenow', '0');

    const ring = document.createElement('div');
    ring.className = 'pk-qol-hold-ring';
    ring.setAttribute('aria-hidden', 'true');

    this.label = document.createElement('span');
    this.label.className = 'pk-qol-hold-label';
    this.label.textContent = 'Hold to skip';

    this.root.append(ring, this.label);
    parent.appendChild(this.root);
  }

  set(progress: number, label = 'Hold to skip'): void {
    const value = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0;
    this.root.hidden = false;
    this.root.style.setProperty('--pk-qol-progress', `${value * 360}deg`);
    this.root.setAttribute('aria-valuenow', String(Math.round(value * 100)));
    this.label.textContent = label;
  }

  hide(): void {
    this.root.hidden = true;
    this.root.setAttribute('aria-valuenow', '0');
  }

  dispose(): void {
    this.root.remove();
    releaseStyle();
  }
}
