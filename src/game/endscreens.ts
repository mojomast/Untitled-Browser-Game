import { ACHIEVEMENTS, CREDITS, rank, statsRows } from './achievements';
import type { Achievement, RunStats } from './achievements';
import { HoldSkip } from './qol';
import { HoldRing } from './qolui';

export type Screen = {
  press(): void;
  done: Promise<void>;
  dispose(): void;
  move?(direction: -1 | 1): void;
  hold?(held: boolean): void;
};

export type StatsChoice = 'ngplus' | 'title';

type ScreenOptions = {
  clickToPress?: boolean;
  holdToSkip?: boolean;
  onDispose?: () => void;
};

type ToastRecord = {
  element: HTMLDivElement;
  timer: number;
  releaseStyle: () => void;
};

const STYLE_ID = 'lf-ends-style';
const STYLE_TEXT = `
.lf-ends-screen,
.lf-ends-screen * {
  box-sizing: border-box;
}
.lf-ends-screen {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: grid;
  place-items: center;
  padding: max(18px, env(safe-area-inset-top)) max(14px, env(safe-area-inset-right))
    max(18px, env(safe-area-inset-bottom)) max(14px, env(safe-area-inset-left));
  overflow: auto;
  background: #272033;
  color: #272033;
  font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;
  outline: none;
}
.lf-ends-slide-screen {
  padding-top: clamp(64px, 15vh, 150px);
  padding-bottom: clamp(64px, 15vh, 150px);
  background: #171220;
}
.lf-ends-ending {
  background: #2b1a26;
}
.lf-ends-card {
  width: min(620px, 100%);
  max-height: calc(100vh - 36px);
  overflow: auto;
  padding: clamp(20px, 4vw, 34px);
  border: 1px solid rgba(39, 32, 51, 0.18);
  border-radius: 20px;
  background: #fff8ee;
  box-shadow: 0 22px 60px rgba(20, 14, 30, 0.34);
  text-align: center;
}
.lf-ends-wide {
  width: min(860px, 100%);
}
.lf-ends-slide-card {
  width: min(760px, 100%);
  padding: clamp(28px, 5vw, 52px);
}
.lf-ends-ending .lf-ends-card {
  background: #fff2dc;
  border-color: #c99055;
}
.lf-ends-kicker {
  margin: 0 0 8px;
  color: #675571;
  font: 600 12px/1.4 ui-sans-serif, system-ui, -apple-system, sans-serif;
  letter-spacing: 0.08em;
}
.lf-ends-title {
  margin: 0 0 14px;
  color: #272033;
  font: 400 clamp(28px, 5vw, 40px)/1.15 Georgia, 'Iowan Old Style', Palatino, serif;
}
.lf-ends-copy {
  margin: 0 0 16px;
  color: #41364c;
  font: 15px/1.55 Georgia, 'Iowan Old Style', Palatino, serif;
}
.lf-ends-slide-text {
  min-height: 3.2em;
  display: grid;
  place-items: center;
  margin: 0;
  color: #272033;
  font: 400 clamp(21px, 3.4vw, 32px)/1.55 Georgia, 'Iowan Old Style', Palatino, serif;
}
.lf-ends-hint {
  margin: 20px 0 0;
  color: #5c5067;
  font: 12px/1.5 ui-sans-serif, system-ui, -apple-system, sans-serif;
}
.lf-ends-fade {
  animation: lf-ends-fade 360ms ease-out both;
}
.lf-ends-button-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  margin-top: 20px;
}
.lf-ends-button {
  appearance: none;
  min-height: 44px;
  padding: 11px 20px;
  border: 1px solid rgba(39, 32, 51, 0.28);
  border-radius: 999px;
  background: #fffdf8;
  color: #272033;
  cursor: pointer;
  font: 600 14px/1.2 ui-sans-serif, system-ui, -apple-system, sans-serif;
}
.lf-ends-button:hover {
  background: #ffffff;
  border-color: #272033;
}
.lf-ends-button:focus-visible {
  outline: 3px solid #c4552a;
  outline-offset: 3px;
}
.lf-ends-primary {
  background: #272033;
  color: #fff8ee;
  border-color: #272033;
}
.lf-ends-primary:hover {
  background: #493a5c;
  color: #ffffff;
}
.lf-ends-rank {
  display: grid;
  place-items: center;
  width: 92px;
  height: 92px;
  margin: 0 auto 14px;
  border: 3px solid #9b5a2e;
  border-radius: 50%;
  background: #eab954;
  color: #272033;
  box-shadow: 0 8px 22px rgba(155, 90, 46, 0.24);
  font: 700 56px/1 Georgia, 'Iowan Old Style', Palatino, serif;
}
.lf-ends-stats {
  width: 100%;
  margin: 16px 0;
  border-collapse: collapse;
  color: #272033;
  text-align: left;
  font: 13px/1.35 ui-sans-serif, system-ui, -apple-system, sans-serif;
}
.lf-ends-stats th,
.lf-ends-stats td {
  padding: 7px 10px;
  border-bottom: 1px solid rgba(39, 32, 51, 0.13);
}
.lf-ends-stats th {
  font-weight: 500;
}
.lf-ends-stats td {
  text-align: right;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.lf-ends-completion {
  margin: 12px 0;
  color: #272033;
  font: 600 14px/1.4 ui-sans-serif, system-ui, -apple-system, sans-serif;
}
.lf-ends-progress {
  height: 10px;
  margin-top: 6px;
  overflow: hidden;
  border: 1px solid rgba(39, 32, 51, 0.28);
  border-radius: 999px;
  background: #e8dfd3;
}
.lf-ends-progress-fill {
  height: 100%;
  background: #4fb890;
}
.lf-ends-unlocks {
  margin: 16px 0 0;
  padding: 14px;
  border: 1px solid rgba(155, 90, 46, 0.32);
  border-radius: 14px;
  background: #fff0c9;
  text-align: left;
}
.lf-ends-unlocks h3,
.lf-ends-achievement-title {
  margin: 0 0 8px;
  color: #272033;
  font: 600 17px/1.3 Georgia, 'Iowan Old Style', Palatino, serif;
}
.lf-ends-unlock-line {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 0;
  color: #41364c;
  font: 13px/1.4 ui-sans-serif, system-ui, -apple-system, sans-serif;
}
.lf-ends-achievement-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin-top: 16px;
  text-align: left;
}
.lf-ends-achievement {
  display: grid;
  grid-template-columns: 38px minmax(0, 1fr);
  gap: 10px;
  min-height: 112px;
  padding: 13px;
  border: 1px solid rgba(39, 32, 51, 0.17);
  border-radius: 14px;
  background: #fffcf7;
}
.lf-ends-locked {
  background: #eee8e1;
  color: #5c5067;
}
.lf-ends-achievement-icon {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border-radius: 11px;
  background: #f3d58e;
  color: #272033;
  font: 22px/1 Georgia, serif;
}
.lf-ends-locked .lf-ends-achievement-icon {
  background: #d8cfd9;
}
.lf-ends-achievement-title {
  margin-bottom: 4px;
  font-size: 15px;
}
.lf-ends-achievement-desc {
  margin: 0;
  color: #51445c;
  font: 12px/1.4 ui-sans-serif, system-ui, -apple-system, sans-serif;
}
.lf-ends-achievement-state {
  display: block;
  margin-top: 6px;
  color: #675571;
  font: 600 11px/1.3 ui-sans-serif, system-ui, -apple-system, sans-serif;
}
.lf-ends-credits-card {
  width: min(680px, 100%);
  overflow: hidden;
}
.lf-ends-credits-viewport {
  position: relative;
  height: min(52vh, 460px);
  min-height: 220px;
  overflow: hidden;
  border-top: 1px solid rgba(39, 32, 51, 0.13);
  border-bottom: 1px solid rgba(39, 32, 51, 0.13);
  background: #fff8ee;
}
.lf-ends-credits-roll {
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  will-change: transform;
}
.lf-ends-credit {
  padding: 16px 8px;
}
.lf-ends-credit-role {
  margin: 0 0 5px;
  color: #272033;
  font: 600 18px/1.35 Georgia, 'Iowan Old Style', Palatino, serif;
}
.lf-ends-credit-name {
  margin: 0 auto;
  max-width: 500px;
  color: #51445c;
  font: 13px/1.5 ui-sans-serif, system-ui, -apple-system, sans-serif;
}
.lf-ends-toasts {
  position: fixed;
  right: max(16px, env(safe-area-inset-right));
  bottom: max(16px, env(safe-area-inset-bottom));
  z-index: 70;
  display: grid;
  gap: 9px;
  width: min(340px, calc(100vw - 32px));
  pointer-events: none;
}
.lf-ends-toast {
  display: grid;
  grid-template-columns: 42px minmax(0, 1fr);
  gap: 11px;
  padding: 13px 15px;
  border: 1px solid #c18b3f;
  border-radius: 14px;
  background: #fff4d8;
  color: #272033;
  box-shadow: 0 10px 30px rgba(39, 32, 51, 0.28);
  animation: lf-ends-toast-in 180ms ease-out both;
}
.lf-ends-toast-label {
  margin: 0 0 3px;
  color: #675571;
  font: 600 11px/1.3 ui-sans-serif, system-ui, -apple-system, sans-serif;
}
.lf-ends-toast-title {
  margin: 0;
  color: #272033;
  font: 600 16px/1.3 Georgia, 'Iowan Old Style', Palatino, serif;
}
@keyframes lf-ends-fade {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes lf-ends-toast-in {
  from { opacity: 0; transform: translateX(16px); }
  to { opacity: 1; transform: translateX(0); }
}
@media (max-width: 620px) {
  .lf-ends-achievement-grid {
    grid-template-columns: 1fr;
  }
  .lf-ends-card {
    padding: 20px;
  }
}
.lf-qol-hold { z-index: 72; }
@media (prefers-reduced-motion: reduce) {
  .lf-ends-fade,
  .lf-ends-toast {
    animation: none;
  }
  .lf-ends-credits-roll {
    will-change: auto;
  }
}
`;

