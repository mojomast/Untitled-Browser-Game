/// <reference types="vite/client" />

import {
  ACTIONS,
  PALETTES,
  TEXT_SCALE,
  defaultSettings,
  keyLabel,
  rebind,
  resetBinds,
  type Action,
  type GlyphScheme,
  type Palette,
  type Settings,
  type TextSize,
} from './settings';

export type SettingsMenuOptions = {
  onChange: (settings: Settings) => void;
  onClose?: () => void;
  padLabels?: Record<string, string>;
};

type TabId = 'audio' | 'controls' | 'display' | 'accessibility';
type VolumeSetting = 'master' | 'music' | 'sfx';
type BooleanSetting = 'shake' | 'damageNumbers' | 'questTracker' | 'reducedMotion' | 'holdToSkip';
type BindRow = { button: HTMLButtonElement; keys: HTMLSpanElement };

const STYLE_ID = 'settingsui-style';
const TAB_ORDER: readonly TabId[] = ['audio', 'controls', 'display', 'accessibility'];
const TAB_LABELS: Record<TabId, string> = {
  audio: 'Audio',
  controls: 'Controls',
  display: 'Display',
  accessibility: 'Accessibility',
};
const ACTION_LABELS: Record<Action, string> = {
  moveUp: 'Move up',
  moveDown: 'Move down',
  moveLeft: 'Move left',
  moveRight: 'Move right',
  attack: 'Light attack',
  heavy: 'Heavy attack',
  dodge: 'Dodge',
  block: 'Block / parry',
  pounce: 'Foxfire Pounce',
  burrow: 'Burrow',
  sight: 'Foxfire Sight',
  glide: 'Glide',
  interact: 'Interact',
  map: 'Map',
  journal: 'Journal',
  questTracker: 'Compact quest tracker',
  questPing: 'Ping quest',
  restart: 'Restart run',
  shake: 'Toggle screen shake',
  mood: 'Cycle atmosphere',
  pause: 'Pause',
};
const PALETTE_LABELS: Record<Palette, string> = {
  default: 'Default',
  deuteranopia: 'Deuteranopia',
  protanopia: 'Protanopia',
  tritanopia: 'Tritanopia',
};
const SWATCH_KEYS = ['danger', 'ally', 'pickup', 'telegraph', 'quest'] as const;

