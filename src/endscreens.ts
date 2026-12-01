import { ACHIEVEMENTS, CREDITS, rank, statsRows } from './achievements.ts';
import type { Achievement, RunStats } from './achievements.ts';
import { HoldSkip } from './qol.ts';
import { HoldRing } from './qolui.ts';

export type Screen = {
  /** The host routes its confirm/gamepad action here; this module never polls a pad. */
  press(): void;
  /** Optional hold-to-skip stream for cutscenes. `held` is the confirm input. */
  hold?(dt: number, held: boolean): void;
  /** Resolves after the screen is dismissed and all of its DOM is removed. */
  done: Promise<void>;
};

export type CutsceneOptions = {
  /** When false (or omitted) a single press skips as before. */
  holdToSkip?: boolean;
  reducedMotion?: boolean;
};

export type StatsChoice = 'ngplus' | 'title';

type ScreenSession = {
  root: HTMLDivElement;
  screen: Screen;
  finish(): void;
  setPress(handler: () => void): void;
  setEscape(handler: () => void): void;
  addCleanup(cleanup: () => void): void;
};

const STYLE_ID = 'pk-ends-style';
let styleReferences = 0;

const STYLE_TEXT = `
.pk-ends-screen {
  position: fixed; inset: 0; z-index: 60; box-sizing: border-box;
  display: grid; place-items: center; padding: max(16px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) max(16px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
  overflow: hidden; color: #f4e6c8; background: #080c14f5;
  font-family: system-ui, "Segoe UI", sans-serif; line-height: 1.45;
  text-shadow: 0 1px 2px #090b10; animation: pk-ends-screen-in 240ms ease-out both;
}
.pk-ends-screen *, .pk-ends-screen *::before, .pk-ends-screen *::after { box-sizing: border-box; }
.pk-ends-screen button { font: inherit; min-height: 44px; cursor: pointer; }
.pk-ends-screen button:focus-visible, .pk-ends-screen:focus-visible {
  outline: 2px solid #7ce8ff; outline-offset: 3px;
}
.pk-ends-panel {
  width: min(760px, 96vw); max-height: 94vh; overflow: auto;
  padding: clamp(16px, 3vw, 28px); color: #f4e6c8; background: #141926;
  border: 2px solid #e2b15a; box-shadow: 0 18px 48px #000000aa;
}
.pk-ends-kicker {
  margin: 0 0 6px; color: #7ce8ff; font-size: 12px; font-weight: 700; letter-spacing: 0.18em;
}
.pk-ends-heading { margin: 0 0 12px; color: #ffe4a0; font-size: clamp(24px, 4vw, 36px); line-height: 1.15; }
.pk-ends-copy { margin: 0 0 12px; color: #d5e0ee; font-size: 14px; }
.pk-ends-hint { margin: 12px 0 0; color: #c5d5e6; font-size: 12px; text-align: center; }
.pk-ends-button {
  padding: 9px 18px; color: #f4e6c8; background: #20283c;
  border: 1px solid #7e98c0; font-weight: 700;
}
.pk-ends-button:hover { background: #2e3954; }
.pk-ends-button.pk-ends-primary {
  color: #14100a; background: #ffd978; border: 2px solid #fff0be;
}
.pk-ends-button.pk-ends-primary:hover { background: #ffe4a0; }
.pk-ends-button.pk-ends-selected { outline: 2px solid #7ce8ff; outline-offset: 2px; }
.pk-ends-letterbox { background: #070a11; }
.pk-ends-letterbox::before, .pk-ends-letterbox::after {
  content: ""; position: absolute; left: 0; right: 0; height: clamp(38px, 9vh, 96px);
  z-index: 1; background: #020306; pointer-events: none;
}
.pk-ends-letterbox::before { top: 0; border-bottom: 1px solid #35415a; }
.pk-ends-letterbox::after { bottom: 0; border-top: 1px solid #35415a; }
.pk-ends-letterbox .pk-ends-panel {
  width: min(780px, 92vw); overflow: visible; text-align: center; background: #101622;
  border-color: #526581; box-shadow: 0 16px 56px #000000;
}
.pk-ends-letterbox.pk-ends-warm { background: #160f12; }
.pk-ends-letterbox.pk-ends-warm .pk-ends-panel { background: #241820; border-color: #e2b15a; }
.pk-ends-letterbox.pk-ends-warm .pk-ends-kicker { color: #ffcf82; }
.pk-ends-slide-host { display: grid; place-items: center; min-height: clamp(150px, 32vh, 280px); }
.pk-ends-slide {
  margin: 0; max-width: 38rem; color: #f4e6c8; font-size: clamp(20px, 3.2vw, 30px);
  line-height: 1.5; animation: pk-ends-slide-in 480ms ease-out both;
}
.pk-ends-warm .pk-ends-slide { color: #ffe6bd; }
.pk-ends-credits-screen { background: #080c14; }
.pk-ends-credits-shell {
  position: relative; width: min(720px, 96vw); height: min(820px, 94vh); overflow: hidden;
  background: #111722; border: 2px solid #e2b15a;
}
.pk-ends-credits-top {
  position: absolute; z-index: 2; top: 0; left: 0; right: 0; display: flex; align-items: center;
  justify-content: space-between; gap: 12px; padding: 12px 16px; background: #141926;
  border-bottom: 1px solid #526581;
}
.pk-ends-credits-top .pk-ends-heading { margin: 0; font-size: 24px; }
.pk-ends-credits-viewport { position: absolute; inset: 72px 0 48px; overflow: hidden; }
.pk-ends-credits-track { position: absolute; top: 0; left: 0; right: 0; padding: 0 24px 32px; will-change: transform; }
.pk-ends-credit-row { margin: 0 auto 28px; max-width: 540px; text-align: center; }
.pk-ends-credit-role { margin: 0 0 4px; color: #7ce8ff; font-size: 13px; letter-spacing: 0.08em; }
.pk-ends-credit-name { margin: 0; color: #ffe4a0; font-size: clamp(17px, 2.5vw, 22px); }
.pk-ends-credits-hint {
  position: absolute; z-index: 2; left: 0; right: 0; bottom: 0; margin: 0; padding: 10px 14px;
  color: #d5e0ee; background: #141926; border-top: 1px solid #526581; font-size: 12px; text-align: center;
}
.pk-ends-credits-viewport.pk-ends-static { overflow-y: auto; }
.pk-ends-credits-track.pk-ends-static { position: static; padding-top: 28px; transform: none !important; will-change: auto; }
.pk-ends-results-card { width: min(700px, 96vw); text-align: center; }
.pk-ends-rank {
  margin: 0; color: #ffd978; font-size: clamp(72px, 14vw, 112px); font-weight: 900;
  line-height: 0.95; text-shadow: 0 0 24px #e2b15a55;
}
.pk-ends-rank-label { margin: 4px 0 16px; color: #7ce8ff; font-size: 13px; letter-spacing: 0.16em; }
.pk-ends-stats { width: 100%; margin: 0 0 16px; border-collapse: collapse; font-size: 14px; }
.pk-ends-stats caption { margin-bottom: 6px; color: #ffe4a0; font-size: 16px; font-weight: 800; }
.pk-ends-stats th, .pk-ends-stats td { padding: 6px 10px; background: #0e131e; border: 1px solid #3c4d6b; }
.pk-ends-stats th { color: #d5e0ee; font-weight: 400; text-align: left; }
.pk-ends-stats td { color: #fff2cc; font-weight: 800; text-align: right; font-variant-numeric: tabular-nums; }
.pk-ends-completion { margin: 0 0 4px; color: #ffe4a0; font-weight: 800; }
.pk-ends-progress { width: min(360px, 100%); height: 14px; margin-bottom: 16px; accent-color: #7ce8ff; }
.pk-ends-unlocks { margin: 14px 0; padding: 12px; background: #0e131e; border: 1px solid #526581; }
.pk-ends-unlocks h2 { margin: 0 0 8px; color: #ffe4a0; font-size: 17px; }
.pk-ends-unlock-list { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; }
.pk-ends-unlock-list li { display: flex; justify-content: center; gap: 8px; color: #e4edf6; }
.pk-ends-unlock-icon { color: #ffd978; font-size: 18px; }
.pk-ends-result-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; }
.pk-ends-achievement-panel { width: min(900px, 96vw); }
.pk-ends-achievement-head { display: flex; align-items: end; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.pk-ends-achievement-count { margin: 0 0 12px; color: #7ce8ff; font-weight: 800; }
.pk-ends-achievement-grid {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px;
  margin: 12px 0 18px;
}
.pk-ends-achievement-card {
  display: grid; grid-template-columns: 36px 1fr; gap: 10px; min-height: 104px; padding: 12px;
  color: #f4e6c8; background: #1c2436; border: 1px solid #6d82a4;
}
.pk-ends-achievement-card.pk-ends-locked { color: #a8b3c4; background: #101622; border-color: #3c4d6b; }
.pk-ends-achievement-badge {
  display: grid; place-items: center; width: 36px; height: 36px; color: #14100a;
  background: #ffd978; border: 1px solid #fff0be; font-size: 22px; text-shadow: none;
}
.pk-ends-locked .pk-ends-achievement-badge { color: #c5d5e6; background: #263147; border-color: #526581; }
.pk-ends-achievement-title { margin: 0 0 3px; color: #ffe4a0; font-size: 15px; }
.pk-ends-achievement-desc { margin: 0; color: #d5e0ee; font-size: 12px; }
.pk-ends-toast-layer {
  position: fixed; z-index: 70; top: max(16px, env(safe-area-inset-top)); right: max(16px, env(safe-area-inset-right));
  display: flex; flex-direction: column; gap: 8px; width: min(340px, calc(100vw - 32px));
  pointer-events: none; font-family: system-ui, "Segoe UI", sans-serif;
}
.pk-ends-toast {
  display: grid; grid-template-columns: 42px 1fr; gap: 10px; padding: 12px;
  color: #f4e6c8; background: #141926; border: 2px solid #e2b15a; box-shadow: 0 8px 28px #000000aa;
  animation: pk-ends-toast-life 3s ease both;
}
.pk-ends-toast-icon {
  display: grid; place-items: center; width: 42px; height: 42px; color: #14100a;
  background: #ffd978; font-size: 25px; text-shadow: none;
}
.pk-ends-toast-kicker { margin: 0; color: #7ce8ff; font-size: 10px; letter-spacing: 0.12em; }
.pk-ends-toast-title { margin: 1px 0 2px; color: #ffe4a0; font-size: 15px; }
.pk-ends-toast-desc { margin: 0; color: #d5e0ee; font-size: 12px; line-height: 1.35; }
@keyframes pk-ends-screen-in { from { opacity: 0; } to { opacity: 1; } }
@keyframes pk-ends-slide-in { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: translateY(0); } }
@keyframes pk-ends-toast-life {
  0% { opacity: 0; transform: translateX(18px); }
  7%, 88% { opacity: 1; transform: translateX(0); }
  100% { opacity: 0; transform: translateX(10px); }
}
@media (max-width: 560px) {
  .pk-ends-panel { padding: 14px; }
  .pk-ends-stats th, .pk-ends-stats td { padding: 5px 7px; font-size: 12px; }
  .pk-ends-result-actions { flex-direction: column; }
  .pk-ends-result-actions .pk-ends-button { width: 100%; }
  .pk-ends-achievement-grid { grid-template-columns: 1fr; }
  .pk-ends-credits-top { padding: 10px; }
  .pk-ends-credits-top .pk-ends-heading { font-size: 20px; }
}
@media (prefers-reduced-motion: reduce) {
  .pk-ends-screen, .pk-ends-screen *, .pk-ends-screen *::before, .pk-ends-screen *::after,
  .pk-ends-toast-layer, .pk-ends-toast-layer * {
    animation: none !important; transition: none !important; scroll-behavior: auto !important;
  }
}
`;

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

