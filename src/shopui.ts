import { STOCK, priceFor } from './shop.ts';
import type { Wallet } from './shop.ts';

/**
 * DOM presentation for the sanctuary shop. The game owns all simulation and
 * gamepad polling: forward directional input to nav(), confirm to press(), and
 * cancel to close(). A successful onBuy should be followed by update() with
 * the new immutable wallet. This module has no game-loop or input imports.
 */

export type ShopPanelData = {
  wallet: Wallet;
  cycle: number;
  merchantName: string;
  greeting: string;
};

export type ShopPanelOptions = {
  onBuy: (id: string) => void;
  onClose?: () => void;
};

const STYLE_ID = 'shopui-panel-style';
let styleUsers = 0;
let panelSequence = 0;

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

function acquireStyle(): void {
  styleUsers += 1;
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = STYLE_TEXT;
  document.head.append(style);
}

function releaseStyle(): void {
  styleUsers = Math.max(0, styleUsers - 1);
  if (styleUsers === 0) document.getElementById(STYLE_ID)?.remove();
}

const STYLE_TEXT = `
  .shopui-overlay, .shopui-overlay * { box-sizing: border-box; }
  .shopui-overlay {
    position: fixed; inset: 0; z-index: 60; display: grid; place-items: center;
    padding: max(16px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right))
      max(16px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
    color: #f4e6c8; background: #090d16e8;
    font-family: system-ui, "Segoe UI", sans-serif; text-shadow: 0 1px 2px #090b10;
  }
  .shopui-overlay[hidden] { display: none; }
  .shopui-dialog {
    display: flex; flex-direction: column; width: min(980px, 96vw); max-height: 92vh;
    overflow: hidden; background: #141926; border: 2px solid #e2b15a;
    box-shadow: 0 18px 48px #000000aa; animation: shopui-panel-in 150ms ease-out;
  }
  .shopui-head {
    display: flex; align-items: flex-start; justify-content: space-between; gap: 16px;
    padding: 18px 20px 12px; border-bottom: 1px solid #3c4b68; background: #182032;
  }
  .shopui-head-text { min-width: 0; }
  .shopui-kicker { margin: 0 0 3px; color: #7ce8ff; font-size: 12px; letter-spacing: 0.14em; }
  .shopui-title { margin: 0; color: #ffe4a0; font-size: 25px; line-height: 1.2; overflow-wrap: anywhere; }
  .shopui-greeting { margin: 7px 0 0; color: #d5e0ee; font-size: 14px; line-height: 1.45; }
  .shopui-close, .shopui-item {
    font: inherit; cursor: pointer; color: #f4e6c8; text-shadow: inherit;
  }
  .shopui-close {
    flex: 0 0 auto; min-width: 72px; min-height: 44px; padding: 8px 12px;
    background: #20283c; border: 1px solid #7e98c0;
  }
  .shopui-close:hover { background: #2e3954; }
  .shopui-summary {
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
    flex-wrap: wrap; padding: 10px 20px; background: #0e131e; border-bottom: 1px solid #3c4b68;
  }
  .shopui-wallet { color: #ffbd75; font-size: 15px; font-weight: 800; font-variant-numeric: tabular-nums; }
  .shopui-price-note { color: #c5d5e6; font-size: 12px; }
  .shopui-stock {
    display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px;
    min-height: 0; padding: 14px 20px 18px; overflow-y: auto; overscroll-behavior: contain;
  }
  .shopui-item {
    display: flex; flex-direction: column; align-items: stretch; gap: 8px; min-width: 0;
    min-height: 156px; padding: 12px; text-align: left; background: #1a2132;
    border: 2px solid #556a8c; transition: border-color 120ms ease, background 120ms ease;
  }
  .shopui-item:hover:not(:disabled) { background: #232d45; border-color: #ffd978; }
  .shopui-item.shopui-selected { border-color: #7ce8ff; background: #243049; }
  .shopui-item:disabled { cursor: default; opacity: 0.62; }
  .shopui-item-top { display: grid; grid-template-columns: 34px minmax(0, 1fr); gap: 9px; align-items: center; }
  .shopui-icon {
    display: grid; place-items: center; width: 34px; height: 34px; color: #14100a;
    background: #ffd978; border: 1px solid #fff0be; font-size: 22px; line-height: 1;
    text-shadow: none;
  }
  .shopui-name { color: #ffe4a0; font-size: 15px; line-height: 1.25; overflow-wrap: anywhere; }
  .shopui-kind { display: block; margin-top: 2px; color: #9fd0ff; font-size: 11px; font-weight: 400; }
  .shopui-desc { flex: 1; margin: 0; color: #e4edf6; font-size: 13px; line-height: 1.4; }
  .shopui-item-bottom {
    display: flex; align-items: flex-end; justify-content: space-between; gap: 6px;
    flex-wrap: wrap; font-size: 12px; font-variant-numeric: tabular-nums;
  }
  .shopui-price { color: #ffbd75; font-size: 15px; font-weight: 800; }
  .shopui-price.shopui-unaffordable { color: #ff9b90; }
  .shopui-owned { color: #c5d5e6; }
  .shopui-shortage { width: 100%; color: #ff9b90; font-size: 11px; }
  .shopui-hint {
    margin: 0; padding: 9px 20px 11px; color: #d5deea; background: #0e131e;
    border-top: 1px solid #3c4b68; font-size: 12px; line-height: 1.4; text-align: center;
  }
  .shopui-close:focus-visible, .shopui-item:focus-visible {
    outline: 2px solid #7ce8ff; outline-offset: 2px;
  }
  @keyframes shopui-panel-in {
    from { opacity: 0; transform: translateY(8px); }
    to { opacity: 1; transform: translateY(0); }
  }
  @media (max-width: 760px) {
    .shopui-stock { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
  @media (max-width: 540px) {
    .shopui-overlay { padding: 8px; }
    .shopui-dialog { width: 100%; max-height: calc(100vh - 16px); }
    .shopui-head { padding: 12px; gap: 10px; }
    .shopui-title { font-size: 21px; }
    .shopui-summary { padding: 8px 12px; }
    .shopui-stock { grid-template-columns: 1fr; padding: 10px 12px; }
    .shopui-item { min-height: 0; }
    .shopui-hint { padding: 8px 12px; }
  }
  @media (prefers-reduced-motion: reduce) {
    .shopui-overlay, .shopui-overlay *, .shopui-overlay *::before, .shopui-overlay *::after {
      animation: none !important; transition: none !important; scroll-behavior: auto !important;
    }
  }
`;