const CSS = `
.settingsui-backdrop {
  --settingsui-text-scale: 1;
  position: fixed;
  inset: 0;
  z-index: 48;
  display: grid;
  place-items: center;
  box-sizing: border-box;
  padding: 16px;
  background: rgba(39, 32, 51, 0.76);
  color: #272033;
  font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;
  font-size: calc(16px * var(--settingsui-text-scale));
}
.settingsui-backdrop[hidden], .settingsui-tab-panel[hidden] { display: none !important; }
.settingsui-panel {
  display: flex;
  width: min(940px, 100%);
  max-height: calc(100dvh - 32px);
  min-height: 0;
  flex-direction: column;
  box-sizing: border-box;
  padding: 20px;
  border: 2px solid #272033;
  border-radius: 20px;
  background: #fff8ee;
  box-shadow: 0 22px 60px rgba(30, 22, 42, 0.42);
  animation: settingsui-enter 160ms ease-out;
}
.settingsui-heading-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}
.settingsui-kicker {
  margin: 0 0 4px;
  color: #6a5e74;
  font-size: 0.78em;
  font-weight: 600;
}
.settingsui-title {
  margin: 0;
  color: #272033;
  font-family: Georgia, 'Iowan Old Style', Palatino, serif;
  font-size: 1.8em;
  font-weight: normal;
  line-height: 1.2;
}
.settingsui-close {
  min-width: 112px;
  min-height: 48px;
  padding: 10px 16px;
  border: 1px solid #6a5e74;
  border-radius: 999px;
  background: #ffffff;
  color: #272033;
  cursor: pointer;
  font: 600 0.88em/1.2 ui-sans-serif, system-ui, -apple-system, sans-serif;
}
.settingsui-close:hover { background: #f3e9dc; }
.settingsui-tabs {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  margin: 18px 0 12px;
}
.settingsui-tab {
  min-height: 50px;
  padding: 10px 12px;
  border: 2px solid #6a5e74;
  border-radius: 12px;
  background-color: #eee4d8;
  background-position: center;
  background-repeat: no-repeat;
  background-size: 100% 100%;
  color: #272033;
  cursor: pointer;
  font: 600 0.9em/1.2 ui-sans-serif, system-ui, -apple-system, sans-serif;
  text-shadow: 0 1px 0 #fff8ee;
}
.settingsui-tab.settingsui-active {
  border-color: #272033;
  background-color: #fff4d4;
  box-shadow: inset 0 -4px 0 #eab954;
}
.settingsui-tab-panel {
  min-height: 0;
  flex: 1;
  overflow: auto;
  box-sizing: border-box;
  padding: 4px 6px 8px 2px;
  scrollbar-color: #6a5e74 #eee4d8;
}
.settingsui-section-title {
  margin: 8px 0 6px;
  color: #272033;
  font-family: Georgia, 'Iowan Old Style', Palatino, serif;
  font-size: 1.22em;
  font-weight: normal;
}
.settingsui-description, .settingsui-help, .settingsui-status {
  color: #554961;
  font-size: 0.82em;
  line-height: 1.45;
}
.settingsui-description { margin: 0 0 14px; }
.settingsui-help { margin: 12px 0 0; text-align: center; }
.settingsui-status {
  min-height: 1.5em;
  margin: 10px 4px 0;
  color: #71354b;
  font-weight: 600;
}
.settingsui-slider-row, .settingsui-toggle-row, .settingsui-select-row {
  display: grid;
  min-height: 62px;
  align-items: center;
  gap: 12px;
  box-sizing: border-box;
  margin-bottom: 9px;
  padding: 9px 12px;
  border: 1px solid #c9bdce;
  border-radius: 12px;
  background: #fffcf7;
  color: #272033;
}
.settingsui-slider-row { grid-template-columns: minmax(130px, 0.7fr) minmax(180px, 1.5fr) 54px; }
.settingsui-toggle-row, .settingsui-select-row { grid-template-columns: minmax(0, 1fr) auto; }
.settingsui-toggle-row { cursor: pointer; }
.settingsui-control-label { font-size: 0.94em; font-weight: 600; }
.settingsui-slider {
  width: 100%;
  min-width: 0;
  height: 44px;
  margin: 0;
  appearance: none;
  background: transparent;
  cursor: pointer;
}
.settingsui-slider::-webkit-slider-runnable-track {
  height: 22px;
  border: 1px solid #6a5e74;
  border-radius: 999px;
  background-color: #dfd2c4;
  background-image: var(--settingsui-slider-track);
  background-position: center;
  background-repeat: repeat-x;
  background-size: auto 100%;
}
.settingsui-slider::-webkit-slider-thumb {
  width: 34px;
  height: 34px;
  margin-top: -7px;
  appearance: none;
  border: 2px solid #272033;
  border-radius: 50%;
  background-color: #eab954;
  background-image: var(--settingsui-slider-knob);
  background-position: center;
  background-repeat: no-repeat;
  background-size: contain;
}
.settingsui-slider::-moz-range-track {
  height: 22px;
  border: 1px solid #6a5e74;
  border-radius: 999px;
  background-color: #dfd2c4;
  background-image: var(--settingsui-slider-track);
  background-position: center;
  background-size: auto 100%;
}
.settingsui-slider::-moz-range-thumb {
  width: 32px;
  height: 32px;
  border: 2px solid #272033;
  border-radius: 50%;
  background-color: #eab954;
  background-image: var(--settingsui-slider-knob);
  background-position: center;
  background-repeat: no-repeat;
  background-size: contain;
}
.settingsui-output { font-size: 0.9em; font-weight: 700; text-align: right; }
.settingsui-checkbox {
  width: 44px;
  height: 44px;
  margin: 0;
  appearance: none;
  border: 2px solid #554961;
  border-radius: 9px;
  background-color: #ffffff;
  background-image: var(--settingsui-checkbox-off);
  background-position: center;
  background-repeat: no-repeat;
  background-size: contain;
  cursor: pointer;
}
.settingsui-checkbox:checked {
  border-color: #272033;
  background-color: #dff4e9;
  background-image: var(--settingsui-checkbox-on);
}
.settingsui-select {
  min-width: 190px;
  min-height: 44px;
  padding: 8px 34px 8px 10px;
  border: 1px solid #6a5e74;
  border-radius: 9px;
  background: #ffffff;
  color: #272033;
  cursor: pointer;
  font: 600 0.88em/1.2 ui-sans-serif, system-ui, -apple-system, sans-serif;
}
.settingsui-bindings { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.settingsui-bind-row {
  display: flex;
  min-width: 0;
  min-height: 58px;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 12px;
  border: 1px solid #c9bdce;
  border-radius: 12px;
  background: #fffcf7;
  color: #272033;
  cursor: pointer;
  text-align: left;
}
.settingsui-bind-row:hover:not(:disabled) { border-color: #272033; background: #ffffff; }
.settingsui-bind-row:disabled { color: #554961; cursor: default; opacity: 1; background: #eee7df; }
.settingsui-bind-row.settingsui-capturing { border-color: #9e2d40; background: #fff4d4; }
.settingsui-bind-name { min-width: 0; font-size: 0.88em; font-weight: 600; }
.settingsui-bind-keys { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 4px; font-size: 0.78em; }
.settingsui-bind-keys kbd {
  padding: 4px 7px;
  border: 1px solid #8b7d91;
  border-bottom-width: 2px;
  border-radius: 6px;
  background: #ffffff;
  color: #272033;
  font: 600 1em/1.1 ui-sans-serif, system-ui, -apple-system, sans-serif;
  white-space: nowrap;
}
.settingsui-reset {
  min-height: 48px;
  margin-top: 12px;
  padding: 10px 18px;
  border: 1px solid #6a5e74;
  border-radius: 999px;
  background: #ffffff;
  color: #272033;
  cursor: pointer;
  font: 600 0.9em/1.2 ui-sans-serif, system-ui, -apple-system, sans-serif;
}
.settingsui-reset:hover { background: #f3e9dc; }
.settingsui-palettes { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px; margin-bottom: 14px; }
.settingsui-palette {
  display: flex;
  min-height: 68px;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  border: 2px solid #c9bdce;
  border-radius: 12px;
  background: #fffcf7;
  color: #272033;
  cursor: pointer;
  font: 600 0.88em/1.25 ui-sans-serif, system-ui, -apple-system, sans-serif;
  text-align: left;
}
.settingsui-palette[aria-pressed='true'] { border-color: #272033; box-shadow: inset 0 0 0 2px #eab954; }
.settingsui-swatches { display: flex; gap: 4px; }
.settingsui-swatch {
  width: 24px;
  height: 24px;
  box-sizing: border-box;
  border: 1px solid #272033;
  border-radius: 50%;
}
.settingsui-close:focus-visible,
.settingsui-tab:focus-visible,
.settingsui-slider:focus-visible,
.settingsui-checkbox:focus-visible,
.settingsui-select:focus-visible,
.settingsui-bind-row:focus-visible,
.settingsui-reset:focus-visible,
.settingsui-palette:focus-visible,
.settingsui-pad-focus {
  outline: 3px solid #c4552a;
  outline-offset: 3px;
}
.settingsui-reduced-motion *, .settingsui-reduced-motion { animation: none !important; transition: none !important; }
@keyframes settingsui-enter {
  from { opacity: 0; transform: translateY(8px) scale(0.99); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
@media (max-width: 700px) {
  .settingsui-backdrop { padding: 8px; }
  .settingsui-panel { max-height: calc(100dvh - 16px); padding: 14px; }
  .settingsui-tabs { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .settingsui-bindings, .settingsui-palettes { grid-template-columns: 1fr; }
  .settingsui-slider-row { grid-template-columns: minmax(0, 1fr) 52px; }
  .settingsui-slider-row .settingsui-control-label { grid-column: 1 / -1; }
  .settingsui-select { min-width: 150px; max-width: 48vw; }
}
@media (prefers-reduced-motion: reduce) {
  .settingsui-backdrop *, .settingsui-backdrop { animation: none !important; transition: none !important; }
}
`;

