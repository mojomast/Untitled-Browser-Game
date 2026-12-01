/// <reference types="vite/client" />

import {
  ACTIONS,
  PALETTES,
  TEXT_SCALE,
  defaultSettings,
  keyLabel,
  parseSettings,
  rebind,
  resetBinds,
  serializeSettings,
} from './settings.ts';
import type { Action, GlyphScheme, Palette, Settings, TextSize } from './settings.ts';

type TabId = 'audio' | 'controls' | 'display' | 'accessibility';
type VolumeKey = 'master' | 'music' | 'sfx';
type BooleanKey = 'shake' | 'damageNumbers' | 'questTracker' | 'reducedMotion' | 'holdToSkip';

type SettingsMenuOptions = {
  onChange: (settings: Settings) => void;
  onClose?: () => void;
  padLabels?: Record<string, string>;
};

const TABS: readonly { id: TabId; label: string }[] = [
  { id: 'audio', label: 'Audio' },
  { id: 'controls', label: 'Controls' },
  { id: 'display', label: 'Display' },
  { id: 'accessibility', label: 'Accessibility' },
];

const ACTION_LABELS: Record<Action, string> = {
  attack: 'Light attack',
  heavy: 'Heavy attack',
  dodge: 'Dodge / Phase Step',
  spin: 'Spin',
  javelin: 'Runic Javelin',
  swap: 'Swap weapon',
  riposte: 'Riposte',
  grapple: 'Grappling Hook',
  interact: 'Interact',
  map: 'Map',
  journal: 'Journal',
  confirm: 'Confirm',
  moveUp: 'Move up',
  moveDown: 'Move down',
  moveLeft: 'Move left',
  moveRight: 'Move right',
  restart: 'Restart run',
  grade: 'Cycle picture style',
  quality: 'Cycle quality',
  shake: 'Toggle soft shake',
  mute: 'Mute',
  pick1: 'Choose offer 1',
  pick2: 'Choose offer 2',
  pick3: 'Choose offer 3',
  pick4: 'Choose offer 4',
  menuUp: 'Menu up',
  menuDown: 'Menu down',
  menuLeft: 'Menu left',
  menuRight: 'Menu right',
  pause: 'Pause',
};

const PALETTE_NAMES: Record<Palette, string> = {
  default: 'Default',
  deuteranopia: 'Deuteranopia',
  protanopia: 'Protanopia',
  tritanopia: 'Tritanopia',
};

const PALETTE_SWATCHES = ['danger', 'ally', 'pickup', 'telegraph', 'quest'] as const;
const STYLE_ID = 'settingsui-style';
let styleUsers = 0;
let menuSequence = 0;

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function asset(name: string): string {
  return `${import.meta.env.BASE_URL}px/ui/${name}`;
}

