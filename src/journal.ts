import { AREAS } from './region.ts';
import {
  JOURNAL,
  JOURNAL_TIERS,
  LORE,
  completion,
  journalTier,
} from './codex.ts';
import type { CodexState } from './codex.ts';

/**
 * The Knight's Codex: a full-screen modal book with Lore, Bestiary and Stats
 * tabs, plus a small pickup toast. Pure DOM, no game or input-module imports,
 * so the wiring layer drives it:
 *
 *   const journal = new JournalPanel({ onClose: () => resume() });
 *   journal.toggle({ state, totals, stats, names });
 *   journal.nav(dx, dy);   // stick / d-pad: dx switches tabs, dy moves
 *   journal.press();       // confirm focuses the selected entry
 *   journal.back();        // gamepad B closes
 *   journal.close();
 *   journal.dispose();
 *
 * Only Esc / Backspace are bound globally, and only while the panel is open.
 * All other navigation is pushed in by the game. The panel follows the game's
 * palette (#121722 ground, #f4e6c8 text, gold trim, cyan focus) and its font
 * stack. Nothing here is Decided in SPEC.md.
 */

export type JournalTotals = { areas: number; secrets: number; upgrades: number };

export type JournalData = {
  state: CodexState;
  totals: JournalTotals;
  stats: readonly [string, string][];
  /** Foe display names, keyed by bestiary kind. */
  names: Readonly<Record<string, string>>;
  extraLore?: readonly { id: string; title: string; body: string; area?: string }[];
};

export type JournalOptions = { onClose?: () => void };

const STYLE_ID = 'journal-panel-style';
const TAB_LABELS = ['Lore', 'Bestiary', 'Stats'] as const;
const AREA_TITLES: Readonly<Record<string, string>> = Object.fromEntries(
  AREAS.map((area) => [area.id, area.title]),
);

let styleUsers = 0;

function acquireStyle(): void {
  styleUsers += 1;
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = STYLE;
  document.head.appendChild(style);
}

function releaseStyle(): void {
  styleUsers = Math.max(0, styleUsers - 1);
  if (styleUsers > 0) return;
  document.getElementById(STYLE_ID)?.remove();
}

function makeElement<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function wrap(value: number, length: number): number {
  if (length <= 0) return 0;
  return ((value % length) + length) % length;
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.min(max, Math.max(min, value));
}

function titleCase(kind: string): string {
  if (kind.length === 0) return kind;
  return kind.charAt(0).toUpperCase() + kind.slice(1);
}

export class JournalPanel {
  private readonly opts: JournalOptions;
  private readonly overlay: HTMLDivElement;
  private readonly dialog: HTMLDivElement;
  private readonly closeButton: HTMLButtonElement;
  private readonly tabButtons: readonly HTMLButtonElement[];
  private readonly body: HTMLDivElement;
  private readonly onKeyDown: (event: KeyboardEvent) => void;

  private data: JournalData | null = null;
  private openFlag = false;
  private tab = 0;
  private loreIndex = 0;
  private beastIndex = 0;
  private previousFocus: HTMLElement | null = null;
  private disposed = false;
  private styleHeld = false;