let styleUsers = 0;
let injectedStyle: HTMLStyleElement | null = null;
let toastStack: HTMLDivElement | null = null;
const toastRecords: ToastRecord[] = [];

function acquireStyle(): () => void {
  if (!document.getElementById(STYLE_ID)) {
    injectedStyle = document.createElement('style');
    injectedStyle.id = STYLE_ID;
    injectedStyle.textContent = STYLE_TEXT;
    document.head.append(injectedStyle);
  }
  styleUsers += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    styleUsers = Math.max(0, styleUsers - 1);
    if (styleUsers === 0 && injectedStyle) {
      injectedStyle.remove();
      injectedStyle = null;
    }
  };
}

function makeOverlay(label: string, className = ''): HTMLDivElement {
  const root = document.createElement('div');
  root.className = `lf-ends-screen ${className}`.trim();
  root.tabIndex = 0;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', label);
  return root;
}

function makeElement<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function makeButton(label: string, primary = false): HTMLButtonElement {
  const button = makeElement('button', `lf-ends-button${primary ? ' lf-ends-primary' : ''}`, label);
  button.type = 'button';
  return button;
}

function makeScreen(
  root: HTMLDivElement,
  onPress: (dismiss: () => void) => void,
  options: ScreenOptions = {},
): Screen {
  const releaseStyle = acquireStyle();
  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const holdSkip = options.holdToSkip ? new HoldSkip(1) : null;
  const holdRing = options.holdToSkip ? new HoldRing() : null;
  const heldKeys = new Set<string>();
  let externalHeld = false;
  let pointerHeld = false;
  let holdFrame = 0;
  let previousHoldTime = 0;
  let disposed = false;
  let resolveDone: () => void = () => undefined;
  const done = new Promise<void>((resolve) => {
    resolveDone = resolve;
  });

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    if (holdFrame !== 0) window.cancelAnimationFrame(holdFrame);
    root.removeEventListener('keydown', onKeyDown);
    root.removeEventListener('keyup', onKeyUp);
    root.removeEventListener('pointerdown', onPointerDown);
    root.removeEventListener('pointerup', onPointerUp);
    root.removeEventListener('pointercancel', onPointerUp);
    root.removeEventListener('click', onClick);
    window.removeEventListener('blur', onBlur);
    holdRing?.dispose();
    options.onDispose?.();
    root.remove();
    releaseStyle();
    if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    resolveDone();
  };
  const dismiss = () => dispose();
  const press = () => {
    if (!disposed) onPress(dismiss);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const skipKey = event.code === 'Escape' || event.code === 'Enter' || event.code === 'NumpadEnter' || event.code === 'Space';
    if (holdSkip && skipKey) heldKeys.add(event.code);
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (!holdSkip) dispose();
      return;
    }
    if (!event.repeat && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      event.stopPropagation();
      press();
    }
  };
  const onKeyUp = (event: KeyboardEvent) => {
    heldKeys.delete(event.code);
  };
  const onPointerDown = (event: PointerEvent) => {
    if (!holdSkip || event.button !== 0) return;
    pointerHeld = true;
    root.setPointerCapture(event.pointerId);
  };
  const onPointerUp = () => {
    pointerHeld = false;
  };
  const onBlur = () => {
    heldKeys.clear();
    pointerHeld = false;
    externalHeld = false;
  };
  const onClick = (event: MouseEvent) => {
    if (event.button === 0) press();
  };

  root.addEventListener('keydown', onKeyDown);
  root.addEventListener('keyup', onKeyUp);
  root.addEventListener('pointerdown', onPointerDown);
  root.addEventListener('pointerup', onPointerUp);
  root.addEventListener('pointercancel', onPointerUp);
  window.addEventListener('blur', onBlur);
  if (options.clickToPress !== false) root.addEventListener('click', onClick);
  document.body.append(root);
  root.focus({ preventScroll: true });
  if (holdSkip && holdRing) {
    const tick = (time: number) => {
      if (disposed) return;
      if (previousHoldTime === 0) previousHoldTime = time;
      const dt = Math.min(0.05, Math.max(0, (time - previousHoldTime) / 1000));
      previousHoldTime = time;
      const fired = holdSkip.update(dt, externalHeld || pointerHeld || heldKeys.size > 0);
      if (fired) {
        dispose();
        return;
      }
      if (holdSkip.progress > 0) holdRing.set(holdSkip.progress);
      else holdRing.hide();
      holdFrame = window.requestAnimationFrame(tick);
    };
    holdFrame = window.requestAnimationFrame(tick);
  }
  const screen: Screen = { press, done, dispose };
  if (holdSkip) screen.hold = (held: boolean): void => {
    externalHeld = held;
  };
  return screen;
}

