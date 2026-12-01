import { revealCount, SPEAKERS, TEXT_SPEEDS } from './story';
import type { Line, Mood, TextSpeed } from './story';

const STYLE_ID = 'dialogue-ui-styles';
const BARK_LIFETIME_MS = 2400;
const CARD_FADE_MS = 260;

const MOOD_GLYPHS: Record<Mood, { glyph: string; label: string }> = {
  calm: { glyph: '～', label: 'Calm' },
  happy: { glyph: '✦', label: 'Happy' },
  worried: { glyph: '≈', label: 'Worried' },
  stern: { glyph: '!', label: 'Stern' },
  sad: { glyph: '◡', label: 'Sad' },
};

let styleUsers = 0;
let injectedStyle: HTMLStyleElement | null = null;
let panelSequence = 0;

function makeElement<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  return element;
}

function retainStyles(): void {
  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .dialogue-panel {
        position: fixed;
        left: 50%;
        bottom: calc(54px + env(safe-area-inset-bottom));
        transform: translateX(-50%);
        box-sizing: border-box;
        width: min(560px, 92vw);
        min-height: 142px;
        padding: 14px 20px 12px;
        border: 2px solid #272033;
        border-radius: 16px;
        background: #fff8ee;
        color: #272033;
        box-shadow: 0 14px 38px rgba(39, 32, 51, 0.32);
        font-family: Georgia, 'Iowan Old Style', Palatino, serif;
        pointer-events: auto;
        cursor: pointer;
        z-index: 42;
      }
      .dialogue-panel[hidden] { display: none; }
      .dialogue-panel:focus-visible {
        outline: 3px solid #c4552a;
        outline-offset: 4px;
      }
      .dialogue-portrait {
        position: absolute;
        top: -36px;
        left: 18px;
        width: 92px;
        height: 92px;
        box-sizing: border-box;
        border: 4px solid #fff8ee;
        border-radius: 14px;
        background: #272033;
        object-fit: cover;
        box-shadow: 0 4px 14px rgba(39, 32, 51, 0.28);
        transform: rotate(-2deg);
        transition: transform 160ms ease, filter 160ms ease;
      }
      .dialogue-panel[data-mood='happy'] .dialogue-portrait { transform: rotate(2deg); filter: brightness(1.08); }
      .dialogue-panel[data-mood='worried'] .dialogue-portrait { transform: rotate(-4deg); filter: brightness(0.94); }
      .dialogue-panel[data-mood='stern'] .dialogue-portrait { transform: rotate(0deg); filter: contrast(1.08); }
      .dialogue-panel[data-mood='sad'] .dialogue-portrait { transform: rotate(-2deg) translateY(3px); filter: brightness(0.86); }
      .dialogue-name-row {
        display: flex;
        align-items: center;
        gap: 8px;
        min-height: 32px;
        margin-left: 102px;
      }
      .dialogue-name {
        max-width: calc(100% - 38px);
        box-sizing: border-box;
        padding: 5px 11px;
        border-radius: 7px;
        color: #fff8ee;
        font: 600 14px/1.2 ui-sans-serif, system-ui, -apple-system, sans-serif;
        overflow-wrap: anywhere;
      }
      .dialogue-mood {
        display: inline-grid;
        place-items: center;
        flex: 0 0 25px;
        width: 25px;
        height: 25px;
        border: 1px solid rgba(39, 32, 51, 0.3);
        border-radius: 50%;
        background: #f2e8dc;
        color: #272033;
        font: 700 15px/1 ui-sans-serif, system-ui, sans-serif;
      }
      .dialogue-text {
        min-height: 2.9em;
        margin: 12px 0 8px;
        color: #272033;
        font: 17px/1.45 Georgia, 'Iowan Old Style', Palatino, serif;
        white-space: pre-wrap;
      }
      .dialogue-footer {
        display: flex;
        align-items: center;
        justify-content: space-between;
        min-height: 28px;
        gap: 12px;
        font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;
      }
      .dialogue-cue {
        color: #493c58;
        font-size: 12px;
        font-weight: 700;
        animation: dialogue-cue-blink 900ms steps(2, end) infinite;
      }
      .dialogue-cue[hidden] { display: none; }
      .dialogue-skip {
        appearance: none;
        min-width: 52px;
        min-height: 32px;
        padding: 5px 10px;
        border: 1px solid rgba(39, 32, 51, 0.35);
        border-radius: 999px;
        background: #f2e8dc;
        color: #272033;
        font: 600 12px/1 ui-sans-serif, system-ui, sans-serif;
        cursor: pointer;
      }
      .dialogue-skip:hover { background: #ffffff; }
      .dialogue-skip:focus-visible {
        outline: 3px solid #c4552a;
        outline-offset: 2px;
      }
      .dialogue-sr-only {
        position: absolute;
        width: 1px;
        height: 1px;
        padding: 0;
        margin: -1px;
        overflow: hidden;
        clip: rect(0, 0, 0, 0);
        white-space: nowrap;
        border: 0;
      }
      .dialogue-area-card {
        position: fixed;
        top: 42%;
        left: 50%;
        transform: translate(-50%, -50%);
        box-sizing: border-box;
        width: min(520px, 88vw);
        padding: 18px 26px;
        border: 2px solid #eab954;
        border-radius: 14px;
        background: #272033;
        color: #fff8ee;
        box-shadow: 0 14px 42px rgba(39, 32, 51, 0.32);
        text-align: center;
        pointer-events: none;
        opacity: 0;
        transition: opacity 260ms ease;
        z-index: 38;
      }
      .dialogue-area-card.dialogue-visible { opacity: 1; }
      .dialogue-area-title {
        font: 28px/1.2 Georgia, 'Iowan Old Style', Palatino, serif;
      }
      .dialogue-area-subtitle {
        margin-top: 7px;
        color: #f2cd78;
        font: 13px/1.4 ui-sans-serif, system-ui, -apple-system, sans-serif;
      }
      .dialogue-bark {
        position: fixed;
        transform: translate(-50%, -100%);
        max-width: min(340px, 82vw);
        color: #fff8ee;
        text-align: center;
        text-shadow: -1px -1px 0 #272033, 1px -1px 0 #272033, -1px 1px 0 #272033,
          1px 1px 0 #272033, 0 2px 5px #272033;
        font: 600 16px/1.35 Georgia, 'Iowan Old Style', Palatino, serif;
        pointer-events: none;
        opacity: 0;
        animation: dialogue-bark-life 2400ms ease forwards;
        z-index: 37;
      }
      .dialogue-bark-speaker { color: #f2cd78; }
      @keyframes dialogue-cue-blink {
        50% { opacity: 0.25; }
      }
      @keyframes dialogue-bark-life {
        0% { opacity: 0; }
        10%, 78% { opacity: 1; }
        100% { opacity: 0; }
      }
      @media (max-width: 520px) {
        .dialogue-panel { bottom: calc(30px + env(safe-area-inset-bottom)); padding-inline: 16px; }
        .dialogue-portrait { top: -26px; width: 72px; height: 72px; }
        .dialogue-name-row { margin-left: 78px; }
        .dialogue-text { font-size: 16px; }
        .dialogue-area-title { font-size: 24px; }
      }
      @media (prefers-reduced-motion: reduce) {
        .dialogue-panel *,
        .dialogue-area-card,
        .dialogue-bark {
          animation: none !important;
          transition: none !important;
        }
        .dialogue-cue { opacity: 1; }
        .dialogue-bark { opacity: 1; }
      }
    `;
    document.head.appendChild(style);
    injectedStyle = style;
  }
  styleUsers++;
}

function releaseStyles(): void {
  styleUsers = Math.max(0, styleUsers - 1);
  if (styleUsers !== 0) return;
  injectedStyle?.remove();
  injectedStyle = null;
}

/** A manually advanced story panel. The host calls update(dt) and press(). */
export class DialoguePanel {
  private readonly root: HTMLDivElement;
  private readonly portrait: HTMLImageElement;
  private readonly namePlate: HTMLDivElement;
  private readonly mood: HTMLSpanElement;
  private readonly body: HTMLParagraphElement;
  private readonly cue: HTMLSpanElement;
  private readonly liveRegion: HTMLDivElement;
  private readonly skipButton: HTMLButtonElement;
  private readonly sound?: (kind: 'blip' | 'open' | 'close') => void;
  private speed: TextSpeed;
  private lines: readonly Line[] = [];
  private lineIndex = 0;
  private elapsed = 0;
  private visibleCount = 0;
  private lastBlipCount = 0;
  private completed = false;
  private open = false;
  private disposed = false;
  private onDone: (() => void) | undefined;
  private previousFocus: HTMLElement | null = null;

  constructor(opts?: { speed?: TextSpeed; onSound?: (kind: 'blip' | 'open' | 'close') => void }) {
    this.speed = opts?.speed ?? 'normal';
    this.sound = opts?.onSound;
    retainStyles();

    const instance = ++panelSequence;
    this.root = makeElement('div', 'dialogue-panel');
    this.root.hidden = true;
    this.root.tabIndex = 0;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'false');

    this.portrait = makeElement('img', 'dialogue-portrait');
    this.portrait.draggable = false;
    this.portrait.width = 160;
    this.portrait.height = 160;

    const nameRow = makeElement('div', 'dialogue-name-row');
    this.namePlate = makeElement('div', 'dialogue-name');
    this.namePlate.id = `dialogue-name-${instance}`;
    this.mood = makeElement('span', 'dialogue-mood');
    this.mood.setAttribute('role', 'img');
    nameRow.append(this.namePlate, this.mood);

    this.body = makeElement('p', 'dialogue-text');
    this.body.setAttribute('aria-hidden', 'true');

    const footer = makeElement('div', 'dialogue-footer');
    this.cue = makeElement('span', 'dialogue-cue');
    this.cue.textContent = 'Continue ▼';
    this.cue.hidden = true;
    this.cue.setAttribute('aria-hidden', 'true');
    this.skipButton = makeElement('button', 'dialogue-skip');
    this.skipButton.type = 'button';
    this.skipButton.textContent = 'Skip';
    this.skipButton.title = 'Skip scene (Escape)';
    footer.append(this.cue, this.skipButton);

    this.liveRegion = makeElement('div', 'dialogue-sr-only');
    this.liveRegion.id = `dialogue-live-${instance}`;
    this.liveRegion.setAttribute('aria-live', 'polite');
    this.liveRegion.setAttribute('aria-atomic', 'true');
    this.liveRegion.setAttribute('role', 'status');

    this.root.setAttribute('aria-labelledby', this.namePlate.id);
    this.root.setAttribute('aria-describedby', this.liveRegion.id);
    this.root.append(this.portrait, nameRow, this.body, footer, this.liveRegion);
    document.body.appendChild(this.root);

    this.root.addEventListener('click', this.handleClick);
    this.root.addEventListener('keydown', this.handleKeydown);
    this.skipButton.addEventListener('click', this.handleSkipClick);
  }

  /** Starts a scene, replacing any current scene without advancing on a timer. */
  play(lines: readonly Line[], onDone?: () => void): void {
    if (this.disposed) return;
    if (!this.open) {
      this.previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    this.lines = lines;
    this.lineIndex = 0;
    this.onDone = onDone;
    this.open = true;
    this.root.hidden = false;
    this.root.focus({ preventScroll: true });
    this.sound?.('open');
    if (lines.length === 0) {
      this.close(true);
      return;
    }
    this.startLine();
  }

  /** Completes the current line, or advances an already complete line. */
  press(): void {
    if (!this.open || this.disposed) return;
    if (!this.completed) {
      this.completeLine();
      return;
    }
    this.lineIndex++;
    if (this.lineIndex >= this.lines.length) {
      this.close(true);
      return;
    }
    this.startLine();
  }

  /** Closes the entire scene and invokes its completion callback once. */
  skip(): void {
    if (!this.open || this.disposed) return;
    this.close(true);
  }

  isOpen(): boolean {
    return this.open && !this.disposed;
  }

  setSpeed(speed: TextSpeed): void {
    this.speed = speed;
    if (!this.open || this.completed || this.disposed) return;
    const line = this.lines[this.lineIndex];
    this.visibleCount = revealCount(line.text, this.elapsed, TEXT_SPEEDS[this.speed]);
    this.lastBlipCount = Math.min(this.lastBlipCount, this.visibleCount);
    this.body.textContent = line.text.slice(0, this.visibleCount);
    if (this.visibleCount >= line.text.length) this.completeLine();
  }

  /** Advances only the typewriter; scene progression always requires press(). */
  update(dt: number): void {
    if (!this.open || this.completed || this.disposed || !Number.isFinite(dt) || dt <= 0) return;
    this.elapsed += dt;
    const line = this.lines[this.lineIndex];
    const count = revealCount(line.text, this.elapsed, TEXT_SPEEDS[this.speed]);
    if (count > this.visibleCount) {
      if (count - this.lastBlipCount >= 3) {
        this.sound?.('blip');
        this.lastBlipCount = count;
      }
      this.visibleCount = count;
      this.body.textContent = line.text.slice(0, count);
    }
    if (count >= line.text.length) this.completeLine();
  }

  dispose(): void {
    if (this.disposed) return;
    this.close(false);
    this.disposed = true;
    this.root.removeEventListener('click', this.handleClick);
    this.root.removeEventListener('keydown', this.handleKeydown);
    this.skipButton.removeEventListener('click', this.handleSkipClick);
    this.root.remove();
    releaseStyles();
  }

  private startLine(): void {
    const line = this.lines[this.lineIndex];
    const speaker = SPEAKERS[line.speaker];
    const speakerName = speaker?.name ?? line.speaker;
    const mood = line.mood ?? 'calm';
    const moodDetails = MOOD_GLYPHS[mood];

    this.elapsed = 0;
    this.visibleCount = 0;
    this.lastBlipCount = 0;
    this.completed = false;
    this.cue.hidden = true;
    this.root.dataset.mood = mood;

    this.namePlate.textContent = speakerName;
    this.namePlate.style.backgroundColor = speaker?.color ?? '#272033';
    this.portrait.alt = speaker ? `${speakerName} portrait` : '';
    this.portrait.hidden = !speaker;
    if (speaker) this.portrait.src = import.meta.env.BASE_URL + speaker.portrait;
    else this.portrait.removeAttribute('src');

    this.mood.textContent = moodDetails.glyph;
    this.mood.setAttribute('aria-label', `${moodDetails.label} mood`);
    this.mood.title = `${moodDetails.label} mood`;
    this.liveRegion.textContent = `${speakerName}: ${line.text}`;
    this.body.textContent = '';

    const count = revealCount(line.text, 0, TEXT_SPEEDS[this.speed]);
    if (count > 0) {
      this.visibleCount = count;
      this.body.textContent = line.text.slice(0, count);
    }
    if (count >= line.text.length) this.completeLine();
  }

  private completeLine(): void {
    if (this.completed || !this.open) return;
    const line = this.lines[this.lineIndex];
    this.completed = true;
    this.visibleCount = line.text.length;
    this.body.textContent = line.text;
    this.cue.hidden = false;
  }

  private close(notify: boolean): void {
    if (!this.open) return;
    const done = this.onDone;
    const restoreFocus = this.previousFocus;
    this.open = false;
    this.lines = [];
    this.onDone = undefined;
    this.previousFocus = null;
    this.root.hidden = true;
    if (this.root.contains(document.activeElement)) restoreFocus?.focus({ preventScroll: true });
    this.sound?.('close');
    if (notify) done?.();
  }

  private handleClick = (): void => {
    this.press();
  };

  private handleSkipClick = (event: MouseEvent): void => {
    event.stopPropagation();
    this.skip();
  };

  private handleKeydown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.skip();
      return;
    }
    if (event.target === this.skipButton) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      event.stopPropagation();
      this.press();
    }
  };
}

type AreaCardState = {
  element: HTMLDivElement;
  fadeTimer: number;
  removeTimer: number;
};

let activeAreaCard: AreaCardState | null = null;

function clearAreaCard(): void {
  const card = activeAreaCard;
  if (!card) return;
  activeAreaCard = null;
  window.clearTimeout(card.fadeTimer);
  window.clearTimeout(card.removeTimer);
  card.element.remove();
  releaseStyles();
}

/** Shows one non-blocking area title, replacing and later removing its predecessor. */
export function showAreaCard(title: string, subtitle: string, ms = 2600): void {
  retainStyles();
  clearAreaCard();

  const element = makeElement('div', 'dialogue-area-card');
  element.setAttribute('role', 'status');
  element.setAttribute('aria-live', 'polite');
  const heading = makeElement('div', 'dialogue-area-title');
  heading.textContent = title;
  const caption = makeElement('div', 'dialogue-area-subtitle');
  caption.textContent = subtitle;
  element.append(heading, caption);
  document.body.appendChild(element);

  const duration = Number.isFinite(ms) ? Math.max(0, ms) : 2600;
  const card: AreaCardState = { element, fadeTimer: 0, removeTimer: 0 };
  activeAreaCard = card;
  void element.offsetWidth;
  element.classList.add('dialogue-visible');
  card.fadeTimer = window.setTimeout(() => element.classList.remove('dialogue-visible'), duration);
  card.removeTimer = window.setTimeout(() => {
    if (activeAreaCard === card) clearAreaCard();
  }, duration + CARD_FADE_MS);
}

type BarkState = { element: HTMLDivElement; timer: number };
const activeBarks: BarkState[] = [];

function removeBark(bark: BarkState): void {
  const index = activeBarks.indexOf(bark);
  if (index < 0) return;
  activeBarks.splice(index, 1);
  window.clearTimeout(bark.timer);
  bark.element.remove();
  releaseStyles();
}

/** Shows an unboxed floating bark, keeping only the two newest on screen. */
export function showBark(text: string, speakerName: string, screenX: number, screenY: number): void {
  retainStyles();
  while (activeBarks.length >= 2) removeBark(activeBarks[0]);

  const element = makeElement('div', 'dialogue-bark');
  element.setAttribute('role', 'status');
  element.setAttribute('aria-live', 'polite');
  const speaker = makeElement('span', 'dialogue-bark-speaker');
  speaker.textContent = `${speakerName}: `;
  element.append(speaker, document.createTextNode(text));

  const width = Math.max(1, window.innerWidth);
  const height = Math.max(1, window.innerHeight);
  const x = Number.isFinite(screenX) ? screenX : width / 2;
  const y = Number.isFinite(screenY) ? screenY : height / 2;
  element.style.left = `${Math.min(width - 16, Math.max(16, x))}px`;
  element.style.top = `${Math.min(height - 16, Math.max(40, y))}px`;
  document.body.appendChild(element);

  const bark: BarkState = { element, timer: 0 };
  activeBarks.push(bark);
  bark.timer = window.setTimeout(() => removeBark(bark), BARK_LIFETIME_MS);
}