  constructor(opts: JournalOptions = {}) {
    this.opts = opts;
    acquireStyle();
    this.styleHeld = true;

    this.overlay = makeElement('div', 'journal-overlay');
    this.overlay.hidden = true;
    this.overlay.setAttribute('aria-hidden', 'true');

    this.dialog = makeElement('div', 'journal-book');
    this.dialog.setAttribute('role', 'dialog');
    this.dialog.setAttribute('aria-modal', 'true');
    this.dialog.setAttribute('aria-labelledby', 'journal-heading');

    const head = makeElement('div', 'journal-head');
    const headText = makeElement('div', 'journal-head-text');
    headText.append(makeElement('p', 'journal-kicker', "Knight's codex"));
    const heading = makeElement('h2', 'journal-title', 'Journal');
    heading.id = 'journal-heading';
    headText.append(heading);
    head.append(headText);

    this.closeButton = makeElement('button', 'journal-close', 'Close');
    this.closeButton.type = 'button';
    this.closeButton.setAttribute('aria-label', 'Close journal');
    this.closeButton.addEventListener('click', () => this.close());
    head.append(this.closeButton);

    const tabRow = makeElement('div', 'journal-tabs');
    tabRow.setAttribute('role', 'tablist');
    this.tabButtons = TAB_LABELS.map((label, index) => {
      const button = makeElement('button', 'journal-tab', label);
      button.type = 'button';
      button.setAttribute('role', 'tab');
      button.setAttribute('aria-selected', index === 0 ? 'true' : 'false');
      button.addEventListener('click', () => this.selectTab(index));
      tabRow.append(button);
      return button;
    });

    this.body = makeElement('div', 'journal-body');
    const hint = makeElement(
      'p',
      'journal-hint',
      'Left and right switch tabs. Up and down move the selection. Esc or Backspace closes.',
    );

    this.dialog.append(head, tabRow, this.body, hint);
    this.overlay.append(this.dialog);
    this.overlay.addEventListener('click', (event) => {
      if (event.target === this.overlay) this.close();
    });
    document.body.append(this.overlay);

    this.onKeyDown = (event: KeyboardEvent) => {
      if (!this.openFlag) return;
      if (event.key === 'Escape' || event.key === 'Backspace') {
        event.preventDefault();
        event.stopPropagation();
        this.close();
      }
    };
  }

  open(data: JournalData): void {
    if (this.disposed) return;
    this.data = data;
    this.loreIndex = clamp(this.loreIndex, 0, LORE.length + (data.extraLore?.length ?? 0) - 1);
    this.beastIndex = clamp(this.beastIndex, 0, Math.max(0, Object.keys(JOURNAL).length - 1));

    if (!this.openFlag) {
      this.openFlag = true;
      this.previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      this.overlay.hidden = false;
      this.overlay.setAttribute('aria-hidden', 'false');
      document.addEventListener('keydown', this.onKeyDown);
    }

    this.render();
    this.closeButton.focus();
  }

  close(): void {
    if (!this.openFlag) return;
    this.openFlag = false;
    this.overlay.hidden = true;
    this.overlay.setAttribute('aria-hidden', 'true');
    document.removeEventListener('keydown', this.onKeyDown);

    const previous = this.previousFocus;
    this.previousFocus = null;
    if (previous !== null && previous.isConnected) previous.focus();
    this.opts.onClose?.();
  }

  toggle(data: JournalData): void {
    if (this.openFlag) {
      this.close();
      return;
    }
    this.open(data);
  }

  isOpen(): boolean {
    return this.openFlag;
  }

  /** Stick / d-pad navigation. dx switches tabs; dy moves the tab's selection. */
  nav(dx: number, dy: number): void {
    if (!this.openFlag || this.data === null) return;

    if (dx !== 0) {
      const step = dx > 0 ? 1 : -1;
      this.selectTab(wrap(this.tab + step, TAB_LABELS.length));
      return;
    }

    if (dy === 0) return;
    const step = dy > 0 ? 1 : -1;
    if (this.tab === 0) {
      this.loreIndex = wrap(this.loreIndex + step, LORE.length + (this.data.extraLore?.length ?? 0));
      this.render();
    } else if (this.tab === 1) {
      this.beastIndex = wrap(this.beastIndex + step, Object.keys(JOURNAL).length);
      this.render();
    }
  }

  /** Gamepad confirm: focus the selected row so a pad user can see where they are. */
  press(): void {
    if (!this.openFlag || this.data === null) return;
    const selected = this.body.querySelector<HTMLButtonElement>('.journal-entry-selected');
    if (selected !== null) selected.focus();
  }

  /** Gamepad back (B / circle): same as closing. */
  back(): void {
    this.close();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    document.removeEventListener('keydown', this.onKeyDown);
    this.overlay.remove();
    this.data = null;
    this.openFlag = false;
    this.previousFocus = null;
    if (this.styleHeld) {
      this.styleHeld = false;
      releaseStyle();
    }
  }

  private selectTab(index: number): void {
    this.tab = wrap(index, TAB_LABELS.length);
    this.render();
  }

  private render(): void {
    const data = this.data;
    if (data === null) return;

    this.tabButtons.forEach((button, index) => {
      const selected = index === this.tab;
      button.setAttribute('aria-selected', selected ? 'true' : 'false');
      button.tabIndex = selected ? 0 : -1;
    });

    this.body.className = this.tab === 2 ? 'journal-body journal-body-single' : 'journal-body';
    this.body.replaceChildren();

    if (this.tab === 0) this.renderLore(data);
    else if (this.tab === 1) this.renderBestiary(data);
    else this.renderStats(data);
  }