let sharedStyle: HTMLStyleElement | null = null;
let sharedStyleOwned = false;
let sharedStyleUsers = 0;
let menuSequence = 0;

function acquireStyle(): void {
  if (!sharedStyle) {
    const existing = document.getElementById(STYLE_ID);
    if (existing instanceof HTMLStyleElement) {
      sharedStyle = existing;
    } else if (!existing) {
      const style = document.createElement('style');
      style.id = STYLE_ID;
      style.textContent = CSS;
      document.head.appendChild(style);
      sharedStyle = style;
      sharedStyleOwned = true;
    }
  }
  sharedStyleUsers += 1;
}

function releaseStyle(): void {
  sharedStyleUsers = Math.max(0, sharedStyleUsers - 1);
  if (sharedStyleUsers > 0) return;
  if (sharedStyleOwned) sharedStyle?.remove();
  sharedStyle = null;
  sharedStyleOwned = false;
}

function make<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function direction(value: number): number {
  return Number.isFinite(value) ? Math.sign(value) : 0;
}

function asset(path: string): string {
  return import.meta.env.BASE_URL + path;
}

/**
 * Self-contained pause-menu settings screen. The host owns persistence and
 * gamepad polling: call nav(dx, dy), press(), and back() from its input bus.
 */
export class SettingsMenu {
  private readonly onChange: (settings: Settings) => void;
  private readonly onClose?: () => void;
  private readonly padLabels: Record<string, string>;
  private readonly root: HTMLDivElement;
  private readonly closeButton: HTMLButtonElement;
  private readonly status: HTMLParagraphElement;
  private readonly tabs = new Map<TabId, HTMLButtonElement>();
  private readonly panels = new Map<TabId, HTMLElement>();
  private readonly bindRows = new Map<Action, BindRow>();
  private readonly volumeControls = new Map<VolumeSetting, { input: HTMLInputElement; output: HTMLOutputElement }>();
  private readonly toggleControls = new Map<BooleanSetting, HTMLInputElement>();
  private readonly paletteButtons = new Map<Palette, HTMLButtonElement>();
  private glyphSelect!: HTMLSelectElement;
  private textSizeSelect!: HTMLSelectElement;
  private settings: Settings = defaultSettings();
  private activeTab: TabId = 'audio';
  private captureAction: Action | null = null;
  private previousFocus: HTMLElement | null = null;
  private focusEl: HTMLElement | null = null;
  private disposed = false;