/** A modal, keyboard/mouse/gamepad-friendly list of the current merchant stock. */
export class ShopPanel {
  private readonly onBuy: (id: string) => void;
  private readonly onClose: (() => void) | undefined;
  private readonly overlay: HTMLDivElement;
  private readonly dialog: HTMLElement;
  private readonly merchantName: HTMLHeadingElement;
  private readonly greeting: HTMLParagraphElement;
  private readonly wallet: HTMLSpanElement;
  private readonly stock: HTMLDivElement;
  private readonly closeButton: HTMLButtonElement;
  private readonly onDocumentKeyDown: (event: KeyboardEvent) => void;
  private readonly onOverlayKeyDown: (event: KeyboardEvent) => void;
  private readonly onOverlayClick: (event: MouseEvent) => void;
  private readonly onCloseClick: () => void;

  private data: ShopPanelData | null = null;
  private itemButtons: HTMLButtonElement[] = [];
  private selected = 0;
  private openFlag = false;
  private disposed = false;
  private previousFocus: HTMLElement | null = null;

  constructor(opts: ShopPanelOptions) {
    this.onBuy = opts.onBuy;
    this.onClose = opts.onClose;
    acquireStyle();

    const idPrefix = `shopui-panel-${++panelSequence}`;
    this.overlay = element('div', 'shopui-overlay');
    this.overlay.hidden = true;
    this.overlay.setAttribute('aria-hidden', 'true');

    this.dialog = element('section', 'shopui-dialog');
    this.dialog.setAttribute('role', 'dialog');
    this.dialog.setAttribute('aria-modal', 'true');
    this.dialog.setAttribute('aria-labelledby', `${idPrefix}-title`);
    this.dialog.setAttribute('aria-describedby', `${idPrefix}-greeting`);

    const head = element('header', 'shopui-head');
    const headText = element('div', 'shopui-head-text');
    headText.append(element('p', 'shopui-kicker', 'Sanctuary merchant'));
    this.merchantName = element('h2', 'shopui-title');
    this.merchantName.id = `${idPrefix}-title`;
    this.greeting = element('p', 'shopui-greeting');
    this.greeting.id = `${idPrefix}-greeting`;
    headText.append(this.merchantName, this.greeting);
    this.closeButton = element('button', 'shopui-close', 'Close');
    this.closeButton.type = 'button';
    this.closeButton.setAttribute('aria-label', 'Close shop');
    head.append(headText, this.closeButton);

    const summary = element('div', 'shopui-summary');
    this.wallet = element('span', 'shopui-wallet');
    this.wallet.setAttribute('role', 'status');
    this.wallet.setAttribute('aria-live', 'polite');
    this.wallet.setAttribute('aria-atomic', 'true');
    summary.append(this.wallet, element('span', 'shopui-price-note', 'Repeat purchases cost more'));

    this.stock = element('div', 'shopui-stock');
    this.stock.setAttribute('role', 'group');
    this.stock.setAttribute('aria-label', 'Merchant stock');
    const hint = element(
      'p',
      'shopui-hint',
      'Arrows or left stick choose · Enter or A buys · Esc closes',
    );
    this.dialog.append(head, summary, this.stock, hint);
    this.overlay.append(this.dialog);

    this.onDocumentKeyDown = (event: KeyboardEvent): void => {
      if (!this.openFlag || event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      this.close();
    };
    this.onOverlayKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Tab') this.trapTab(event);
    };
    this.onOverlayClick = (event: MouseEvent): void => {
      if (event.target === this.overlay) this.close();
    };
    this.onCloseClick = (): void => this.close();
    this.closeButton.addEventListener('click', this.onCloseClick);
    this.overlay.addEventListener('keydown', this.onOverlayKeyDown);
    this.overlay.addEventListener('click', this.onOverlayClick);
    document.body.append(this.overlay);
  }