  private renderLore(data: JournalData): void {
    const found = new Set(data.state.lore);
    const list = makeElement('div', 'journal-list');
    const pages: { id: string; title: string; body: string; area: string }[] = [
      ...LORE,
      ...(data.extraLore ?? []).map((page) => ({ ...page, area: page.area ?? 'Side story' })),
    ];

    pages.forEach((page, index) => {
      const isFound = found.has(page.id);
      const button = this.makeEntry(index === this.loreIndex);
      button.append(
        makeElement('span', 'journal-entry-title', isFound ? page.title : '???'),
        makeElement('span', 'journal-entry-meta', AREA_TITLES[page.area] || page.area),
      );
      button.addEventListener('click', () => {
        this.loreIndex = index;
        this.render();
      });
      list.append(button);
    });

    const detail = makeElement('div', 'journal-detail');
    const page = pages[this.loreIndex];
    const areaTitle = page ? AREA_TITLES[page.area] || page.area : 'Unknown hall';

    if (!page) {
      detail.append(makeElement('p', 'journal-empty', 'No lore has been gathered yet.'));
    } else if (found.has(page.id)) {
      detail.append(
        makeElement('h3', 'journal-detail-title', page.title),
        makeElement('p', 'journal-detail-meta', `Found in ${areaTitle}`),
        makeElement('p', 'journal-detail-body', page.body),
      );
    } else {
      detail.append(
        makeElement('h3', 'journal-detail-title', '???'),
        makeElement('p', 'journal-detail-meta', `Found in ${areaTitle}`),
        makeElement(
          'p',
          'journal-empty',
          'This page is still out there, somewhere in the room named above.',
        ),
      );
    }

    this.body.append(list, detail);
  }

  private renderBestiary(data: JournalData): void {
    const kinds = Object.keys(JOURNAL);
    const list = makeElement('div', 'journal-list');

    kinds.forEach((kind, index) => {
      const kills = data.state.kills[kind] || 0;
      const name = data.names[kind] || titleCase(kind);
      const button = this.makeEntry(index === this.beastIndex);
      button.append(
        makeElement('span', 'journal-entry-title', name),
        makeElement('span', 'journal-entry-meta', kills === 1 ? '1 slain' : `${kills} slain`),
      );
      button.addEventListener('click', () => {
        this.beastIndex = index;
        this.render();
      });
      list.append(button);
    });

    const detail = makeElement('div', 'journal-detail');
    const kind = kinds[this.beastIndex];
    if (!kind) {
      detail.append(makeElement('p', 'journal-empty', 'No creatures have been recorded yet.'));
      this.body.append(list, detail);
      return;
    }

    const kills = data.state.kills[kind] || 0;
    const name = data.names[kind] || titleCase(kind);
    const tier = journalTier(kills);

    detail.append(
      makeElement('h3', 'journal-detail-title', name),
      makeElement('p', 'journal-detail-meta', `${kills} slain · Tier ${tier} of 3`),
    );

    for (let i = 0; i < JOURNAL[kind].notes.length; i += 1) {
      const row = makeElement('div', 'journal-note');
      row.append(makeElement('span', 'journal-note-tier', `Tier ${i + 1}`));
      if (tier >= i + 1) {
        row.append(makeElement('p', 'journal-note-text', JOURNAL[kind].notes[i]));
      } else {
        const remaining = Math.max(1, JOURNAL_TIERS[i] - kills);
        row.append(
          makeElement(
            'p',
            'journal-note-locked',
            `Locked — ${remaining} more ${remaining === 1 ? 'kill' : 'kills'}.`,
          ),
        );
      }
      detail.append(row);
    }

    this.body.append(list, detail);
  }