  constructor(opts: SettingsMenuOptions) {
    this.onChange = opts.onChange;
    this.onClose = opts.onClose;
    this.padLabels = { ...opts.padLabels };
    acquireStyle();

    const instance = ++menuSequence;
    this.root = make('div', 'settingsui-backdrop');
    this.root.hidden = true;
    this.root.style.setProperty('--settingsui-slider-track', `url("${asset('ui/slider_track.png')}")`);
    this.root.style.setProperty('--settingsui-slider-knob', `url("${asset('ui/slider_knob.png')}")`);
    this.root.style.setProperty('--settingsui-checkbox-on', `url("${asset('ui/checkbox_on.png')}")`);
    this.root.style.setProperty('--settingsui-checkbox-off', `url("${asset('ui/checkbox_off.png')}")`);

    const panel = make('section', 'settingsui-panel');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-labelledby', `settingsui-title-${instance}`);

    const headingRow = make('div', 'settingsui-heading-row');
    const headingText = make('div', 'settingsui-heading-text');
    headingText.appendChild(make('p', 'settingsui-kicker', 'Run paused · make the garden yours'));
    const title = make('h2', 'settingsui-title', 'Settings');
    title.id = `settingsui-title-${instance}`;
    headingText.appendChild(title);
    this.closeButton = make('button', 'settingsui-close', 'Close settings');
    this.closeButton.type = 'button';
    headingRow.append(headingText, this.closeButton);

    const tabList = make('div', 'settingsui-tabs');
    tabList.setAttribute('role', 'tablist');
    tabList.setAttribute('aria-label', 'Settings sections');
    for (const tab of TAB_ORDER) {
      const button = make('button', 'settingsui-tab', TAB_LABELS[tab]);
      button.type = 'button';
      button.id = `settingsui-tab-${instance}-${tab}`;
      button.setAttribute('role', 'tab');
      button.setAttribute('aria-controls', `settingsui-panel-${instance}-${tab}`);
      button.addEventListener('click', () => this.setActiveTab(tab));
      this.tabs.set(tab, button);
      tabList.appendChild(button);

      const tabPanel = make('section', 'settingsui-tab-panel');
      tabPanel.id = `settingsui-panel-${instance}-${tab}`;
      tabPanel.setAttribute('role', 'tabpanel');
      tabPanel.setAttribute('aria-labelledby', button.id);
      this.panels.set(tab, tabPanel);
    }

    this.buildAudio(this.panel('audio'));
    this.buildControls(this.panel('controls'));
    this.buildDisplay(this.panel('display'));
    this.buildAccessibility(this.panel('accessibility'));

    this.status = make('p', 'settingsui-status');
    this.status.setAttribute('role', 'status');
    this.status.setAttribute('aria-live', 'polite');
    const confirm = this.padLabels.confirm || 'Enter / A';
    const cancel = this.padLabels.cancel || this.padLabels.back || 'Esc / B';
    const help = make('p', 'settingsui-help', `Arrows or D-pad to navigate · ${confirm} to select · ${cancel} to go back`);

    panel.append(headingRow, tabList, ...TAB_ORDER.map((tab) => this.panel(tab)), this.status, help);
    this.root.appendChild(panel);
    document.body.appendChild(this.root);

    this.closeButton.addEventListener('click', this.handleCloseClick);
    this.root.addEventListener('keydown', this.handleKeyDown);
    this.root.addEventListener('focusin', this.handleFocusIn);
    this.root.addEventListener('mousedown', this.handleMouseDown);
    this.applySettings();
    this.setActiveTab('audio');
  }