function makeButton(label: string, primary = false): HTMLButtonElement {
  const button = element('button', `pk-ends-button${primary ? ' pk-ends-primary' : ''}`, label);
  button.type = 'button';
  return button;
}

/** Acquire the one shared stylesheet; the last active view removes it again. */
function acquireStyle(): () => void {
  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = STYLE_TEXT;
    document.head.append(style);
  }
  styleReferences += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    styleReferences = Math.max(0, styleReferences - 1);
    if (styleReferences === 0) document.getElementById(STYLE_ID)?.remove();
  };
}

function isButton(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('button') !== null;
}

/** Shared focus, keyboard, click and teardown behavior for one modal screen. */
function createScreen(label: string, extraClass = '', backgroundPress = true): ScreenSession {
  const releaseStyle = acquireStyle();
  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const root = element('div', `pk-ends-screen${extraClass ? ` ${extraClass}` : ''}`);
  root.tabIndex = -1;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', label);

  let settled = false;
  let pressHandler = (): void => finish();
  let escapeHandler = (): void => finish();
  let resolveDone = (): void => undefined;
  const done = new Promise<void>((resolve) => {
    resolveDone = () => resolve();
  });
  const cleanups: (() => void)[] = [];

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (!settled) escapeHandler();
      return;
    }
    if ((event.key === 'Enter' || event.key === ' ') && !isButton(event.target)) {
      event.preventDefault();
      event.stopPropagation();
      if (!settled) pressHandler();
    }
  };
  const onClick = (event: MouseEvent): void => {
    if (!backgroundPress || isButton(event.target) || settled) return;
    event.preventDefault();
    pressHandler();
  };
  root.addEventListener('keydown', onKeyDown);
  root.addEventListener('click', onClick);

  function finish(): void {
    if (settled) return;
    settled = true;
    for (const cleanup of cleanups) cleanup();
    root.removeEventListener('keydown', onKeyDown);
    root.removeEventListener('click', onClick);
    root.remove();
    releaseStyle();
    resolveDone();
    if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
  }

  document.body.append(root);
  root.focus({ preventScroll: true });
  return {
    root,
    screen: {
      press: () => {
        if (!settled) pressHandler();
      },
      done,
    },
    finish,
    setPress: (handler) => {
      pressHandler = handler;
    },
    setEscape: (handler) => {
      escapeHandler = handler;
    },
    addCleanup: (cleanup) => {
      cleanups.push(cleanup);
    },
  };
}