  private renderStats(data: JournalData): void {
    const detail = makeElement('div', 'journal-stats');
    const percent = completion(data.state, data.totals);

    const top = makeElement('div', 'journal-percent-wrap');
    top.append(
      makeElement('span', 'journal-percent', `${percent}%`),
      makeElement('span', 'journal-percent-label', 'Completion'),
    );
    detail.append(top);

    const grid = makeElement('div', 'journal-stat-grid');
    if (data.stats.length === 0) {
      grid.append(makeElement('p', 'journal-empty', 'No run statistics yet.'));
    } else {
      for (const [label, value] of data.stats) {
        const row = makeElement('div', 'journal-stat-row');
        row.append(
          makeElement('span', 'journal-stat-label', label),
          makeElement('span', 'journal-stat-value', value),
        );
        grid.append(row);
      }
    }
    detail.append(grid);
    this.body.append(detail);
  }

  private makeEntry(selected: boolean): HTMLButtonElement {
    const button = makeElement('button', 'journal-entry');
    button.type = 'button';
    button.setAttribute('role', 'option');
    button.setAttribute('aria-selected', selected ? 'true' : 'false');
    button.classList.toggle('journal-entry-selected', selected);
    return button;
  }
}

let pickupElement: HTMLDivElement | null = null;
let pickupTimer: ReturnType<typeof setTimeout> | null = null;

/** Small, non-blocking toast: "Lore page found: <title>". */
export function showPickup(title: string): void {
  let element = pickupElement;
  if (element === null) {
    acquireStyle();
    element = makeElement('div', 'journal-pickup');
    element.setAttribute('role', 'status');
    element.setAttribute('aria-live', 'polite');
    document.body.append(element);
    pickupElement = element;
  }

  element.textContent = `Lore page found: ${title}`;
  element.classList.remove('journal-pickup-hide');

  if (pickupTimer !== null) clearTimeout(pickupTimer);
  pickupTimer = setTimeout(() => {
    pickupTimer = null;
    const closing = pickupElement;
    if (closing === null) return;
    closing.classList.add('journal-pickup-hide');
    pickupElement = null;
    setTimeout(() => {
      closing.remove();
      releaseStyle();
    }, 380);
  }, 2600);
}