function showSlides(lines: readonly string[], ending: boolean, holdToSkip: boolean): Screen {
  const root = makeOverlay(ending ? 'Ending' : 'Introduction', `lf-ends-slide-screen${ending ? ' lf-ends-ending' : ''}`);
  const card = makeElement('section', 'lf-ends-card lf-ends-slide-card');
  const kicker = makeElement('p', 'lf-ends-kicker', ending ? 'The garden rests' : 'Little Fox Neon');
  const text = makeElement('p', 'lf-ends-slide-text lf-ends-fade');
  text.setAttribute('aria-live', 'polite');
  const progress = makeElement('p', 'lf-ends-hint');
  const hint = makeElement(
    'p',
    'lf-ends-hint',
    holdToSkip ? 'Press to continue · hold Enter, Space, A, or Esc for 1 second to skip' : 'Enter, Space, or click to continue · Esc to skip',
  );
  card.append(kicker, text, progress, hint);
  root.append(card);
  let index = 0;

  const render = () => {
    text.classList.remove('lf-ends-fade');
    void text.offsetWidth;
    text.textContent = lines[index] ?? '';
    progress.textContent = lines.length > 0 ? `${index + 1} of ${lines.length}` : '';
    text.classList.add('lf-ends-fade');
  };
  render();
  const screen = makeScreen(root, (dismiss) => {
    if (index + 1 >= lines.length) {
      dismiss();
      return;
    }
    index += 1;
    render();
  }, { holdToSkip });
  if (lines.length === 0) queueMicrotask(screen.dispose);
  return screen;
}