function skipKey(event: KeyboardEvent): boolean {
  return event.key === 'Enter' || event.key === ' ' || event.code === 'Space';
}

/**
 * One-second hold-to-skip for a cutscene. It watches the keyboard and pointer
 * itself and also exposes `screen.hold(dt, held)` for the host's gamepad edge
 * stream. The ring only exists while the cutscene is open.
 */
function attachHoldSkip(session: ScreenSession, opts: CutsceneOptions): void {
  if (!opts.holdToSkip) return;
  const skip = new HoldSkip(1);
  const ring = new HoldRing();
  let held = false;
  let finished = false;
  let raf = 0;
  let last = 0;

  const stop = (): void => {
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    held = false;
    ring.hide();
  };

  const update = (dt: number, nextHeld: boolean): void => {
    if (finished) return;
    if (nextHeld) {
      held = true;
      if (skip.update(dt, true)) {
        finished = true;
        stop();
        session.finish();
        return;
      }
      ring.set(skip.progress);
      return;
    }
    if (!held) return;
    const progress = skip.progress;
    held = false;
    skip.update(0, false);
    ring.hide();
    if (progress < 1) session.screen.press();
  };

  const tick = (now: number): void => {
    raf = 0;
    if (!held || finished) {
      last = 0;
      return;
    }
    const dt = last > 0 ? (now - last) / 1000 : 1 / 60;
    last = now;
    update(dt, true);
    if (held && !finished) raf = requestAnimationFrame(tick);
  };

  const start = (): void => {
    if (finished || held) return;
    held = true;
    last = 0;
    if (!raf) raf = requestAnimationFrame(tick);
  };

  const release = (): void => {
    if (!held || finished) return;
    update(0, false);
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (!skipKey(event) || isButton(event.target) || event.repeat) return;
    event.preventDefault();
    event.stopPropagation();
    start();
  };
  const onKeyUp = (event: KeyboardEvent): void => {
    if (!skipKey(event) || isButton(event.target)) return;
    event.stopPropagation();
    release();
  };
  const onPointerDown = (event: PointerEvent): void => {
    if (isButton(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    start();
  };
  const onPointerUp = (event: PointerEvent): void => {
    if (isButton(event.target)) return;
    event.stopPropagation();
    release();
  };
  const onClick = (event: MouseEvent): void => {
    if (isButton(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
  };

  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('keyup', onKeyUp, true);
  session.root.addEventListener('pointerdown', onPointerDown, true);
  window.addEventListener('pointerup', onPointerUp, true);
  session.root.addEventListener('click', onClick, true);
  session.screen.hold = (_dt: number, isHeld: boolean): void => {
    if (isHeld) start();
    else release();
  };
  session.addCleanup(() => {
    stop();
    window.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('keyup', onKeyUp, true);
    session.root.removeEventListener('pointerdown', onPointerDown, true);
    window.removeEventListener('pointerup', onPointerUp, true);
    session.root.removeEventListener('click', onClick, true);
    ring.dispose();
  });
}

function showSlides(lines: readonly string[], warm: boolean, opts: CutsceneOptions = {}): Screen {
  const session = createScreen(
    warm ? 'Ending' : 'Introduction',
    `pk-ends-letterbox${warm ? ' pk-ends-warm' : ''}`,
  );
  const panel = element('section', 'pk-ends-panel');
  panel.append(element('p', 'pk-ends-kicker', warm ? 'After the last bell' : 'Pixel Knight Neon'));
  const host = element('div', 'pk-ends-slide-host');
  host.setAttribute('aria-live', 'polite');
  panel.append(host);
  panel.append(element('p', 'pk-ends-hint', 'Enter / Space / click to continue · Esc to skip all'));
  session.root.append(panel);
  attachHoldSkip(session, opts);

  let index = 0;
  const render = (): void => {
    const slide = element('p', 'pk-ends-slide', lines[index]);
    host.replaceChildren(slide);
  };
  session.setPress(() => {
    index += 1;
    if (index >= lines.length) session.finish();
    else render();
  });
  session.setEscape(session.finish);
  if (lines.length === 0) queueMicrotask(session.finish);
  else render();
  return session.screen;
}

/** Play one supplied line per slide. Esc resolves the whole introduction immediately. */
export function showIntro(lines: readonly string[], opts: CutsceneOptions = {}): Screen {
  return showSlides(lines, false, opts);
}

/** The ending uses the same controls as the intro with a warmer dawn palette. */
export function showEnding(lines: readonly string[], opts: CutsceneOptions = {}): Screen {
  return showSlides(lines, true, opts);
}

/** Slow DOM-only credits. Confirm/click doubles the speed; Esc ends immediately. */
export function showCredits(
  rows: readonly { role: string; name: string }[] = CREDITS,
  opts: CutsceneOptions = {},
): Screen {
  const session = createScreen('Credits', 'pk-ends-credits-screen');
  const shell = element('section', 'pk-ends-credits-shell');
  const top = element('div', 'pk-ends-credits-top');
  top.append(element('h1', 'pk-ends-heading', 'Credits'));
  const close = makeButton('End credits');
  close.addEventListener('click', session.finish);
  top.append(close);
  shell.append(top);

  const viewport = element('div', 'pk-ends-credits-viewport');
  viewport.setAttribute('role', 'region');
  viewport.setAttribute('aria-label', 'Credits roll');
  const track = element('div', 'pk-ends-credits-track');
  for (const row of rows) {
    const credit = element('div', 'pk-ends-credit-row');
    credit.append(element('p', 'pk-ends-credit-role', row.role));
    credit.append(element('p', 'pk-ends-credit-name', row.name));
    track.append(credit);
  }
  viewport.append(track);
  shell.append(viewport);
  const hint = element('p', 'pk-ends-credits-hint');
  shell.append(hint);
  session.root.append(shell);
  session.setEscape(session.finish);
  attachHoldSkip(session, opts);

  const reducedMotion = opts.reducedMotion
    || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion) {
    viewport.classList.add('pk-ends-static');
    track.classList.add('pk-ends-static');
    hint.textContent = 'Scroll to read · Enter / Space / click or Esc to close';
    session.setPress(session.finish);
    return session.screen;
  }

  hint.textContent = 'Enter / Space / click to scroll faster · Esc to end';
  const start = viewport.clientHeight + 24;
  const end = -track.scrollHeight;
  const animation = track.animate(
    [
      { transform: `translate3d(0, ${start}px, 0)` },
      { transform: `translate3d(0, ${end}px, 0)` },
    ],
    { duration: ((start - end) / 42) * 1000, easing: 'linear', fill: 'forwards' },
  );
  let speed = 1;
  session.setPress(() => {
    speed = Math.min(8, speed * 2);
    animation.updatePlaybackRate(speed);
    hint.textContent = `Scrolling at ${speed}× speed · Esc to end`;
  });
  animation.addEventListener('finish', session.finish, { once: true });
  session.addCleanup(() => {
    animation.removeEventListener('finish', session.finish);
    animation.cancel();
  });
  return session.screen;
}

/** Results card. Both done and choice settle after New Game+ or Title is chosen. */
export function showStats(
  s: RunStats,
  extra: { completion: number; newAchievements: readonly string[] },
): Screen & { choice: Promise<StatsChoice> } {
  const session = createScreen('Run results', 'pk-ends-results-screen', false);
  const card = element('section', 'pk-ends-panel pk-ends-results-card');
  card.append(element('p', 'pk-ends-kicker', s.bossDown ? 'The Sovereign has fallen' : 'The crypt remembers'));
  card.append(element('h1', 'pk-ends-heading', 'Run results'));
  card.append(element('p', 'pk-ends-rank', rank(s)));
  card.append(element('p', 'pk-ends-rank-label', 'Run rank'));

  const table = element('table', 'pk-ends-stats');
  table.append(element('caption', '', 'Run statistics'));
  const body = element('tbody', '');
  for (const [label, value] of statsRows(s)) {
    const row = element('tr', '');
    const heading = element('th', '', label);
    heading.scope = 'row';
    row.append(heading);
    row.append(element('td', '', value));
    body.append(row);
  }
  table.append(body);
  card.append(table);

  const completion = Number.isFinite(extra.completion) ? Math.max(0, Math.min(100, extra.completion)) : 0;
  const completionText = `${Math.round(completion)}%`;
  card.append(element('p', 'pk-ends-completion', `Region completion: ${completionText}`));
  const progress = element('progress', 'pk-ends-progress', completionText);
  progress.max = 100;
  progress.value = completion;
  progress.setAttribute('aria-label', `Region completion: ${completionText}`);
  card.append(progress);

  const unlocks = element('section', 'pk-ends-unlocks');
  unlocks.append(element('h2', '', 'New achievements'));
  if (extra.newAchievements.length === 0) {
    unlocks.append(element('p', 'pk-ends-copy', 'No new achievements this run.'));
  } else {
    const list = element('ul', 'pk-ends-unlock-list');
    for (const id of extra.newAchievements) {
      const achievement = ACHIEVEMENTS.find((item) => item.id === id);
      if (!achievement) continue;
      const item = element('li', '');
      const icon = element('span', 'pk-ends-unlock-icon', achievement.icon);
      icon.setAttribute('aria-hidden', 'true');
      item.append(icon);
      item.append(element('span', '', achievement.title));
      list.append(item);
    }
    if (list.childElementCount > 0) unlocks.append(list);
    else unlocks.append(element('p', 'pk-ends-copy', 'No new achievements this run.'));
  }
  card.append(unlocks);

  let resolveChoice: (choice: StatsChoice) => void = () => undefined;
  const choice = new Promise<StatsChoice>((resolve) => {
    resolveChoice = (result) => resolve(result);
  });
  let chosen = false;
  const choose = (result: StatsChoice): void => {
    if (chosen) return;
    chosen = true;
    resolveChoice(result);
    session.finish();
  };

  const actions = element('div', 'pk-ends-result-actions');
  const ngPlus = makeButton('New Game+', true);
  const title = makeButton('Title');
  const buttons = [ngPlus, title];
  const choices: readonly StatsChoice[] = ['ngplus', 'title'];
  let selected = 0;
  const highlight = (index: number): void => {
    selected = (index + buttons.length) % buttons.length;
    for (let i = 0; i < buttons.length; i += 1) {
      buttons[i].classList.toggle('pk-ends-selected', i === selected);
    }
  };
  for (let i = 0; i < buttons.length; i += 1) {
    buttons[i].addEventListener('click', () => choose(choices[i]));
    buttons[i].addEventListener('focus', () => highlight(i));
    actions.append(buttons[i]);
  }
  const onNavigate = (event: KeyboardEvent): void => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const direction = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1;
    highlight(selected + direction);
    buttons[selected].focus({ preventScroll: true });
  };
  session.root.addEventListener('keydown', onNavigate);
  session.addCleanup(() => session.root.removeEventListener('keydown', onNavigate));
  session.setPress(() => choose(choices[selected]));
  session.setEscape(() => choose('title'));
  card.append(actions);
  card.append(element('p', 'pk-ends-hint', 'Arrow keys or Tab choose · Enter confirms · Esc returns to Title'));
  session.root.append(card);
  highlight(0);
  ngPlus.focus({ preventScroll: true });
  return { press: session.screen.press, done: session.screen.done, choice };
}

/** Achievement collection grid. Locked hidden achievements never reveal their details. */
export function showAchievementsList(unlocked: readonly string[]): Screen {
  const session = createScreen('Achievements', 'pk-ends-achievements-screen');
  const owned = new Set(unlocked);
  const panel = element('section', 'pk-ends-panel pk-ends-achievement-panel');
  const head = element('div', 'pk-ends-achievement-head');
  head.append(element('h1', 'pk-ends-heading', 'Achievements'));
  const count = ACHIEVEMENTS.reduce((total, achievement) => total + (owned.has(achievement.id) ? 1 : 0), 0);
  head.append(element('p', 'pk-ends-achievement-count', `${count} / ${ACHIEVEMENTS.length} unlocked`));
  panel.append(head);

  const grid = element('div', 'pk-ends-achievement-grid');
  grid.setAttribute('role', 'list');
  for (const achievement of ACHIEVEMENTS) {
    const isUnlocked = owned.has(achievement.id);
    const concealed = Boolean(achievement.hidden) && !isUnlocked;
    const card = element('article', `pk-ends-achievement-card${isUnlocked ? '' : ' pk-ends-locked'}`);
    card.setAttribute('role', 'listitem');
    const badge = element('span', 'pk-ends-achievement-badge', concealed ? '?' : achievement.icon);
    badge.setAttribute('aria-hidden', 'true');
    card.append(badge);
    const copy = element('div', '');
    copy.append(element('h2', 'pk-ends-achievement-title', concealed ? '???' : achievement.title));
    copy.append(element('p', 'pk-ends-achievement-desc', concealed ? '???' : achievement.desc));
    card.append(copy);
    grid.append(card);
  }
  panel.append(grid);
  const close = makeButton('Close', true);
  close.addEventListener('click', session.finish);
  panel.append(close);
  panel.append(element('p', 'pk-ends-hint', 'Enter / Space / click or Esc to close'));
  session.root.append(panel);
  session.setPress(session.finish);
  session.setEscape(session.finish);
  close.focus({ preventScroll: true });
  return session.screen;
}

let toastLayer: HTMLDivElement | null = null;
let releaseToastStyle: (() => void) | null = null;
const toastTimers = new Map<HTMLDivElement, number>();

function dismissToast(toast: HTMLDivElement): void {
  const timer = toastTimers.get(toast);
  if (timer !== undefined) window.clearTimeout(timer);
  toastTimers.delete(toast);
  toast.remove();
  if (toastLayer && toastLayer.childElementCount === 0) {
    toastLayer.remove();
    toastLayer = null;
    releaseToastStyle?.();
    releaseToastStyle = null;
  }
}

/** Show a three-second unlock notification, replacing the oldest when three are visible. */
export function showAchievementToast(a: Achievement): void {
  if (!toastLayer) {
    releaseToastStyle = acquireStyle();
    toastLayer = element('div', 'pk-ends-toast-layer');
    toastLayer.setAttribute('aria-live', 'polite');
    toastLayer.setAttribute('aria-relevant', 'additions');
    document.body.append(toastLayer);
  }
  while (toastLayer.childElementCount >= 3) {
    const oldest = toastLayer.firstElementChild;
    if (oldest instanceof HTMLDivElement) dismissToast(oldest);
    else oldest?.remove();
  }

  const toast = element('div', 'pk-ends-toast');
  toast.setAttribute('role', 'status');
  const icon = element('span', 'pk-ends-toast-icon', a.icon);
  icon.setAttribute('aria-hidden', 'true');
  toast.append(icon);
  const copy = element('div', '');
  copy.append(element('p', 'pk-ends-toast-kicker', 'Achievement unlocked'));
  copy.append(element('h2', 'pk-ends-toast-title', a.title));
  copy.append(element('p', 'pk-ends-toast-desc', a.desc));
  toast.append(copy);
  toastLayer.append(toast);
  toastTimers.set(toast, window.setTimeout(() => dismissToast(toast), 3000));
}