  /** Opens the dialog with a host-owned snapshot; changes always emit a new object. */
  open(settings: Settings): void {
    if (this.disposed) return;
    if (this.root.hidden) {
      const active = document.activeElement;
      this.previousFocus = active instanceof HTMLElement ? active : null;
    }
    this.settings = settings;
    this.root.hidden = false;
    this.applySettings();
    this.setActiveTab(this.activeTab);
    this.status.textContent = '';
    this.focusNode(this.tabs.get(this.activeTab) ?? this.closeButton);
  }

  /** Closes the dialog, cancels key capture, restores focus, and notifies the host. */
  close(): void {
    if (this.root.hidden) return;
    this.captureAction = null;
    window.removeEventListener('keydown', this.handleCaptureKeyDown, true);
    this.root.hidden = true;
    const previous = this.previousFocus;
    this.previousFocus = null;
    if (previous?.isConnected) previous.focus({ preventScroll: true });
    this.onClose?.();
  }

  isOpen(): boolean {
    return !this.disposed && !this.root.hidden;
  }

  /** Handles stick/d-pad navigation and left/right adjustment of native controls. */
  nav(dx: number, dy: number): void {
    if (!this.isOpen() || this.captureAction) return;
    const horizontal = direction(dx);
    const vertical = direction(dy);
    if (horizontal === 0 && vertical === 0) return;
    const current = this.currentNode();

    if (horizontal !== 0 && current.getAttribute('role') === 'tab') {
      const index = TAB_ORDER.indexOf(this.activeTab);
      const next = (index + horizontal + TAB_ORDER.length) % TAB_ORDER.length;
      this.setActiveTab(TAB_ORDER[next]);
      this.focusNode(this.tabs.get(this.activeTab) ?? current);
      return;
    }
    if (horizontal !== 0 && current instanceof HTMLInputElement && current.type === 'range') {
      this.adjustRange(current, horizontal);
      return;
    }
    if (horizontal !== 0 && current instanceof HTMLSelectElement) {
      this.adjustSelect(current, horizontal);
      return;
    }
    if (vertical !== 0 && current.getAttribute('role') === 'tab') {
      if (vertical > 0) {
        const first = this.navigationNodes().find((node) => this.panel(this.activeTab).contains(node));
        this.focusNode(first ?? this.closeButton);
      } else {
        this.focusNode(this.closeButton);
      }
      return;
    }

    const nodes = this.navigationNodes();
    if (nodes.length === 0) return;
    const index = Math.max(0, nodes.indexOf(current));
    const delta = vertical !== 0 ? vertical : horizontal;
    this.focusNode(nodes[(index + delta + nodes.length) % nodes.length]);
  }

  /** Activates the focused control; selects cycle for gamepad confirm. */
  press(): void {
    if (!this.isOpen() || this.captureAction) return;
    const current = this.currentNode();
    if (current instanceof HTMLSelectElement) {
      const next = (current.selectedIndex + 1) % current.options.length;
      if (next !== current.selectedIndex) {
        current.selectedIndex = next;
        current.dispatchEvent(new Event('change', { bubbles: true }));
      }
      return;
    }
    if (current instanceof HTMLInputElement && current.type === 'range') return;
    current.click();
  }

  /** Escape/B leaves key capture first, otherwise closes the settings screen. */
  back(): void {
    if (!this.isOpen()) return;
    if (this.captureAction) {
      this.cancelCapture('Rebinding cancelled.');
      return;
    }
    this.close();
  }

  /** Removes the dialog, capture listener, and this instance's shared-style claim. */
  dispose(): void {
    if (this.disposed) return;
    this.close();
    this.disposed = true;
    window.removeEventListener('keydown', this.handleCaptureKeyDown, true);
    this.closeButton.removeEventListener('click', this.handleCloseClick);
    this.root.removeEventListener('keydown', this.handleKeyDown);
    this.root.removeEventListener('focusin', this.handleFocusIn);
    this.root.removeEventListener('mousedown', this.handleMouseDown);
    this.root.remove();
    this.bindRows.clear();
    this.volumeControls.clear();
    this.toggleControls.clear();
    this.paletteButtons.clear();
    this.tabs.clear();
    this.panels.clear();
    releaseStyle();
  }

  private panel(tab: TabId): HTMLElement {
    const panel = this.panels.get(tab);
    if (!panel) throw new Error(`Missing settings panel: ${tab}`);
    return panel;
  }