const STYLE = `
.journal-overlay {
  position: fixed;
  inset: 0;
  z-index: 40;
  display: grid;
  place-items: center;
  padding: 16px;
  background: #080c14e6;
  color: #f4e6c8;
  font-family: system-ui, "Segoe UI", sans-serif;
  line-height: 1.45;
  animation: journal-fade 0.16s ease-out;
}
.journal-overlay[hidden] { display: none; }
.journal-book {
  width: min(880px, 96vw);
  max-height: min(92vh, 880px);
  display: flex;
  flex-direction: column;
  gap: 0;
  padding: 16px 18px 18px;
  background: #141926;
  border: 2px solid #e2b15a;
  box-shadow: 0 18px 48px #000000aa;
  overflow: hidden;
}
.journal-head {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding-bottom: 10px;
  border-bottom: 1px solid #3a4864;
}
.journal-head-text { min-width: 0; }
.journal-kicker {
  margin: 0;
  font-size: 11px;
  letter-spacing: 0.18em;
  color: #8ce8ff;
}
.journal-title {
  margin: 2px 0 0;
  font-size: 26px;
  letter-spacing: 0.04em;
  color: #ffe4a0;
}
.journal-close {
  margin-left: auto;
  min-height: 44px;
  padding: 8px 14px;
  font-size: 14px;
  color: #f4e6c8;
  background: #20283c;
  border: 1px solid #7e98c0;
  cursor: pointer;
}
.journal-close:hover { background: #2e3954; }
.journal-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 12px 0;
}
.journal-tab {
  min-height: 44px;
  padding: 8px 14px;
  font-size: 14px;
  color: #f4e6c8;
  background: #1c2436;
  border: 1px solid #6d82a4;
  cursor: pointer;
}
.journal-tab[aria-selected="true"] {
  background: #ffd978;
  color: #1a140c;
  border-color: #fff0be;
  font-weight: 800;
}
.journal-body {
  display: grid;
  grid-template-columns: minmax(190px, 300px) 1fr;
  gap: 14px;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}
.journal-body-single { grid-template-columns: 1fr; }
.journal-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-height: 0;
  overflow: auto;
  padding-right: 4px;
}
.journal-entry {
  display: flex;
  flex-direction: column;
  gap: 2px;
  text-align: left;
  padding: 8px 10px;
  min-height: 56px;
  color: #f4e6c8;
  background: #1a2132;
  border: 1px solid #556a8c;
  cursor: pointer;
}
.journal-entry:hover { border-color: #ffd978; background: #232d45; }
.journal-entry-selected {
  border-color: #7ce8ff;
  background: #1d2740;
  box-shadow: 0 0 0 1px #7ce8ff inset;
}
.journal-entry-title,
.journal-entry-meta {
  display: block;
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.journal-entry-title {
  min-height: 18px;
  font-size: 14px;
  font-weight: 800;
  line-height: 18px;
  color: #ffe4a0;
}
.journal-entry-meta {
  min-height: 16px;
  font-size: 12px;
  line-height: 16px;
  color: #c5d5e6;
}
.journal-detail {
  min-height: 0;
  overflow: auto;
  padding-left: 14px;
  border-left: 1px solid #3a4864;
}
.journal-body-single .journal-detail {
  padding-left: 0;
  border-left: 0;
}
.journal-detail-title {
  margin: 0 0 4px;
  font-size: 20px;
  color: #ffe4a0;
}
.journal-detail-meta {
  margin: 0 0 10px;
  font-size: 12px;
  letter-spacing: 0.06em;
  color: #8ce8ff;
}
.journal-detail-body {
  margin: 0;
  font-size: 15px;
  line-height: 1.55;
  color: #e4edf6;
}
.journal-empty {
  margin: 0;
  font-size: 14px;
  color: #c5d5e6;
}
.journal-note {
  padding: 8px 0;
  border-top: 1px solid #2c3a54;
}
.journal-note-tier {
  display: block;
  font-size: 11px;
  letter-spacing: 0.12em;
  color: #8ce8ff;
  margin-bottom: 3px;
}
.journal-note-text {
  margin: 0;
  font-size: 14px;
  line-height: 1.5;
  color: #e4edf6;
}
.journal-note-locked {
  margin: 0;
  font-size: 14px;
  color: #9fb0c6;
  font-style: italic;
}
.journal-stats { min-height: 0; overflow: auto; }
.journal-percent-wrap {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  padding: 4px 0 14px;
  border-bottom: 1px solid #3a4864;
  margin-bottom: 12px;
}
.journal-percent {
  font-size: 56px;
  font-weight: 800;
  line-height: 1;
  color: #ffd978;
}
.journal-percent-label {
  margin-top: 4px;
  font-size: 13px;
  letter-spacing: 0.1em;
  color: #c5d5e6;
}
.journal-stat-grid {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.journal-stat-row {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  padding: 8px 10px;
  background: #101826;
  border: 1px solid #2c3a54;
}
.journal-stat-label { font-size: 14px; color: #c5d5e6; }
.journal-stat-value { font-size: 14px; font-weight: 800; color: #ffe4a0; }
.journal-hint {
  margin: 12px 0 0;
  font-size: 12px;
  color: #9fb0c6;
}
.journal-overlay button:focus-visible {
  outline: 2px solid #7ce8ff;
  outline-offset: 2px;
}
.journal-pickup {
  position: fixed;
  left: 50%;
  bottom: max(24px, env(safe-area-inset-bottom));
  transform: translateX(-50%);
  z-index: 45;
  max-width: min(420px, 90vw);
  padding: 10px 16px;
  text-align: center;
  font-family: system-ui, "Segoe UI", sans-serif;
  font-size: 14px;
  color: #e7f7ff;
  background: #101826f2;
  border: 1.5px solid #7ce8ff;
  box-shadow: 0 8px 24px #000000aa;
  pointer-events: none;
  transition: opacity 0.35s ease, transform 0.35s ease;
}
.journal-pickup-hide {
  opacity: 0;
  transform: translate(-50%, 8px);
}
@keyframes journal-fade {
  from { opacity: 0; transform: scale(0.985); }
  to { opacity: 1; transform: scale(1); }
}
@media (max-width: 720px) {
  .journal-body { grid-template-columns: 1fr; }
  .journal-list { max-height: 38vh; }
  .journal-detail {
    padding-left: 0;
    border-left: 0;
    border-top: 1px solid #3a4864;
    padding-top: 10px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .journal-overlay,
  .journal-book,
  .journal-pickup {
    animation: none !important;
    transition: none !important;
  }
}
`;