  /** Show the shop, or replace its data without stealing focus if already open. */
  open(data: ShopPanelData): void {
    if (this.disposed) return;
    const wasOpen = this.openFlag;
    if (!wasOpen) {
      this.previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    this.data = data;
    this.openFlag = true;
    this.overlay.hidden = false;
    this.overlay.setAttribute('aria-hidden', 'false');
    this.render();
    document.addEventListener('keydown', this.onDocumentKeyDown);
    if (!wasOpen) this.focusSelected();
  }

  /** Refresh prices, owned counts, affordability and the wallet after a buy. */
  update(data: ShopPanelData): void {
    if (this.disposed) return;
    this.data = data;
    this.render();
  }

  /** Hide the shop, restore prior focus and notify the wiring layer once. */
  close(): void {
    if (!this.openFlag) return;
    this.openFlag = false;
    this.overlay.hidden = true;
    this.overlay.setAttribute('aria-hidden', 'true');
    document.removeEventListener('keydown', this.onDocumentKeyDown);
    const focus = this.previousFocus;
    this.previousFocus = null;
    if (focus?.isConnected) focus.focus({ preventScroll: true });
    this.onClose?.();
  }

  isOpen(): boolean {
    return this.openFlag && !this.disposed;
  }

  /** Move the roving selection; vertical steps follow the responsive columns. */
  nav(dx: number, dy: number): void {
    if (!this.openFlag || !this.data) return;
    let step = 0;
    if (dx !== 0 && Math.abs(dx) >= Math.abs(dy)) step = Math.sign(dx);
    else if (dy !== 0) step = Math.sign(dy) * this.columnCount();
    if (step === 0) return;

    const available = STOCK.map((_, index) => index).filter((index) => !this.isSoldOut(index));
    if (available.length === 0) {
      this.selected = -1;
      this.closeButton.focus({ preventScroll: true });
      return;
    }
    if (this.selected < 0 || !available.includes(this.selected)) {
      this.select(step > 0 ? available[0]! : available[available.length - 1]!, true);
      return;
    }

    let candidate = this.selected;
    for (let count = 0; count < STOCK.length; count += 1) {
      candidate = (candidate + step + STOCK.length) % STOCK.length;
      if (!this.isSoldOut(candidate)) {
        this.select(candidate, true);
        return;
      }
    }
  }

  /** Ask the wiring layer to buy the selected item; the model remains authoritative. */
  press(): void {
    if (!this.openFlag || this.selected < 0 || this.isSoldOut(this.selected)) return;
    const item = STOCK[this.selected];
    if (item) this.onBuy(item.id);
  }

  /** Remove the panel, its global Esc listener and its shared stylesheet. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.openFlag = false;
    document.removeEventListener('keydown', this.onDocumentKeyDown);
    this.closeButton.removeEventListener('click', this.onCloseClick);
    this.overlay.removeEventListener('keydown', this.onOverlayKeyDown);
    this.overlay.removeEventListener('click', this.onOverlayClick);
    this.overlay.remove();
    this.itemButtons = [];
    this.data = null;
    this.previousFocus = null;
    releaseStyle();
  }

  private columnCount(): number {
    if (typeof window.matchMedia === 'function') {
      if (window.matchMedia('(max-width: 540px)').matches) return 1;
      if (window.matchMedia('(max-width: 760px)').matches) return 2;
    }
    return 3;
  }

  private isSoldOut(index: number): boolean {
    const item = STOCK[index];
    if (!item || !this.data) return true;
    return (this.data.wallet.bought[item.id] ?? 0) >= item.max;
  }

  private select(index: number, focus: boolean): void {
    this.selected = index;
    for (let i = 0; i < this.itemButtons.length; i += 1) {
      const button = this.itemButtons[i]!;
      const selected = i === index && !button.disabled;
      button.classList.toggle('shopui-selected', selected);
      button.tabIndex = selected ? 0 : -1;
      if (selected) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    }
    if (focus) this.focusSelected();
  }

  private focusSelected(): void {
    const button = this.selected >= 0 ? this.itemButtons[this.selected] : undefined;
    if (button && !button.disabled) {
      button.focus({ preventScroll: true });
      if (typeof button.scrollIntoView === 'function') {
        button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    } else {
      this.closeButton.focus({ preventScroll: true });
    }
  }

  private trapTab(event: KeyboardEvent): void {
    const buttons = Array.from(
      this.dialog.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'),
    ).filter((button) => button.tabIndex >= 0);
    if (buttons.length === 0) {
      event.preventDefault();
      return;
    }
    const first = buttons[0]!;
    const last = buttons[buttons.length - 1]!;
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !this.dialog.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  private render(): void {
    if (!this.data) return;
    const data = this.data;
    const restoreListFocus = this.openFlag && this.stock.contains(document.activeElement);
    this.merchantName.textContent = data.merchantName;
    this.greeting.textContent = data.greeting;
    this.wallet.textContent = `${data.wallet.shards} Ember shards`;

    if (this.selected < 0 || this.isSoldOut(this.selected)) {
      this.selected = STOCK.findIndex((_, index) => !this.isSoldOut(index));
    }

    const fragment = document.createDocumentFragment();
    const buttons: HTMLButtonElement[] = [];
    for (let index = 0; index < STOCK.length; index += 1) {
      const item = STOCK[index]!;
      const owned = data.wallet.bought[item.id] ?? 0;
      const price = priceFor(item, data.cycle, owned);
      const soldOut = owned >= item.max;
      const affordable = data.wallet.shards >= price;
      const button = element('button', 'shopui-item');
      button.type = 'button';
      button.disabled = soldOut;
      button.tabIndex = index === this.selected && !soldOut ? 0 : -1;
      button.dataset.itemId = item.id;
      button.classList.toggle('shopui-selected', index === this.selected && !soldOut);
      if (index === this.selected && !soldOut) button.setAttribute('aria-current', 'true');

      const top = element('div', 'shopui-item-top');
      const icon = element('span', 'shopui-icon', item.icon);
      icon.setAttribute('aria-hidden', 'true');
      const nameWrap = element('div', 'shopui-name-wrap');
      nameWrap.append(
        element('strong', 'shopui-name', item.name),
        element('span', 'shopui-kind', item.kind),
      );
      top.append(icon, nameWrap);

      const bottom = element('div', 'shopui-item-bottom');
      const priceClass = affordable || soldOut ? 'shopui-price' : 'shopui-price shopui-unaffordable';
      bottom.append(
        element('span', priceClass, soldOut ? 'Sold out' : `${price} ◆`),
        element('span', 'shopui-owned', `Owned ${owned} / ${item.max}`),
      );
      if (!affordable && !soldOut) {
        bottom.append(element('span', 'shopui-shortage', `Need ${price - data.wallet.shards} more`));
      }
      button.append(top, element('p', 'shopui-desc', item.desc), bottom);
      button.addEventListener('focus', () => {
        if (this.selected !== index) this.select(index, false);
      });
      button.addEventListener('click', () => {
        if (!this.openFlag || this.disposed) return;
        this.select(index, false);
        this.onBuy(item.id);
      });
      buttons.push(button);
      fragment.append(button);
    }
    this.stock.replaceChildren(fragment);
    this.itemButtons = buttons;
    if (restoreListFocus) this.focusSelected();
  }
}