function acquireStyle(): void {
  styleUsers += 1;
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .settingsui-overlay, .settingsui-overlay * { box-sizing: border-box; }
    .settingsui-overlay {
      position: fixed; inset: 0; z-index: 65; display: grid; place-items: center;
      padding: max(12px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right))
        max(12px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left));
      color: #f4e6c8; background: #090d16ed;
      font-family: system-ui, "Segoe UI", sans-serif; text-shadow: 0 1px 2px #090b10;
    }
    .settingsui-overlay[hidden] { display: none; }
    .settingsui-dialog {
      --settingsui-text-scale: 1;
      display: flex; flex-direction: column; width: min(900px, 97vw); max-height: 94vh;
      overflow: hidden; color: #f4e6c8; background: #141926; border: 2px solid #e2b15a;
      box-shadow: 0 18px 48px #000000aa; font-size: calc(16px * var(--settingsui-text-scale));
      animation: settingsui-in 150ms ease-out;
    }
    .settingsui-head {
      display: flex; align-items: center; justify-content: space-between; gap: 16px;
      padding: 14px 18px; background: #182032; border-bottom: 1px solid #3c4b68;
    }
    .settingsui-kicker { margin: 0 0 2px; color: #7ce8ff; font-size: 0.75em; letter-spacing: 0.14em; }
    .settingsui-title { margin: 0; color: #ffe4a0; font-size: 1.65em; line-height: 1.2; }
    .settingsui-close, .settingsui-tab, .settingsui-bind, .settingsui-reset, .settingsui-palette {
      font: inherit; color: #f4e6c8; text-shadow: inherit; cursor: pointer;
    }
    .settingsui-close, .settingsui-reset {
      min-height: 48px; padding: 9px 16px; background: #20283c; border: 1px solid #7e98c0;
    }
    .settingsui-close:hover, .settingsui-reset:hover, .settingsui-bind:hover { background: #2e3954; }
    .settingsui-tabs {
      display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 7px;
      padding: 10px 18px; background: #101622; border-bottom: 1px solid #3c4b68;
    }
    .settingsui-tab {
      min-height: 48px; padding: 8px 10px; border: 1px solid #6d82a4;
      background-color: #1c2436; background-image: url("${asset('tab_inactive.png')}");
      background-position: center; background-size: 100% 100%; background-repeat: no-repeat;
    }
    .settingsui-tab[aria-selected="true"] {
      color: #1a140c; border-color: #fff0be; font-weight: 800; text-shadow: none;
      background-color: #ffd978; background-image: url("${asset('tab_active.png')}");
    }
    .settingsui-panel-host { display: flex; flex: 1 1 auto; flex-direction: column; min-height: 0; overflow: hidden; }
    .settingsui-panel {
      display: flex; flex: 1 1 auto; flex-direction: column; gap: 10px; min-height: 0; padding: 16px 18px;
      overflow-y: auto; overscroll-behavior: contain; scrollbar-color: #7e98c0 #101622;
    }
    .settingsui-panel[hidden] { display: none; }
    .settingsui-section-title { margin: 3px 0 0; color: #ffe4a0; font-size: 1em; }
    .settingsui-copy { margin: 0; color: #c5d5e6; font-size: 0.82em; line-height: 1.45; }
    .settingsui-row {
      display: flex; align-items: center; flex-wrap: wrap; gap: 12px; min-height: 58px;
      padding: 7px 10px; background: #1a2132; border: 1px solid #3c4b68;
    }
    .settingsui-row-name { flex: 1 1 180px; color: #f4e6c8; }
    .settingsui-slider { flex: 2 1 240px; min-width: 150px; min-height: 44px; cursor: pointer; }
    .settingsui-slider {
      appearance: none; -webkit-appearance: none; background: transparent;
    }
    .settingsui-slider::-webkit-slider-runnable-track {
      height: 12px; border: 1px solid #7e98c0; background-color: #20283c;
      background-image: url("${asset('slider_track.png')}"); background-position: center;
      background-size: 100% 100%; background-repeat: no-repeat;
    }
    .settingsui-slider::-webkit-slider-thumb {
      appearance: none; -webkit-appearance: none; width: 26px; height: 26px; margin-top: -8px;
      border: 1px solid #fff0be; border-radius: 0; background-color: #ffd978;
      background-image: url("${asset('slider_knob.png')}"); background-position: center;
      background-size: contain; background-repeat: no-repeat; cursor: grab;
    }
    .settingsui-slider::-moz-range-track {
      height: 12px; border: 1px solid #7e98c0; background-color: #20283c;
      background-image: url("${asset('slider_track.png')}"); background-position: center;
      background-size: 100% 100%; background-repeat: no-repeat;
    }
    .settingsui-slider::-moz-range-thumb {
      width: 26px; height: 26px; border: 1px solid #fff0be; border-radius: 0;
      background-color: #ffd978; background-image: url("${asset('slider_knob.png')}");
      background-position: center; background-size: contain; background-repeat: no-repeat; cursor: grab;
    }
    .settingsui-volume { width: 52px; color: #ffe4a0; text-align: right; font-variant-numeric: tabular-nums; }
    .settingsui-bind-row {
      display: grid; grid-template-columns: minmax(160px, 1fr) minmax(170px, auto);
      align-items: center; gap: 12px; min-height: 58px; padding: 6px 10px;
      background: #1a2132; border: 1px solid #3c4b68;
    }
    .settingsui-bind-name { color: #f4e6c8; }
    .settingsui-pad-label { display: block; margin-top: 2px; color: #9fd0ff; font-size: 0.75em; }
    .settingsui-bind {
      min-width: 170px; min-height: 46px; padding: 8px 12px; color: #ffe4a0;
      background: #20283c; border: 1px solid #7e98c0; font-variant-numeric: tabular-nums;
    }
    .settingsui-bind.settingsui-capturing {
      color: #101622; background: #7ce8ff; border-color: #d4fbff; font-weight: 800; text-shadow: none;
    }
    .settingsui-reset { align-self: flex-start; margin-top: 4px; }
    .settingsui-check {
      display: flex; align-items: center; gap: 12px; min-height: 54px; padding: 8px 10px;
      color: #f4e6c8; background: #1a2132; border: 1px solid #3c4b68; cursor: pointer;
    }
    .settingsui-check input {
      flex: 0 0 30px; width: 30px; height: 30px; margin: 0; appearance: none; -webkit-appearance: none;
      border: 1px solid #7e98c0; background-color: #20283c;
      background-image: url("${asset('checkbox_off.png')}"); background-position: center;
      background-size: contain; background-repeat: no-repeat; cursor: pointer;
    }
    .settingsui-check input:checked {
      border-color: #fff0be; background-color: #ffd978;
      background-image: url("${asset('checkbox_on.png')}"); box-shadow: inset 0 0 0 5px #ffd978;
    }
    .settingsui-select {
      flex: 1 1 220px; min-height: 46px; padding: 8px 10px; color: #f4e6c8;
      background: #182032; border: 1px solid #7e98c0; cursor: pointer;
    }
    .settingsui-palette-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .settingsui-palette {
      display: flex; flex-direction: column; align-items: flex-start; gap: 8px; min-height: 82px;
      padding: 10px 12px; text-align: left; background: #1a2132; border: 2px solid #556a8c;
    }
    .settingsui-palette:hover { background: #232d45; border-color: #ffd978; }
    .settingsui-palette[aria-pressed="true"] { background: #243049; border-color: #7ce8ff; }
    .settingsui-swatches { display: flex; flex-wrap: wrap; gap: 5px; }
    .settingsui-swatch { width: 38px; height: 24px; border: 1px solid #f4e6c8aa; }
    .settingsui-status {
      min-height: 1.5em; margin: 0; padding: 8px 18px 0; color: #9af0ff;
      background: #0e131e; font-size: 0.84em; line-height: 1.4;
    }
    .settingsui-hint {
      margin: 0; padding: 8px 18px 11px; color: #d5deea; background: #0e131e;
      border-top: 1px solid #3c4b68; font-size: 0.75em; line-height: 1.4; text-align: center;
    }
    .settingsui-nav:focus-visible, .settingsui-nav.settingsui-focused {
      outline: 3px solid #7ce8ff; outline-offset: 3px;
    }
    .settingsui-check:focus-within { border-color: #7ce8ff; }
    @keyframes settingsui-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
    @media (max-width: 620px) {
      .settingsui-overlay { padding: 7px; }
      .settingsui-dialog { width: 100%; max-height: calc(100vh - 14px); }
      .settingsui-head { padding: 10px 12px; }
      .settingsui-title { font-size: 1.35em; }
      .settingsui-tabs { grid-template-columns: repeat(2, minmax(0, 1fr)); padding: 8px 10px; }
      .settingsui-panel { padding: 10px; }
      .settingsui-bind-row { grid-template-columns: 1fr; gap: 7px; }
      .settingsui-bind { width: 100%; min-width: 0; }
      .settingsui-palette-grid { grid-template-columns: 1fr; }
      .settingsui-swatch { flex: 1; min-width: 30px; }
    }
    @media (prefers-reduced-motion: reduce) {
      .settingsui-overlay, .settingsui-overlay *, .settingsui-overlay *::before, .settingsui-overlay *::after {
        animation: none !important; transition: none !important; scroll-behavior: auto !important;
      }
    }
    .settingsui-reduced-motion, .settingsui-reduced-motion *, .settingsui-reduced-motion *::before,
    .settingsui-reduced-motion *::after {
      animation: none !important; transition: none !important; scroll-behavior: auto !important;
    }
  `;
  document.head.append(style);
}

function releaseStyle(): void {
  styleUsers = Math.max(0, styleUsers - 1);
  if (styleUsers === 0) document.getElementById(STYLE_ID)?.remove();
}

/**
 * Self-contained settings modal. The host owns persistence and gamepad polling:
 * call nav(), press(), and back() from its existing menu-input path.
 */
export class SettingsMenu {
  private readonly onChange: (settings: Settings) => void;
  private readonly onClose: (() => void) | undefined;
  private readonly overlay: HTMLDivElement;
  private readonly dialog: HTMLElement;
  private readonly closeButton: HTMLButtonElement;
  private readonly status: HTMLParagraphElement;
  private readonly glyphSelect: HTMLSelectElement;
  private readonly textSizeSelect: HTMLSelectElement;
  private readonly tabs = new Map<TabId, HTMLButtonElement>();
  private readonly panels = new Map<TabId, HTMLElement>();
  private readonly volumeInputs = new Map<VolumeKey, HTMLInputElement>();
  private readonly volumeOutputs = new Map<VolumeKey, HTMLOutputElement>();
  private readonly toggleInputs = new Map<BooleanKey, HTMLInputElement>();
  private readonly bindButtons = new Map<Action, HTMLButtonElement>();
  private readonly paletteButtons = new Map<Palette, HTMLButtonElement>();
  private readonly onKeyDown: (event: KeyboardEvent) => void;

  private settings = defaultSettings();
  private activeTab: TabId = 'audio';
  private capturing: Action | null = null;
  private openFlag = false;
  private disposed = false;
  private previousFocus: HTMLElement | null = null;

  constructor(opts: SettingsMenuOptions) {
    this.onChange = opts.onChange;
    this.onClose = opts.onClose;
    acquireStyle();

    const idPrefix = `settingsui-menu-${++menuSequence}`;
    this.overlay = element('div', 'settingsui-overlay');
    this.overlay.hidden = true;
    this.overlay.setAttribute('aria-hidden', 'true');
    this.dialog = element('section', 'settingsui-dialog');
    this.dialog.setAttribute('role', 'dialog');
    this.dialog.setAttribute('aria-modal', 'true');
    this.dialog.setAttribute('aria-labelledby', `${idPrefix}-title`);

    const head = element('header', 'settingsui-head');
    const heading = element('div', 'settingsui-heading');
    heading.append(
      element('p', 'settingsui-kicker', 'Paused'),
      element('h2', 'settingsui-title', 'Settings'),
    );
    heading.lastElementChild!.id = `${idPrefix}-title`;
    this.closeButton = element('button', 'settingsui-close settingsui-nav', 'Close');
    this.closeButton.type = 'button';
    this.closeButton.addEventListener('click', () => this.close());
    head.append(heading, this.closeButton);

    const tabList = element('div', 'settingsui-tabs');
    tabList.setAttribute('role', 'tablist');
    tabList.setAttribute('aria-label', 'Settings sections');
    const panelHost = element('div', 'settingsui-panel-host');
    for (const tab of TABS) {
      const button = element('button', 'settingsui-tab settingsui-nav', tab.label);
      button.type = 'button';
      button.id = `${idPrefix}-tab-${tab.id}`;
      button.setAttribute('role', 'tab');
      button.setAttribute('aria-controls', `${idPrefix}-panel-${tab.id}`);
      button.setAttribute('aria-selected', tab.id === this.activeTab ? 'true' : 'false');
      button.tabIndex = tab.id === this.activeTab ? 0 : -1;
      button.addEventListener('click', () => this.activateTab(tab.id));
      this.tabs.set(tab.id, button);
      tabList.append(button);

      const panel = element('section', 'settingsui-panel');
      panel.id = `${idPrefix}-panel-${tab.id}`;
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', button.id);
      panel.hidden = tab.id !== this.activeTab;
      this.panels.set(tab.id, panel);
      panelHost.append(panel);
    }

    this.buildAudioPanel(this.panels.get('audio')!);
    this.buildControlsPanel(this.panels.get('controls')!, opts.padLabels);
    this.buildDisplayPanel(this.panels.get('display')!);
    this.glyphSelect = this.makeSelect(
      'Glyph scheme',
      [
        ['auto', 'Automatic'],
        ['keyboard', 'Keyboard'],
        ['xbox', 'Xbox'],
        ['playstation', 'PlayStation'],
      ],
      (value) => this.patch({ glyphs: value as GlyphScheme }),
    );
    this.addSelectRow(this.panels.get('display')!, 'Prompt glyphs', this.glyphSelect);

    this.buildAccessibilityPanel(this.panels.get('accessibility')!);
    this.textSizeSelect = this.makeSelect(
      'Text size',
      [
        ['small', 'Small'],
        ['normal', 'Normal'],
        ['large', 'Large'],
        ['xl', 'Extra large'],
      ],
      (value) => this.patch({ textSize: value as TextSize }),
    );
    this.addSelectRow(this.panels.get('accessibility')!, 'Text size', this.textSizeSelect);
    this.addToggle(this.panels.get('accessibility')!, 'reducedMotion', 'Reduced motion');
    this.addToggle(this.panels.get('accessibility')!, 'holdToSkip', 'Hold to skip cutscenes');

    this.status = element('p', 'settingsui-status');
    this.status.setAttribute('role', 'status');
    this.status.setAttribute('aria-live', 'polite');
    const navigate = opts.padLabels?.navigate ?? 'Arrows / left stick';
    const confirm = opts.padLabels?.confirm ?? 'Enter / A';
    const back = opts.padLabels?.back ?? 'Esc / B';
    const hint = element(
      'p',
      'settingsui-hint',
      `${navigate} to move · ${confirm} to change · ${back} to go back · Mouse and touch supported`,
    );
    this.dialog.append(head, tabList, panelHost, this.status, hint);
    this.overlay.append(this.dialog);

    this.onKeyDown = (event: KeyboardEvent): void => {
      if (!this.openFlag) return;
      event.stopPropagation();
      if (this.capturing) {
        this.captureKey(event);
        return;
      }
      if (event.code === 'Escape') {
        event.preventDefault();
        this.back();
        return;
      }
      const directions: Record<string, [number, number]> = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
      };
      const direction = directions[event.code];
      if (direction) {
        event.preventDefault();
        this.nav(direction[0], direction[1]);
        return;
      }
      if (event.code === 'Tab') this.trapTabFocus(event);
    };
    this.overlay.addEventListener('keydown', this.onKeyDown);
    document.body.append(this.overlay);
    this.render();
  }

  /** Opens with a validated deep copy; later edits never mutate the caller's object. */
  open(settings: Settings): void {
    if (this.disposed) return;
    const wasOpen = this.openFlag;
    if (!wasOpen) {
      this.previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      this.activeTab = 'audio';
    }
    this.capturing = null;
    this.settings = parseSettings(serializeSettings(settings));
    this.openFlag = true;
    this.overlay.hidden = false;
    this.overlay.setAttribute('aria-hidden', 'false');
    this.status.textContent = '';
    this.activateTab(this.activeTab);
    this.render();
    if (!wasOpen) {
      const first = this.tabs.get(this.activeTab);
      if (first) this.focusElement(first);
    }
  }

  close(): void {
    if (!this.openFlag || this.disposed) return;
    this.capturing = null;
    this.openFlag = false;
    this.overlay.hidden = true;
    this.overlay.setAttribute('aria-hidden', 'true');
    if (this.previousFocus?.isConnected) this.previousFocus.focus();
    this.previousFocus = null;
    this.onClose?.();
  }

  isOpen(): boolean {
    return this.openFlag;
  }

  /** Spatial menu navigation for the host's d-pad, stick, or keyboard bindings. */
  nav(dx: number, dy: number): void {
    if (!this.openFlag || this.disposed || this.capturing) return;
    const horizontal = Math.abs(dx) >= Math.abs(dy) ? Math.sign(dx) : 0;
    const vertical = Math.abs(dy) > Math.abs(dx) ? Math.sign(dy) : 0;
    if (horizontal === 0 && vertical === 0) return;
    const items = this.navItems();
    if (items.length === 0) return;
    const active = document.activeElement;
    const current = active instanceof HTMLElement && items.includes(active) ? active : null;
    if (!current) {
      this.focusElement(items[0]!);
      return;
    }

    if (current === this.tabs.get(this.activeTab)) {
      if (horizontal !== 0) {
        const index = TABS.findIndex((tab) => tab.id === this.activeTab);
        const next = (index + horizontal + TABS.length) % TABS.length;
        this.activateTab(TABS[next]!.id, true);
      } else if (vertical > 0) {
        const first = this.panels.get(this.activeTab)?.querySelector<HTMLElement>('.settingsui-nav');
        if (first) this.focusElement(first);
      } else {
        this.focusElement(this.closeButton);
      }
      return;
    }
    if (current === this.closeButton && vertical !== 0) {
      const tab = this.tabs.get(this.activeTab);
      if (tab) this.focusElement(tab);
      return;
    }
    if (horizontal !== 0 && current instanceof HTMLInputElement && current.type === 'range') {
      this.adjustRange(current, horizontal);
      return;
    }
    if (horizontal !== 0 && current instanceof HTMLSelectElement) {
      this.cycleSelect(current, horizontal);
      return;
    }

    const from = current.getBoundingClientRect();
    let best: HTMLElement | null = null;
    let bestScore = Infinity;
    for (const candidate of items) {
      if (candidate === current) continue;
      const box = candidate.getBoundingClientRect();
      const cx = box.left + box.width / 2 - (from.left + from.width / 2);
      const cy = box.top + box.height / 2 - (from.top + from.height / 2);
      const along = horizontal !== 0 ? cx * horizontal : cy * vertical;
      if (along <= 4) continue;
      const lateral = horizontal !== 0 ? Math.abs(cy) : Math.abs(cx);
      const score = along + lateral * 2.5;
      if (score < bestScore) {
        best = candidate;
        bestScore = score;
      }
    }
    if (best) {
      this.focusElement(best);
      return;
    }
    const direction = horizontal || vertical;
    const index = items.indexOf(current);
    this.focusElement(items[(index + direction + items.length) % items.length]!);
  }

  /** Activates the focused control, or cycles a select for a gamepad confirm. */
  press(): void {
    if (!this.openFlag || this.disposed || this.capturing) return;
    const items = this.navItems();
    const active = document.activeElement;
    if (!(active instanceof HTMLElement) || !items.includes(active)) {
      if (items[0]) this.focusElement(items[0]);
      return;
    }
    if (active instanceof HTMLSelectElement) {
      this.cycleSelect(active, 1);
      return;
    }
    if (active instanceof HTMLButtonElement || active instanceof HTMLInputElement) {
      if (!(active instanceof HTMLInputElement) || active.type !== 'range') active.click();
    }
  }

  /** Escape first leaves key capture; a second cancel closes the menu. */
  back(): void {
    if (!this.openFlag || this.disposed) return;
    if (this.capturing) this.cancelCapture();
    else this.close();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.openFlag = false;
    this.capturing = null;
    this.overlay.removeEventListener('keydown', this.onKeyDown);
    this.overlay.remove();
    if (this.previousFocus?.isConnected) this.previousFocus.focus();
    this.previousFocus = null;
    releaseStyle();
  }

  private buildAudioPanel(panel: HTMLElement): void {
    const entries: readonly [VolumeKey, string][] = [
      ['master', 'Master volume'],
      ['music', 'Music volume'],
      ['sfx', 'Effects volume'],
    ];
    for (const [key, label] of entries) {
      const row = element('label', 'settingsui-row');
      row.append(element('span', 'settingsui-row-name', label));
      const input = element('input', 'settingsui-slider settingsui-nav');
      input.type = 'range';
      input.min = '0';
      input.max = '100';
      input.step = '1';
      input.setAttribute('aria-label', label);
      const output = element('output', 'settingsui-volume');
      input.addEventListener('input', () => {
        const percent = Number(input.value);
        output.value = `${percent}%`;
        const patch: Partial<Settings> = {};
        patch[key] = percent / 100;
        this.patch(patch);
      });
      this.volumeInputs.set(key, input);
      this.volumeOutputs.set(key, output);
      row.append(input, output);
      panel.append(row);
    }
  }

  private buildControlsPanel(panel: HTMLElement, padLabels: Record<string, string> | undefined): void {
    panel.append(element(
      'p',
      'settingsui-copy',
      'Choose a binding, then press a key. Escape cancels; Pause always stays on Escape.',
    ));
    for (const action of ACTIONS) {
      const row = element('div', 'settingsui-bind-row');
      const name = element('span', 'settingsui-bind-name', ACTION_LABELS[action]);
      const padLabel = padLabels?.[action];
      if (padLabel) name.append(element('span', 'settingsui-pad-label', `Pad: ${padLabel}`));
      const button = element('button', 'settingsui-bind settingsui-nav');
      button.type = 'button';
      button.addEventListener('click', () => this.beginCapture(action));
      this.bindButtons.set(action, button);
      row.append(name, button);
      panel.append(row);
    }
    const reset = element('button', 'settingsui-reset settingsui-nav', 'Reset to defaults');
    reset.type = 'button';
    reset.addEventListener('click', () => {
      this.capturing = null;
      this.settings = resetBinds(this.settings);
      this.renderBinds();
      this.status.textContent = 'Bindings reset to defaults.';
      this.onChange(this.settings);
    });
    panel.append(reset);
  }

  private buildDisplayPanel(panel: HTMLElement): void {
    this.addToggle(panel, 'shake', 'Screen shake');
    this.addToggle(panel, 'damageNumbers', 'Damage numbers');
    this.addToggle(panel, 'questTracker', 'Quest tracker');
  }

  private buildAccessibilityPanel(panel: HTMLElement): void {
    panel.append(element('h3', 'settingsui-section-title', 'Colour palette'));
    panel.append(element('p', 'settingsui-copy', 'Swatch order: danger, ally, pickup, telegraph, quest.'));
    const grid = element('div', 'settingsui-palette-grid');
    grid.setAttribute('role', 'group');
    grid.setAttribute('aria-label', 'Colour palette');
    for (const palette of Object.keys(PALETTES) as Palette[]) {
      const button = element('button', 'settingsui-palette settingsui-nav');
      button.type = 'button';
      button.setAttribute('aria-pressed', 'false');
      button.append(element('span', 'settingsui-palette-name', PALETTE_NAMES[palette]));
      const swatches = element('span', 'settingsui-swatches');
      swatches.setAttribute('aria-hidden', 'true');
      for (const key of PALETTE_SWATCHES) {
        const swatch = element('span', 'settingsui-swatch');
        swatch.style.backgroundColor = PALETTES[palette][key];
        swatch.title = `${key}: ${PALETTES[palette][key]}`;
        swatches.append(swatch);
      }
      button.append(swatches);
      button.setAttribute(
        'aria-label',
        `${PALETTE_NAMES[palette]} palette: ${PALETTE_SWATCHES.map((key) => `${key} ${PALETTES[palette][key]}`).join(', ')}`,
      );
      button.addEventListener('click', () => this.patch({ palette }));
      this.paletteButtons.set(palette, button);
      grid.append(button);
    }
    panel.append(grid);
  }

  private addToggle(panel: HTMLElement, key: BooleanKey, text: string): void {
    const label = element('label', 'settingsui-check');
    const input = element('input', 'settingsui-nav');
    input.type = 'checkbox';
    input.addEventListener('change', () => {
      const patch: Partial<Settings> = {};
      patch[key] = input.checked;
      this.patch(patch);
    });
    this.toggleInputs.set(key, input);
    label.append(input, element('span', 'settingsui-check-label', text));
    panel.append(label);
  }

  private makeSelect(
    label: string,
    options: readonly (readonly [string, string])[],
    onChange: (value: string) => void,
  ): HTMLSelectElement {
    const select = element('select', 'settingsui-select settingsui-nav');
    select.setAttribute('aria-label', label);
    for (const [value, text] of options) {
      const option = element('option', 'settingsui-option', text);
      option.value = value;
      select.append(option);
    }
    select.addEventListener('change', () => onChange(select.value));
    return select;
  }

  private addSelectRow(panel: HTMLElement, label: string, select: HTMLSelectElement): void {
    const row = element('label', 'settingsui-row');
    row.append(element('span', 'settingsui-row-name', label), select);
    panel.append(row);
  }

  private patch(patch: Partial<Settings>): void {
    if (this.disposed) return;
    this.settings = { ...this.settings, ...patch };
    this.syncChrome();
    this.onChange(this.settings);
  }

  private render(): void {
    for (const [key, input] of this.volumeInputs) {
      const percent = Math.round(this.settings[key] * 100);
      input.value = String(percent);
      this.volumeOutputs.get(key)!.value = `${percent}%`;
    }
    for (const [key, input] of this.toggleInputs) input.checked = this.settings[key];
    this.glyphSelect.value = this.settings.glyphs;
    this.textSizeSelect.value = this.settings.textSize;
    this.renderBinds();
    this.syncChrome();
  }

  private syncChrome(): void {
    this.dialog.style.setProperty('--settingsui-text-scale', String(TEXT_SCALE[this.settings.textSize]));
    this.overlay.classList.toggle('settingsui-reduced-motion', this.settings.reducedMotion);
    for (const [palette, button] of this.paletteButtons) {
      button.setAttribute('aria-pressed', palette === this.settings.palette ? 'true' : 'false');
    }
  }

  private renderBinds(): void {
    for (const [action, button] of this.bindButtons) {
      const capturing = this.capturing === action;
      const labels = this.settings.binds[action].map(keyLabel).join(' / ');
      button.textContent = capturing ? 'Press a key…' : action === 'pause' ? `${labels} · reserved` : labels;
      button.classList.toggle('settingsui-capturing', capturing);
      button.setAttribute('aria-pressed', capturing ? 'true' : 'false');
      button.setAttribute(
        'aria-label',
        action === 'pause'
          ? 'Pause is reserved to Escape'
          : capturing
            ? `Press a key for ${ACTION_LABELS[action]}. Escape cancels.`
            : `Rebind ${ACTION_LABELS[action]}; current ${labels}`,
      );
    }
  }

  private beginCapture(action: Action): void {
    if (action === 'pause') {
      this.status.textContent = 'Pause is reserved to Escape.';
      return;
    }
    this.capturing = action;
    this.renderBinds();
    this.status.textContent = `Press a key for ${ACTION_LABELS[action]}. Escape cancels.`;
    this.bindButtons.get(action)?.focus();
  }

  private cancelCapture(announce = true): void {
    if (!this.capturing) return;
    this.capturing = null;
    this.renderBinds();
    if (announce) this.status.textContent = 'Rebinding cancelled.';
  }

  private captureKey(event: KeyboardEvent): void {
    event.preventDefault();
    if (event.code === 'Escape') {
      this.cancelCapture();
      return;
    }
    if (event.repeat || !this.capturing) return;
    const action = this.capturing;
    const oldPrimary = this.settings.binds[action][0] ?? '';
    const result = rebind(this.settings, action, event.code);
    if (!result.ok) {
      this.status.textContent = 'That key cannot be used. Press another key.';
      return;
    }
    this.capturing = null;
    this.settings = result.settings;
    this.renderBinds();
    this.status.textContent = result.conflict
      ? `${ACTION_LABELS[action]} now uses ${keyLabel(event.code)}. Swapped with ${ACTION_LABELS[result.conflict]}, which now uses ${keyLabel(oldPrimary)}.`
      : `${ACTION_LABELS[action]} now uses ${keyLabel(event.code)}.`;
    this.onChange(this.settings);
  }

  private activateTab(id: TabId, focus = false): void {
    if (this.capturing) this.cancelCapture(false);
    this.activeTab = id;
    for (const tab of TABS) {
      const selected = tab.id === id;
      const button = this.tabs.get(tab.id)!;
      button.setAttribute('aria-selected', selected ? 'true' : 'false');
      button.tabIndex = selected ? 0 : -1;
      this.panels.get(tab.id)!.hidden = !selected;
    }
    this.overlay.querySelectorAll('.settingsui-focused').forEach((node) => node.classList.remove('settingsui-focused'));
    if (focus) {
      const button = this.tabs.get(id);
      if (button) this.focusElement(button);
    }
  }

  private navItems(): HTMLElement[] {
    return [...this.overlay.querySelectorAll<HTMLElement>('.settingsui-nav')].filter((node) => {
      if (node.tabIndex < 0 || node.closest('[hidden]')) return false;
      if (node instanceof HTMLButtonElement || node instanceof HTMLInputElement || node instanceof HTMLSelectElement) {
        return !node.disabled;
      }
      return true;
    });
  }

  private focusElement(node: HTMLElement): void {
    this.overlay.querySelectorAll('.settingsui-focused').forEach((item) => item.classList.remove('settingsui-focused'));
    node.classList.add('settingsui-focused');
    node.focus({ preventScroll: true });
    node.scrollIntoView({ block: 'nearest' });
  }

  private adjustRange(input: HTMLInputElement, direction: number): void {
    if (direction > 0) input.stepUp();
    else input.stepDown();
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  private cycleSelect(select: HTMLSelectElement, direction: number): void {
    if (select.options.length === 0) return;
    select.selectedIndex = (select.selectedIndex + direction + select.options.length) % select.options.length;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }

  private trapTabFocus(event: KeyboardEvent): void {
    const items = this.navItems();
    if (items.length === 0) {
      event.preventDefault();
      return;
    }
    const first = items[0]!;
    const last = items[items.length - 1]!;
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !this.overlay.contains(active))) {
      event.preventDefault();
      this.focusElement(last);
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      this.focusElement(first);
    }
  }
}