  private buildAudio(panel: HTMLElement): void {
    panel.append(
      make('h3', 'settingsui-section-title', 'Audio'),
      make('p', 'settingsui-description', 'Adjust each sound bus independently. Changes are audible immediately.'),
    );
    const rows: readonly [VolumeSetting, string][] = [
      ['master', 'Master volume'],
      ['music', 'Music volume'],
      ['sfx', 'Effects volume'],
    ];
    for (const [key, label] of rows) {
      const row = make('div', 'settingsui-slider-row');
      const id = `settingsui-${key}-${menuSequence}`;
      const text = make('label', 'settingsui-control-label', label);
      text.htmlFor = id;
      const input = make('input', 'settingsui-slider');
      input.id = id;
      input.type = 'range';
      input.min = '0';
      input.max = '100';
      input.step = '1';
      input.setAttribute('aria-label', label);
      const output = make('output', 'settingsui-output');
      output.setAttribute('for', id);
      input.addEventListener('input', () => {
        const value = Math.min(1, Math.max(0, Number(input.value) / 100));
        this.updateSettings({ ...this.settings, [key]: value });
      });
      this.volumeControls.set(key, { input, output });
      row.append(text, input, output);
      panel.appendChild(row);
    }
  }

  private buildControls(panel: HTMLElement): void {
    panel.append(
      make('h3', 'settingsui-section-title', 'Controls'),
      make(
        'p',
        'settingsui-description',
        'Select a binding, then press a key. Escape cancels. Conflicting keys swap places; Pause stays reserved on Escape.',
      ),
    );
    const bindings = make('div', 'settingsui-bindings');
    for (const action of ACTIONS) {
      const button = make('button', 'settingsui-bind-row');
      button.type = 'button';
      button.disabled = action === 'pause';
      if (action === 'pause') button.title = 'Pause is reserved on Escape';
      const name = make('span', 'settingsui-bind-name', ACTION_LABELS[action]);
      const keys = make('span', 'settingsui-bind-keys');
      button.append(name, keys);
      button.addEventListener('click', () => this.beginCapture(action));
      this.bindRows.set(action, { button, keys });
      bindings.appendChild(button);
    }
    const reset = make('button', 'settingsui-reset', 'Reset to defaults');
    reset.type = 'button';
    reset.addEventListener('click', () => {
      this.updateSettings(resetBinds(this.settings));
      this.status.textContent = 'Keyboard bindings restored to defaults.';
    });
    panel.append(bindings, reset);
  }

  private buildDisplay(panel: HTMLElement): void {
    panel.append(make('h3', 'settingsui-section-title', 'Display'));
    this.buildToggle(panel, 'shake', 'Screen shake');
    this.buildToggle(panel, 'damageNumbers', 'Damage numbers');
    this.buildToggle(panel, 'questTracker', 'Quest tracker');
    this.glyphSelect = this.buildSelect<GlyphScheme>(panel, 'Controller and keyboard glyphs', [
      ['auto', 'Automatic'],
      ['keyboard', 'Keyboard'],
      ['xbox', 'Xbox'],
      ['playstation', 'PlayStation'],
    ], (value) => {
      this.updateSettings({ ...this.settings, glyphs: value });
    });
  }

  private buildAccessibility(panel: HTMLElement): void {
    panel.append(
      make('h3', 'settingsui-section-title', 'Accessibility'),
      make('p', 'settingsui-description', 'Colour palettes pair distinct hues and brightness. Swatches show danger, ally, pickup, telegraph, and quest colours.'),
    );
    const palettes = make('div', 'settingsui-palettes');
    palettes.setAttribute('role', 'group');
    palettes.setAttribute('aria-label', 'Colour-vision palette');
    for (const palette of Object.keys(PALETTES) as Palette[]) {
      const button = make('button', 'settingsui-palette');
      button.type = 'button';
      button.setAttribute('aria-pressed', 'false');
      const name = make('span', 'settingsui-palette-name', PALETTE_LABELS[palette]);
      const swatches = make('span', 'settingsui-swatches');
      for (const key of SWATCH_KEYS) {
        const swatch = make('span', 'settingsui-swatch');
        swatch.style.backgroundColor = PALETTES[palette][key];
        swatch.title = `${key}: ${PALETTES[palette][key]}`;
        swatch.setAttribute('role', 'img');
        swatch.setAttribute('aria-label', `${key} ${PALETTES[palette][key]}`);
        swatches.appendChild(swatch);
      }
      button.append(name, swatches);
      button.addEventListener('click', () => {
        this.updateSettings({ ...this.settings, palette });
        this.status.textContent = `${PALETTE_LABELS[palette]} colour palette selected.`;
      });
      this.paletteButtons.set(palette, button);
      palettes.appendChild(button);
    }
    panel.appendChild(palettes);

    this.textSizeSelect = this.buildSelect<TextSize>(panel, 'Text size', [
      ['small', 'Small'],
      ['normal', 'Normal'],
      ['large', 'Large'],
      ['xl', 'Extra large'],
    ], (value) => {
      this.updateSettings({ ...this.settings, textSize: value });
    });
    this.buildToggle(panel, 'reducedMotion', 'Reduced motion');
    this.buildToggle(panel, 'holdToSkip', 'Hold to skip scenes');
  }

