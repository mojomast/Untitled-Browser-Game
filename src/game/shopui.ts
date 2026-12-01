import { priceFor, STOCK } from './shop';
import type { Wallet } from './shop';

export type ShopPanelOptions = {
  onBuy: (id: string) => void;
  onClose?: () => void;
};

export type ShopPanelData = {
  wallet: Wallet;
  cycle: number;
  merchantName: string;
  greeting: string;
};

const STYLE_ID = 'shopui-style';
const GRID_COLUMNS = 2;
let panelSequence = 0;
let sharedStyle: HTMLStyleElement | null = null;
let sharedStyleUsers = 0;

const CSS = `
.shopui-backdrop {
  position: fixed;
  inset: 0;
  z-index: 44;
  display: grid;
  place-items: center;
  padding: 18px 12px;
  background: rgba(39, 32, 51, 0.68);
  color: #272033;
  font-family: Georgia, 'Iowan Old Style', Palatino, serif;
}
.shopui-backdrop[hidden] { display: none; }
.shopui-panel {
  width: min(820px, 100%);
  max-height: calc(100vh - 36px);
  overflow: auto;
  box-sizing: border-box;
  padding: 22px;
  border: 2px solid #272033;
  border-radius: 20px;
  background: #fff8ee;
  box-shadow: 0 22px 60px rgba(30, 22, 42, 0.38);
  animation: shopui-enter 160ms ease-out;
}
.shopui-heading-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}
.shopui-kicker {
  margin: 0 0 5px;
  color: #6a5e74;
  font: 600 12px/1.3 ui-sans-serif, system-ui, -apple-system, sans-serif;
}
.shopui-title {
  margin: 0;
  color: #272033;
  font-size: 27px;
  font-weight: normal;
  line-height: 1.2;
}
.shopui-greeting {
  margin: 10px 0 14px;
  color: #463c54;
  font-size: 15px;
  line-height: 1.48;
}
.shopui-close {
  flex: 0 0 auto;
  min-height: 44px;
  padding: 9px 16px;
  border: 1px solid #6a5e74;
  border-radius: 999px;
  background: #ffffff;
  color: #272033;
  cursor: pointer;
  font: 600 13px/1.2 ui-sans-serif, system-ui, -apple-system, sans-serif;
}
.shopui-close:hover { background: #f3e9dc; }
.shopui-summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 12px;
  padding: 9px 12px;
  border: 1px solid #c7a45b;
  border-radius: 12px;
  background: #fff4d4;
  font: 600 13px/1.35 ui-sans-serif, system-ui, -apple-system, sans-serif;
}
.shopui-cycle { color: #5f4c36; }
.shopui-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.shopui-item {
  appearance: none;
  display: flex;
  min-width: 0;
  min-height: 154px;
  flex-direction: column;
  gap: 8px;
  padding: 13px;
  border: 2px solid #c9bdce;
  border-radius: 14px;
  background: #fffcf7;
  color: #272033;
  text-align: left;
  cursor: pointer;
  transition: transform 120ms ease, border-color 120ms ease, box-shadow 120ms ease;
}
.shopui-item:hover {
  border-color: #272033;
  background: #ffffff;
  transform: translateY(-2px);
}
.shopui-item.shopui-selected {
  border-color: #272033;
  box-shadow: 0 0 0 2px #eab954;
}
.shopui-item.shopui-sold-out {
  background: #eee7df;
  cursor: default;
}
.shopui-item-top {
  display: flex;
  align-items: center;
  gap: 10px;
}
.shopui-icon {
  display: grid;
  width: 36px;
  height: 36px;
  flex: 0 0 36px;
  place-items: center;
  border: 1px solid #d7c18e;
  border-radius: 10px;
  background: #fff4d4;
  color: #5b3c47;
  font-size: 21px;
}
.shopui-name {
  display: block;
  font-size: 17px;
  font-weight: 600;
  line-height: 1.25;
}
.shopui-kind {
  display: block;
  margin-top: 2px;
  color: #6a5e74;
  font: 600 11px/1.3 ui-sans-serif, system-ui, -apple-system, sans-serif;
}
.shopui-desc {
  flex: 1;
  margin: 0;
  color: #463c54;
  font: 12.5px/1.42 ui-sans-serif, system-ui, -apple-system, sans-serif;
}
.shopui-item-bottom {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font: 700 12px/1.3 ui-sans-serif, system-ui, -apple-system, sans-serif;
}
.shopui-price { color: #5e4312; }
.shopui-price.shopui-unaffordable { color: #a12643; }
.shopui-owned { color: #5f5568; }
.shopui-help {
  margin: 13px 0 0;
  color: #5f5568;
  text-align: center;
  font: 12px/1.4 ui-sans-serif, system-ui, -apple-system, sans-serif;
}
.shopui-item:focus-visible,
.shopui-close:focus-visible {
  outline: 3px solid #c4552a;
  outline-offset: 3px;
}
@keyframes shopui-enter {
  from { opacity: 0; transform: translateY(8px) scale(0.99); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
@media (max-width: 520px) {
  .shopui-panel { padding: 15px; }
  .shopui-grid { gap: 7px; }
  .shopui-item { min-height: 176px; padding: 10px; }
  .shopui-name { font-size: 15px; }
  .shopui-title { font-size: 22px; }
  .shopui-item-bottom { align-items: flex-start; flex-direction: column; gap: 3px; }
}
@media (prefers-reduced-motion: reduce) {
  .shopui-panel { animation: none; }
  .shopui-item { transition: none; }
  .shopui-item:hover { transform: none; }
}
`;