/** Shows letterboxed introductory slides; Escape skips the entire sequence. */
export function showIntro(lines: readonly string[], options: { holdToSkip?: boolean } = {}): Screen {
  return showSlides(lines, false, options.holdToSkip === true);
}

/** Shows the ending with the same controls and a warmer paper palette. */
export function showEnding(lines: readonly string[], options: { holdToSkip?: boolean } = {}): Screen {
  return showSlides(lines, true, options.holdToSkip === true);
}

/** Scrolls credits slowly; presses accelerate the roll and Escape closes it. */
export function showCredits(
  rows: readonly { role: string; name: string }[] = CREDITS,
  options: { holdToSkip?: boolean } = {},
): Screen {
  const root = makeOverlay('Credits');
  const card = makeElement('section', 'lf-ends-card lf-ends-credits-card');
  const title = makeElement('h2', 'lf-ends-title', 'Little Fox Neon');
  const viewport = makeElement('div', 'lf-ends-credits-viewport');
  const roll = makeElement('div', 'lf-ends-credits-roll');
  for (const row of rows) {
    const credit = makeElement('section', 'lf-ends-credit');
    credit.append(
      makeElement('h3', 'lf-ends-credit-role', row.role),
      makeElement('p', 'lf-ends-credit-name', row.name),
    );
    roll.append(credit);
  }
  viewport.append(roll);
  const hint = makeElement(
    'p',
    'lf-ends-hint',
    options.holdToSkip ? 'Press to scroll faster · hold confirm or Esc for 1 second to finish' : 'Enter, Space, or click to scroll faster · Esc to finish',
  );
  const continueButton = makeButton('Continue', true);
  continueButton.hidden = true;
  const buttons = makeElement('div', 'lf-ends-button-row');
  buttons.append(continueButton);
  card.append(title, viewport, hint, buttons);
  root.append(card);

  const reducedMotion =
    window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('reduced-motion');
  let speed = 28;
  let offset = reducedMotion ? 0 : viewport.clientHeight;
  let previousTime = 0;
  let animationFrame = 0;
  let atEnd = false;
  let screen: Screen | null = null;

  const endOffset = () => viewport.clientHeight - roll.scrollHeight - 32;
  const completeScroll = () => {
    atEnd = true;
    animationFrame = 0;
    offset = reducedMotion ? 0 : endOffset();
    roll.style.transform = reducedMotion ? 'none' : `translateY(${offset}px)`;
    hint.textContent = 'Thank you for playing · Enter, Space, or click to finish';
    continueButton.hidden = false;
  };
  const tick = (time: number) => {
    if (atEnd) return;
    if (previousTime === 0) previousTime = time;
    const delta = Math.min(0.05, Math.max(0, (time - previousTime) / 1000));
    previousTime = time;
    offset -= speed * delta;
    if (offset <= endOffset()) {
      completeScroll();
      return;
    }
    roll.style.transform = `translateY(${offset}px)`;
    animationFrame = window.requestAnimationFrame(tick);
  };

  screen = makeScreen(
    root,
    (dismiss) => {
      if (atEnd) {
        dismiss();
        return;
      }
      speed = Math.min(224, speed * 2);
      hint.textContent = 'Scrolling faster · Press again for more speed · Esc to finish';
    },
    {
      holdToSkip: options.holdToSkip === true,
      onDispose: () => {
        if (animationFrame !== 0) window.cancelAnimationFrame(animationFrame);
      },
    },
  );
  continueButton.addEventListener('click', () => screen?.dispose());
  if (reducedMotion) {
    viewport.style.overflowY = 'auto';
    completeScroll();
  } else {
    roll.style.transform = `translateY(${offset}px)`;
    animationFrame = window.requestAnimationFrame(tick);
  }
  return screen;
}