  private buildToggle(panel: HTMLElement, key: BooleanSetting, label: string): void {
    const row = make('label', 'settingsui-toggle-row');
    const text = make('span', 'settingsui-control-label', label);
    const input = make('input', 'settingsui-checkbox');
    input.type = 'checkbox';
    input.setAttribute('aria-label', label);
    input.addEventListener('change', () => {
      this.updateSettings({ ...this.settings, [key]: input.checked });
    });
    this.toggleControls.set(key, input);
    row.append(text, input);
    panel.appendChild(row);
  }

  private buildSelect<T extends string>(
    panel: HTMLElement,
    label: string,
    options: readonly (readonly [T, string])[],
    onSelect: (value: T) => void,
  ): HTMLSelectElement {
    const row = make('label', 'settingsui-select-row');
    const text = make('span', 'settingsui-control-label', label);
    const select = make('select', 'settingsui-select');
    select.setAttribute('aria-label', label);
    for (const [value, optionLabel] of options) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = optionLabel;
      select.appendChild(option);
    }
    select.addEventListener('change', () => onSelect(select.value as T));
    row.append(text, select);
    panel.appendChild(row);
    return select;
  }

  private updateSettings(settings: Settings): void {
    this.settings = settings;
    this.applySettings();
    this.onChange(settings);
  }

  private applySettings(): void {
    this.root.style.setProperty('--settingsui-text-scale', String(TEXT_SCALE[this.settings.textSize]));
    this.root.classList.toggle('settingsui-reduced-motion', this.settings.reducedMotion);
    for (const [key, control] of this.volumeControls) {
      const percent = Math.round(this.settings[key] * 100);
      control.input.value = String(percent);
      control.output.value = `${percent}%`;
      control.output.textContent = `${percent}%`;
    }
    for (const [key, input] of this.toggleControls) input.checked = this.settings[key];
    if (this.glyphSelect) this.glyphSelect.value = this.settings.glyphs;
    if (this.textSizeSelect) this.textSizeSelect.value = this.settings.textSize;
    for (const [palette, button] of this.paletteButtons) {
      button.setAttribute('aria-pressed', String(palette === this.settings.palette));
    }
    this.updateBindLabels();
  }

  private updateBindLabels(): void {
    for (const [action, row] of this.bindRows) {
      row.button.classList.toggle('settingsui-capturing', this.captureAction === action);
      row.keys.replaceChildren();
      if (this.captureAction === action) {
        row.keys.textContent = 'Press a key…';
        row.button.setAttribute('aria-label', `${ACTION_LABELS[action]}: Press a key… Escape cancels.`);
        continue;
      }
      const codes = this.settings.binds[action] ?? [];
      codes.forEach((code, index) => {
        if (index > 0) row.keys.appendChild(document.createTextNode(' '));
        const key = make('kbd', 'settingsui-key', keyLabel(code));
        row.keys.appendChild(key);
      });
      if (codes.length === 0) row.keys.textContent = 'Unbound';
      const labels = codes.length > 0 ? codes.map(keyLabel).join(', ') : 'Unbound';
      row.button.setAttribute(
        'aria-label',
        `${ACTION_LABELS[action]}: ${labels}.${action === 'pause' ? ' Reserved.' : ' Press to rebind.'}`,
      );
    }
  }

  private beginCapture(action: Action): void {
    if (!this.isOpen() || action === 'pause') return;
    if (this.captureAction) this.cancelCapture('', false);
    this.captureAction = action;
    this.updateBindLabels();
    this.status.textContent = `${ACTION_LABELS[action]}: Press a key… Escape cancels.`;
    window.addEventListener('keydown', this.handleCaptureKeyDown, true);
    const row = this.bindRows.get(action);
    if (row) this.focusNode(row.button);
  }

  private cancelCapture(message: string, restoreFocus = true): void {
    const action = this.captureAction;
    this.captureAction = null;
    window.removeEventListener('keydown', this.handleCaptureKeyDown, true);
    this.updateBindLabels();
    if (message) this.status.textContent = message;
    if (restoreFocus && action) {
      const row = this.bindRows.get(action);
      if (row) this.focusNode(row.button);
    }
  }

  private readonly handleCaptureKeyDown = (event: KeyboardEvent): void => {
    if (!this.captureAction) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.repeat || event.isComposing) return;
    const action = this.captureAction;
    if (event.code === 'Escape') {
      this.cancelCapture('Rebinding cancelled.');
      return;
    }
    const oldPrimary = this.settings.binds[action][0];
    const result = rebind(this.settings, action, event.code);
    if (!result.ok) {
      this.cancelCapture(result.reason === 'reserved' ? 'That key is reserved.' : 'That key cannot be used.');
      return;
    }
    this.captureAction = null;
    window.removeEventListener('keydown', this.handleCaptureKeyDown, true);
    this.updateSettings(result.settings);
    this.status.textContent = result.conflict
      ? `Swapped: ${ACTION_LABELS[action]} uses ${keyLabel(event.code)}; ${ACTION_LABELS[result.conflict]} now uses ${keyLabel(oldPrimary)}.`
      : `${ACTION_LABELS[action]} now uses ${keyLabel(event.code)}.`;
    const row = this.bindRows.get(action);
    if (row) this.focusNode(row.button);
  };

  private setActiveTab(tab: TabId): void {
    if (this.captureAction) this.cancelCapture('', false);
    this.activeTab = tab;
    for (const id of TAB_ORDER) {
      const button = this.tabs.get(id);
      const panel = this.panels.get(id);
      if (!button || !panel) continue;
      const active = id === tab;
      button.classList.toggle('settingsui-active', active);
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
      button.style.backgroundImage = `url("${asset(active ? 'ui/tab_active.png' : 'ui/tab_inactive.png')}")`;
      panel.hidden = !active;
    }
  }

  private currentNode(): HTMLElement {
    const active = document.activeElement;
    if (active instanceof HTMLElement && this.root.contains(active)) return active;
    if (this.focusEl?.isConnected && this.root.contains(this.focusEl)) return this.focusEl;
    return this.tabs.get(this.activeTab) ?? this.closeButton;
  }

  private navigationNodes(): HTMLElement[] {
    return Array.from(this.root.querySelectorAll<HTMLElement>('button, input, select')).filter((node) => {
      return !node.hasAttribute('disabled') && node.tabIndex >= 0 && !node.closest('[hidden]');
    });
  }

  private focusNode(node: HTMLElement): void {
    this.focusEl?.classList.remove('settingsui-pad-focus');
    this.focusEl = node;
    node.classList.add('settingsui-pad-focus');
    node.focus({ preventScroll: true });
  }

  private adjustRange(input: HTMLInputElement, delta: number): void {
    const min = Number(input.min || 0);
    const max = Number(input.max || 100);
    const next = Math.min(max, Math.max(min, Number(input.value) + delta * 5));
    if (next === Number(input.value)) return;
    input.value = String(next);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  private adjustSelect(select: HTMLSelectElement, delta: number): void {
    const next = Math.min(select.options.length - 1, Math.max(0, select.selectedIndex + delta));
    if (next === select.selectedIndex) return;
    select.selectedIndex = next;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }

  private trapTab(event: KeyboardEvent): void {
    const nodes = this.navigationNodes();
    if (nodes.length === 0) return;
    const current = this.currentNode();
    const index = nodes.indexOf(current);
    const next = event.shiftKey
      ? nodes[(index <= 0 ? nodes.length : index) - 1]
      : nodes[(index + 1) % nodes.length];
    this.focusNode(next);
  }

  private readonly handleCloseClick = (): void => this.close();

  private readonly handleMouseDown = (event: MouseEvent): void => {
    event.stopPropagation();
  };

  private readonly handleFocusIn = (event: FocusEvent): void => {
    if (event.target instanceof HTMLElement) {
      this.focusEl?.classList.remove('settingsui-pad-focus');
      this.focusEl = event.target;
      this.focusEl.classList.add('settingsui-pad-focus');
    }
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (this.captureAction) return;
    const directions: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    if (directions[event.code]) {
      event.preventDefault();
      event.stopPropagation();
      this.nav(...directions[event.code]);
      return;
    }
    if (event.code === 'Enter' || event.code === 'NumpadEnter') {
      event.preventDefault();
      event.stopPropagation();
      this.press();
      return;
    }
    if (event.code === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.back();
      return;
    }
    if (event.code === 'Tab') {
      event.preventDefault();
      event.stopPropagation();
      this.trapTab(event);
    }
  };
}