function acquireStyle(): boolean {
  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = CSS;
    document.head.appendChild(style);
    sharedStyle = style;
  }
  if (!sharedStyle) return false;
  sharedStyleUsers += 1;
  return true;
}

function releaseStyle(): void {
  if (!sharedStyle) return;
  sharedStyleUsers = Math.max(0, sharedStyleUsers - 1);
  if (sharedStyleUsers > 0) return;
  sharedStyle.remove();
  sharedStyle = null;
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

/**
 * Self-contained shop modal. The game owns purchases and gamepad polling:
 * call nav(dx, dy) for stick/d-pad movement, press() for confirm, and close()
 * for back. After a purchase attempt, pass the resulting wallet to update().
 */
export class ShopPanel {
  private readonly onBuy: (id: string) => void;
  private readonly onClose?: () => void;
  private readonly root: HTMLDivElement;
  private readonly title: HTMLHeadingElement;
  private readonly greeting: HTMLParagraphElement;
  private readonly cycle: HTMLSpanElement;
  private readonly wallet: HTMLSpanElement;
  private readonly grid: HTMLDivElement;
  private readonly closeButton: HTMLButtonElement;
  private itemButtons: HTMLButtonElement[] = [];
  private data: ShopPanelData | null = null;
  private selected = 0;
  private previousFocus: HTMLElement | null = null;
  private ownsStyleUse = false;
  private disposed = false;

  constructor(opts: ShopPanelOptions) {
    this.onBuy = opts.onBuy;
    this.onClose = opts.onClose;
    this.ownsStyleUse = acquireStyle();

    const id = ++panelSequence;
    this.root = make('div', 'shopui-backdrop');
    this.root.hidden = true;

    const panel = make('section', 'shopui-panel');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-labelledby', `shopui-title-${id}`);
    panel.setAttribute('aria-describedby', `shopui-greeting-${id}`);

    const headingRow = make('div', 'shopui-heading-row');
    const headingText = make('div', 'shopui-heading-text');
    headingText.appendChild(make('p', 'shopui-kicker', 'Rootway provisions'));
    this.title = make('h2', 'shopui-title');
    this.title.id = `shopui-title-${id}`;
    headingText.appendChild(this.title);
    this.closeButton = make('button', 'shopui-close', 'Leave shop');
    this.closeButton.type = 'button';
    headingRow.append(headingText, this.closeButton);

    this.greeting = make('p', 'shopui-greeting');
    this.greeting.id = `shopui-greeting-${id}`;

    const summary = make('div', 'shopui-summary');
    this.wallet = make('span', 'shopui-wallet');
    this.wallet.setAttribute('role', 'status');
    this.wallet.setAttribute('aria-live', 'polite');
    this.cycle = make('span', 'shopui-cycle');
    summary.append(this.wallet, this.cycle);

    this.grid = make('div', 'shopui-grid');
    this.grid.setAttribute('role', 'group');
    this.grid.setAttribute('aria-label', 'Items for sale');

    const help = make(
      'p',
      'shopui-help',
      'Arrows or D-pad to browse · Enter or A to buy · Esc or B to leave',
    );
    panel.append(headingRow, this.greeting, summary, this.grid, help);
    this.root.appendChild(panel);
    document.body.appendChild(this.root);

    this.closeButton.addEventListener('click', this.handleCloseClick);
    this.root.addEventListener('click', this.handleBackdropClick);
    this.root.addEventListener('keydown', this.handleKeyDown);
  }

  /** Shows the modal and focuses the first item. */
  open(data: ShopPanelData): void {
    if (this.disposed) return;
    if (this.root.hidden) {
      const active = document.activeElement;
      this.previousFocus = active instanceof HTMLElement ? active : null;
      this.selected = 0;
    }
    this.data = data;
    this.root.hidden = false;
    this.render(true);
  }

  /** Refreshes prices, owned counts, and funds without changing selection. */
  update(data: ShopPanelData): void {
    if (this.disposed || this.root.hidden) return;
    this.data = data;
    this.render(true);
  }

  /** Hides the modal, restores prior focus, and notifies the game once. */
  close(): void {
    if (this.root.hidden) return;
    this.root.hidden = true;
    const previous = this.previousFocus;
    this.previousFocus = null;
    if (previous?.isConnected) previous.focus({ preventScroll: true });
    this.onClose?.();
  }

  isOpen(): boolean {
    return !this.disposed && !this.root.hidden;
  }

  /** Moves selection in the two-column grid and wraps at row/column edges. */
  nav(dx: number, dy: number): void {
    if (!this.isOpen() || this.itemButtons.length === 0) return;
    const count = this.itemButtons.length;
    let next = this.selected;
    const horizontal = direction(dx);
    const vertical = direction(dy);

    if (horizontal !== 0) {
      const row = Math.floor(next / GRID_COLUMNS);
      const column = (next % GRID_COLUMNS + horizontal + GRID_COLUMNS) % GRID_COLUMNS;
      const candidate = row * GRID_COLUMNS + column;
      if (candidate < count) next = candidate;
    }
    if (vertical !== 0) {
      next = (next + vertical * GRID_COLUMNS + count) % count;
    }
    this.select(next, true);
  }

  /** Emits the selected id; the game validates funds and applies the effect. */
  press(): void {
    if (!this.isOpen() || !this.data) return;
    const item = STOCK[this.selected];
    if (!item) return;
    const owned = this.data.wallet.bought[item.id] ?? 0;
    if (owned >= item.max) return;
    this.onBuy(item.id);
  }

  /** Removes the modal, listeners, and this panel's claim on the shared style. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.close();
    this.closeButton.removeEventListener('click', this.handleCloseClick);
    this.root.removeEventListener('click', this.handleBackdropClick);
    this.root.removeEventListener('keydown', this.handleKeyDown);
    this.root.remove();
    this.grid.replaceChildren();
    this.itemButtons = [];
    this.data = null;
    if (this.ownsStyleUse) {
      releaseStyle();
      this.ownsStyleUse = false;
    }
  }

  private render(focus: boolean): void {
    if (!this.data) return;
    const data = this.data;
    this.title.textContent = data.merchantName;
    this.greeting.textContent = data.greeting;
    this.wallet.textContent = `✦ ${data.wallet.shards} Sun Shards`;
    this.cycle.textContent =
      data.cycle > 0 ? `New Game+ ${data.cycle} · Prices scale with your journey` : 'Repeat purchases raise prices';

    this.itemButtons = STOCK.map((item, index) => {
      const owned = data.wallet.bought[item.id] ?? 0;
      const soldOut = owned >= item.max;
      const price = priceFor(item, data.cycle, owned);
      const affordable = data.wallet.shards >= price;

      const button = make('button', 'shopui-item');
      button.type = 'button';
      button.setAttribute('aria-disabled', soldOut ? 'true' : 'false');
      if (soldOut) button.classList.add('shopui-sold-out');

      const top = make('div', 'shopui-item-top');
      const icon = make('span', 'shopui-icon', item.icon);
      icon.setAttribute('aria-hidden', 'true');
      const heading = make('div', 'shopui-item-heading');
      heading.appendChild(make('span', 'shopui-name', item.name));
      heading.appendChild(
        make('span', 'shopui-kind', `${item.kind.charAt(0).toUpperCase()}${item.kind.slice(1)}`),
      );
      top.append(icon, heading);

      const description = make('p', 'shopui-desc', item.desc);
      const bottom = make('div', 'shopui-item-bottom');
      const priceLabel = make('span', 'shopui-price', soldOut ? 'Sold out' : `✦ ${price}`);
      if (!soldOut && !affordable) priceLabel.classList.add('shopui-unaffordable');
      const ownedLabel = make('span', 'shopui-owned', `Owned ${owned}/${item.max}`);
      bottom.append(priceLabel, ownedLabel);
      button.append(top, description, bottom);

      button.addEventListener('focus', () => this.select(index, false));
      button.addEventListener('click', () => {
        this.select(index, false);
        this.press();
      });
      return button;
    });

    this.grid.replaceChildren(...this.itemButtons);
    this.select(Math.min(this.selected, this.itemButtons.length - 1), focus);
  }

  private select(index: number, focus: boolean): void {
    if (this.itemButtons.length === 0) return;
    this.selected = Math.max(0, Math.min(index, this.itemButtons.length - 1));
    for (let position = 0; position < this.itemButtons.length; position++) {
      const button = this.itemButtons[position];
      const selected = position === this.selected;
      button.classList.toggle('shopui-selected', selected);
      if (selected) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    }
    if (focus) this.itemButtons[this.selected].focus();
  }

  private handleCloseClick = (): void => {
    this.close();
  };

  private handleBackdropClick = (event: MouseEvent): void => {
    if (event.target === this.root) this.close();
  };

  private handleKeyDown = (event: KeyboardEvent): void => {
    if (!this.isOpen()) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.close();
      return;
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.nav(-1, 0);
      return;
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.nav(1, 0);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.nav(0, -1);
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.nav(0, 1);
      return;
    }
    if (event.key === 'Tab') this.trapTab(event);
  };

  private trapTab(event: KeyboardEvent): void {
    const focusable: HTMLElement[] = [this.closeButton, ...this.itemButtons];
    if (focusable.length === 0) return;
    const activeIndex = focusable.indexOf(document.activeElement as HTMLElement);
    if (event.shiftKey && activeIndex <= 0) {
      event.preventDefault();
      focusable[focusable.length - 1].focus();
    } else if (!event.shiftKey && activeIndex === focusable.length - 1) {
      event.preventDefault();
      focusable[0].focus();
    }
  }
}