/** Presents run results and resolves both promises after a New Game+ or Title choice. */
export function showStats(
  s: RunStats,
  extra: { completion: number; newAchievements: readonly string[] },
): Screen & { choice: Promise<StatsChoice> } {
  const root = makeOverlay('Run results');
  const card = makeElement('section', 'lf-ends-card');
  const rankLetter = rank(s);
  const rankBadge = makeElement('div', 'lf-ends-rank', rankLetter);
  rankBadge.setAttribute('aria-label', `Rank ${rankLetter}`);
  const kicker = makeElement('p', 'lf-ends-kicker', 'Run complete');
  const title = makeElement('h2', 'lf-ends-title', 'The garden remembers');
  card.append(rankBadge, kicker, title);

  const completion = Number.isFinite(extra.completion) ? Math.min(100, Math.max(0, extra.completion)) : 0;
  const completionText = makeElement('div', 'lf-ends-completion', `Garden completion · ${Math.round(completion)}%`);
  const progress = makeElement('div', 'lf-ends-progress');
  progress.setAttribute('role', 'progressbar');
  progress.setAttribute('aria-label', 'Garden completion');
  progress.setAttribute('aria-valuemin', '0');
  progress.setAttribute('aria-valuemax', '100');
  progress.setAttribute('aria-valuenow', String(Math.round(completion)));
  const progressFill = makeElement('div', 'lf-ends-progress-fill');
  progressFill.style.width = `${completion}%`;
  progress.append(progressFill);
  completionText.append(progress);
  card.append(completionText);

  const table = makeElement('table', 'lf-ends-stats');
  const body = document.createElement('tbody');
  for (const [label, value] of statsRows(s)) {
    const row = document.createElement('tr');
    const heading = makeElement('th', '', label);
    heading.scope = 'row';
    row.append(heading, makeElement('td', '', value));
    body.append(row);
  }
  table.append(body);
  card.append(table);

  const newIds = new Set(extra.newAchievements);
  const earned = ACHIEVEMENTS.filter((achievement) => newIds.has(achievement.id));
  if (earned.length > 0) {
    const unlocks = makeElement('section', 'lf-ends-unlocks');
    unlocks.append(makeElement('h3', '', 'New achievements'));
    for (const achievement of earned) {
      const line = makeElement('div', 'lf-ends-unlock-line');
      const icon = makeElement('span', '', achievement.icon);
      icon.setAttribute('aria-hidden', 'true');
      line.append(icon, makeElement('span', '', achievement.title));
      unlocks.append(line);
    }
    card.append(unlocks);
  }

  const newGameButton = makeButton('New Game+', true);
  const titleButton = makeButton('Title');
  const buttons = makeElement('div', 'lf-ends-button-row');
  buttons.append(newGameButton, titleButton);
  const hint = makeElement('p', 'lf-ends-hint', 'Arrow keys choose · Enter or Space confirms · Esc returns to title');
  card.append(buttons, hint);
  root.append(card);

  let chosen = false;
  let resolveChoice: (value: StatsChoice) => void = () => undefined;
  const choice = new Promise<StatsChoice>((resolve) => {
    resolveChoice = resolve;
  });
  let screen: (Screen & { choice: Promise<StatsChoice> }) | null = null;
  const choose = (value: StatsChoice) => {
    if (chosen) return;
    chosen = true;
    resolveChoice(value);
    screen?.dispose();
  };
  const move = (direction: -1 | 1) => {
    (direction < 0 ? newGameButton : titleButton).focus({ preventScroll: true });
  };
  const onNavigate = (event: KeyboardEvent) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault();
      move(-1);
    } else if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault();
      move(1);
    }
  };
  root.addEventListener('keydown', onNavigate);
  newGameButton.addEventListener('click', () => choose('ngplus'));
  titleButton.addEventListener('click', () => choose('title'));

  const base = makeScreen(
    root,
    () => choose(document.activeElement === titleButton ? 'title' : 'ngplus'),
    {
      clickToPress: false,
      onDispose: () => {
        root.removeEventListener('keydown', onNavigate);
        if (!chosen) {
          chosen = true;
          resolveChoice('title');
        }
      },
    },
  );
  screen = { press: base.press, done: base.done, dispose: base.dispose, move, choice };
  newGameButton.focus({ preventScroll: true });
  return screen;
}

/** Shows a dismissible achievement grid, concealing locked hidden challenges. */
export function showAchievementsList(unlocked: readonly string[]): Screen {
  const root = makeOverlay('Achievements');
  const card = makeElement('section', 'lf-ends-card lf-ends-wide');
  const kicker = makeElement('p', 'lf-ends-kicker', 'Little Fox Neon');
  const title = makeElement('h2', 'lf-ends-title', 'Achievements');
  const grid = makeElement('div', 'lf-ends-achievement-grid');
  const owned = new Set(unlocked);

  for (const achievement of ACHIEVEMENTS) {
    const isUnlocked = owned.has(achievement.id);
    const isHidden = achievement.hidden === true && !isUnlocked;
    const item = makeElement('article', `lf-ends-achievement${isUnlocked ? '' : ' lf-ends-locked'}`);
    const icon = makeElement('div', 'lf-ends-achievement-icon', isHidden ? '?' : achievement.icon);
    icon.setAttribute('aria-hidden', 'true');
    const copy = makeElement('div', '');
    copy.append(
      makeElement('h3', 'lf-ends-achievement-title', isHidden ? '???' : achievement.title),
      makeElement(
        'p',
        'lf-ends-achievement-desc',
        isHidden ? 'A hidden challenge. Keep exploring to reveal it.' : achievement.desc,
      ),
      makeElement(
        'span',
        'lf-ends-achievement-state',
        isUnlocked ? 'Unlocked' : isHidden ? 'Hidden' : 'Locked',
      ),
    );
    item.append(icon, copy);
    grid.append(item);
  }

  const closeButton = makeButton('Close', true);
  const buttons = makeElement('div', 'lf-ends-button-row');
  buttons.append(closeButton);
  card.append(kicker, title, grid, buttons);
  root.append(card);
  const screen = makeScreen(root, (dismiss) => dismiss());
  closeButton.addEventListener('click', screen.dispose);
  closeButton.focus({ preventScroll: true });
  return screen;
}

function removeToast(record: ToastRecord): void {
  const index = toastRecords.indexOf(record);
  if (index < 0) return;
  toastRecords.splice(index, 1);
  window.clearTimeout(record.timer);
  record.element.remove();
  record.releaseStyle();
  if (toastRecords.length === 0 && toastStack) {
    toastStack.remove();
    toastStack = null;
  }
}

function ensureToastStack(): HTMLDivElement {
  if (toastStack) return toastStack;
  toastStack = makeElement('div', 'lf-ends-toasts');
  toastStack.setAttribute('role', 'status');
  toastStack.setAttribute('aria-live', 'polite');
  toastStack.setAttribute('aria-relevant', 'additions');
  document.body.append(toastStack);
  return toastStack;
}

/** Adds a three-second corner toast, removing the oldest when three are visible. */
export function showAchievementToast(a: Achievement): void {
  const releaseStyle = acquireStyle();
  const stack = ensureToastStack();
  const toast = makeElement('div', 'lf-ends-toast');
  const icon = makeElement('div', 'lf-ends-achievement-icon', a.icon);
  icon.setAttribute('aria-hidden', 'true');
  const copy = makeElement('div', '');
  copy.append(makeElement('p', 'lf-ends-toast-label', 'Achievement unlocked'), makeElement('p', 'lf-ends-toast-title', a.title));
  toast.append(icon, copy);
  stack.append(toast);

  const record: ToastRecord = { element: toast, timer: 0, releaseStyle };
  toastRecords.push(record);
  while (toastRecords.length > 3) removeToast(toastRecords[0]);
  record.timer = window.setTimeout(() => removeToast(record), 3000);
}
