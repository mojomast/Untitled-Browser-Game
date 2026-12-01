/// <reference types="vite/client" />

import { SPEAKERS, TEXT_SPEEDS, revealCount, revealTime } from './story.ts';
import type { Line, Mood, TextSpeed } from './story.ts';

/**
 * DOM-only story presentation. The game owns input and the frame loop: call
 * press() for keyboard/gamepad confirm, skip() for cancel, and update(dt) once
 * per frame. The panel adds no global listeners or timers; only transient
 * overlays time their own removal. This module never imports the game loop.
 */

const STYLE_ID = 'dialogue-ui-style';
const MOOD_GLYPHS: Record<Mood, string> = {
  calm: '◦',
  happy: '✦',
  worried: '≈',
  stern: '!',
  sad: '◇',
};

let styleUsers = 0;
let injectedStyle: HTMLStyleElement | null = null;

function makeElement<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  return element;
}

function retainStyle(): void {
  styleUsers += 1;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .dialogue-panel, .dialogue-panel * { box-sizing: border-box; }
    .dialogue-panel {
      position: fixed; left: 50%; bottom: max(64px, calc(20px + env(safe-area-inset-bottom)));
      transform: translateX(-50%); width: min(560px, 92vw); min-height: 242px;
      max-height: calc(100vh - 32px); overflow-y: auto; z-index: 40;
      padding: 20px 20px 14px 224px; cursor: pointer;
      color: #f4e6c8; background: #141926; border: 2px solid #e2b15a;
      box-shadow: 0 14px 40px #000000aa; font-family: system-ui, "Segoe UI", sans-serif;
      text-shadow: 0 1px 2px #090b10;
    }
    .dialogue-panel[hidden] { display: none; }
    .dialogue-panel button:focus-visible { outline: 2px solid #7ce8ff; outline-offset: 2px; }
    .dialogue-portrait-frame {
      position: absolute; left: 16px; top: 16px; width: 192px; height: 192px;
    }
    .dialogue-portrait {
      display: block; width: 192px; height: 192px; image-rendering: pixelated;
      background: #0e131e; border: 2px solid #556a8c; object-fit: cover;
      transform-origin: 50% 80%; transition: filter 160ms ease, transform 160ms ease;
    }
    .dialogue-portrait[data-mood="happy"] { filter: brightness(1.1); transform: rotate(1deg); }
    .dialogue-portrait[data-mood="worried"] { filter: brightness(0.94); transform: rotate(-1deg); }
    .dialogue-portrait[data-mood="stern"] { filter: contrast(1.08); }
    .dialogue-portrait[data-mood="sad"] { filter: brightness(0.82) saturate(0.8); }
    .dialogue-name-plate {
      position: absolute; left: 0; bottom: -12px; max-width: 204px;
      padding: 4px 8px; color: #14100a; border: 1px solid #fff0be;
      font-size: 12px; font-weight: 800; line-height: 1.25; text-shadow: none;
      overflow-wrap: anywhere;
    }
    .dialogue-mood {
      position: absolute; right: -7px; top: -7px; width: 26px; height: 26px;
      display: grid; place-items: center; border: 1px solid #7e98c0; border-radius: 50%;
      color: #d5e6f6; background: #141926; font-size: 16px; font-weight: 800;
    }
    .dialogue-text {
      min-height: 102px; margin: 0; color: #f4e6c8; font-size: 17px; line-height: 1.5;
      white-space: pre-wrap; overflow-wrap: anywhere;
    }
    .dialogue-actions {
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
      min-height: 44px; margin-top: 8px;
    }
    .dialogue-skip, .dialogue-continue {
      min-height: 44px; padding: 6px 10px; cursor: pointer; font: inherit;
      color: #d5e2f0; background: #20283c; border: 1px solid #7e98c0;
    }
    .dialogue-skip { font-size: 12px; }
    .dialogue-continue {
      display: inline-flex; align-items: center; gap: 7px;
      color: #ffe6a8; border-color: #e2b15a; font-size: 13px;
    }
    .dialogue-skip:hover, .dialogue-continue:hover { background: #2e3954; }
    .dialogue-continue-cue { color: #7ce8ff; animation: dialogue-continue-blink 1s steps(2, end) infinite; }
    .dialogue-continue-cue[hidden] { display: none; }
    .dialogue-sr-only {
      position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
      overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0;
    }
    .dialogue-area-card {
      position: fixed; top: 20%; left: 50%; z-index: 30; pointer-events: none;
      width: min(620px, 90vw); padding: 14px 24px; transform: translateX(-50%);
      color: #f4e6c8; background: #101522; border-top: 1px solid #e2b15a;
      border-bottom: 1px solid #e2b15a; box-shadow: 0 10px 30px #00000088;
      font-family: system-ui, "Segoe UI", sans-serif; text-align: center;
      opacity: 0; animation-name: dialogue-area-life; animation-timing-function: ease;
      animation-fill-mode: both;
    }
    .dialogue-area-title { margin: 0; color: #ffe29a; font-size: 24px; letter-spacing: 0.06em; }
    .dialogue-area-subtitle { margin: 5px 0 0; color: #d5e6f6; font-size: 14px; line-height: 1.4; }
    .dialogue-bark {
      position: fixed; z-index: 25; max-width: min(420px, 80vw); pointer-events: none;
      transform: translate(-50%, -100%); color: #fff4da; background: transparent;
      font-family: system-ui, "Segoe UI", sans-serif; font-size: 15px; line-height: 1.35;
      text-align: center; overflow-wrap: anywhere; opacity: 0;
      text-shadow: 0 2px 2px #000, 1px 0 2px #000, -1px 0 2px #000, 0 0 8px #000;
      animation: dialogue-bark-life 2400ms ease both;
    }
    .dialogue-bark-speaker { display: block; margin-bottom: 2px; color: #ffd978; font-size: 12px; }
    @keyframes dialogue-continue-blink { 0%, 45% { opacity: 1; } 50%, 100% { opacity: 0.25; } }
    @keyframes dialogue-area-life {
      0% { opacity: 0; transform: translate(-50%, -8px); }
      12%, 78% { opacity: 1; transform: translate(-50%, 0); }
      100% { opacity: 0; transform: translate(-50%, 8px); }
    }
    @keyframes dialogue-bark-life {
      0% { opacity: 0; transform: translate(-50%, -90%); }
      10%, 75% { opacity: 1; transform: translate(-50%, -110%); }
      100% { opacity: 0; transform: translate(-50%, -140%); }
    }
    @media (max-width: 560px) {
      .dialogue-panel { min-height: 0; padding: 224px 16px 12px; }
      .dialogue-text { min-height: 76px; font-size: 16px; }
      .dialogue-area-title { font-size: 20px; }
    }
    @media (prefers-reduced-motion: reduce) {
      .dialogue-panel *, .dialogue-area-card, .dialogue-bark {
        animation: none !important; transition: none !important;
      }
      .dialogue-portrait { transform: none !important; }
      .dialogue-continue-cue { opacity: 1; }
      .dialogue-area-card { opacity: 1; transform: translateX(-50%); }
      .dialogue-bark { opacity: 1; transform: translate(-50%, -110%); }
    }
  `;
  document.head.appendChild(style);
  injectedStyle = style;
}

function releaseStyle(): void {
  styleUsers = Math.max(0, styleUsers - 1);
  if (styleUsers !== 0 || !injectedStyle) return;
  injectedStyle.remove();
  injectedStyle = null;
}

/** A manually advanced typewriter dialogue box with a portrait and mood cue. */
export class DialoguePanel {
  private readonly root: HTMLDivElement;
  private readonly portrait: HTMLImageElement;
  private readonly namePlate: HTMLDivElement;
  private readonly moodGlyph: HTMLSpanElement;
  private readonly textElement: HTMLParagraphElement;
  private readonly liveRegion: HTMLDivElement;
  private readonly continueButton: HTMLButtonElement;
  private readonly continueCue: HTMLSpanElement;
  private readonly skipButton: HTMLButtonElement;
  private readonly sound: ((kind: 'blip' | 'open' | 'close') => void) | undefined;
  private readonly handleRootClick: (event: MouseEvent) => void;
  private readonly handleSkipClick: (event: MouseEvent) => void;

  private speed: TextSpeed;
  private lines: readonly Line[] = [];
  private lineIndex = 0;
  private elapsed = 0;
  private visibleCount = 0;
  private nextBlip = 3;
  private open = false;
  private disposed = false;
  private onDone: (() => void) | undefined;

  constructor(opts?: { speed?: TextSpeed; onSound?: (kind: 'blip' | 'open' | 'close') => void }) {
    this.speed = opts?.speed ?? 'normal';
    this.sound = opts?.onSound;
    retainStyle();

    this.root = makeElement('div', 'dialogue-panel');
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'false');
    this.root.setAttribute('aria-label', 'Story dialogue');

    const portraitFrame = makeElement('div', 'dialogue-portrait-frame');
    this.portrait = makeElement('img', 'dialogue-portrait');
    this.portrait.draggable = false;
    this.portrait.decoding = 'async';
    this.namePlate = makeElement('div', 'dialogue-name-plate');
    this.moodGlyph = makeElement('span', 'dialogue-mood');
    portraitFrame.append(this.portrait, this.namePlate, this.moodGlyph);

    this.textElement = makeElement('p', 'dialogue-text');
    this.textElement.setAttribute('aria-hidden', 'true');
    this.liveRegion = makeElement('div', 'dialogue-sr-only');
    this.liveRegion.setAttribute('aria-live', 'polite');
    this.liveRegion.setAttribute('aria-atomic', 'true');

    const actions = makeElement('div', 'dialogue-actions');
    this.skipButton = makeElement('button', 'dialogue-skip');
    this.skipButton.type = 'button';
    this.skipButton.textContent = 'Skip';
    this.skipButton.title = 'Skip this scene';
    this.continueButton = makeElement('button', 'dialogue-continue');
    this.continueButton.type = 'button';
    this.continueCue = makeElement('span', 'dialogue-continue-cue');
    this.continueCue.hidden = true;
    this.continueCue.setAttribute('aria-hidden', 'true');
    this.continueCue.textContent = '▼';
    const continueLabel = makeElement('span', 'dialogue-continue-label');
    continueLabel.textContent = 'Continue';
    this.continueButton.append(this.continueCue, continueLabel);
    actions.append(this.skipButton, this.continueButton);
    this.root.append(portraitFrame, this.textElement, actions, this.liveRegion);

    this.handleRootClick = () => this.press();
    this.handleSkipClick = (event: MouseEvent) => {
      event.stopPropagation();
      this.skip();
    };
    this.root.addEventListener('click', this.handleRootClick);
    this.skipButton.addEventListener('click', this.handleSkipClick);
    document.body.appendChild(this.root);
  }

  /** Replaces any current scene. Empty scenes finish immediately. */
  play(lines: readonly Line[], onDone?: () => void): void {
    if (this.disposed) return;
    this.close(false);
    this.lines = lines.slice();
    this.lineIndex = 0;
    this.onDone = onDone;

    if (this.lines.length === 0) {
      const done = this.onDone;
      this.onDone = undefined;
      done?.();
      return;
    }

    this.open = true;
    this.root.hidden = false;
    this.startLine();
    this.sound?.('open');
  }

  /** Completes the current line first; a second press advances or closes. */
  press(): void {
    if (!this.open) return;
    const line = this.lines[this.lineIndex];
    if (!line) return;

    if (this.visibleCount < line.text.length) {
      this.elapsed = revealTime(line.text, TEXT_SPEEDS[this.speed]);
      this.applyReveal(false);
      return;
    }

    if (this.lineIndex + 1 < this.lines.length) {
      this.lineIndex += 1;
      this.startLine();
      return;
    }
    this.close(true);
  }

  /** Closes the entire scene and invokes its completion callback exactly once. */
  skip(): void {
    this.close(true);
  }

  isOpen(): boolean {
    return this.open;
  }

  setSpeed(speed: TextSpeed): void {
    this.speed = speed;
    if (this.open) this.applyReveal(false);
  }

  /** Advances only the text reveal; line and scene changes require press(). */
  update(dt: number): void {
    if (!this.open || dt <= 0 || Number.isNaN(dt)) return;
    this.elapsed += dt;
    this.applyReveal(true);
  }

  dispose(): void {
    if (this.disposed) return;
    this.close(false);
    this.disposed = true;
    this.root.removeEventListener('click', this.handleRootClick);
    this.skipButton.removeEventListener('click', this.handleSkipClick);
    this.root.remove();
    releaseStyle();
  }

  private startLine(): void {
    const line = this.lines[this.lineIndex];
    if (!line) {
      this.close(true);
      return;
    }

    this.elapsed = 0;
    this.visibleCount = 0;
    this.nextBlip = 3;
    this.textElement.textContent = '';

    const fallback = {
      name: line.speaker,
      portrait: 'px/portraits/path_marker_npc.png',
      color: '#ffd978',
    };
    const speaker = SPEAKERS[line.speaker] ?? fallback;
    const mood = line.mood ?? 'calm';
    this.portrait.src = import.meta.env.BASE_URL + speaker.portrait;
    this.portrait.alt = `${speaker.name} portrait`;
    this.portrait.dataset.mood = mood;
    this.namePlate.textContent = speaker.name;
    this.namePlate.style.backgroundColor = speaker.color;
    this.moodGlyph.textContent = MOOD_GLYPHS[mood];
    this.moodGlyph.title = `Mood: ${mood}`;
    this.moodGlyph.setAttribute('aria-label', `Mood: ${mood}`);
    this.liveRegion.textContent = `${speaker.name}: ${line.text}`;
    this.applyReveal(false);
  }

  private applyReveal(allowSound: boolean): void {
    const line = this.lines[this.lineIndex];
    if (!line) return;

    const revealed = revealCount(line.text, this.elapsed, TEXT_SPEEDS[this.speed]);
    const nextCount = Math.min(line.text.length, Math.max(this.visibleCount, revealed));
    const previousCount = this.visibleCount;
    if (nextCount !== previousCount) {
      this.visibleCount = nextCount;
      this.textElement.textContent = line.text.slice(0, nextCount);
    }

    const complete = nextCount === line.text.length;
    this.continueCue.hidden = !complete;
    this.continueButton.setAttribute('aria-label', complete ? 'Advance dialogue' : 'Reveal full line');
    if (allowSound && nextCount > previousCount && nextCount >= this.nextBlip) {
      this.sound?.('blip');
      this.nextBlip = nextCount + 3;
    }
  }

  private close(callDone: boolean): void {
    const wasOpen = this.open;
    const done = this.onDone;
    this.open = false;
    this.root.hidden = true;
    this.lines = [];
    this.onDone = undefined;
    if (!wasOpen) return;
    this.sound?.('close');
    if (callDone) done?.();
  }
}

type AreaCardHandle = { element: HTMLDivElement; timer: number };
let activeAreaCard: AreaCardHandle | null = null;

function removeAreaCard(handle: AreaCardHandle): void {
  window.clearTimeout(handle.timer);
  handle.element.remove();
  if (activeAreaCard === handle) activeAreaCard = null;
  releaseStyle();
}

/** Shows one non-blocking area title card, replacing the previous card. */
export function showAreaCard(title: string, subtitle: string, ms = 2600): void {
  if (activeAreaCard) removeAreaCard(activeAreaCard);
  retainStyle();

  const element = makeElement('div', 'dialogue-area-card');
  element.setAttribute('role', 'status');
  element.setAttribute('aria-live', 'polite');
  element.setAttribute('aria-atomic', 'true');
  const titleElement = makeElement('h2', 'dialogue-area-title');
  titleElement.textContent = title;
  const subtitleElement = makeElement('p', 'dialogue-area-subtitle');
  subtitleElement.textContent = subtitle;
  element.append(titleElement, subtitleElement);

  const duration = Number.isFinite(ms) ? Math.max(0, ms) : 2600;
  element.style.animationDuration = `${duration}ms`;
  const handle: AreaCardHandle = { element, timer: 0 };
  activeAreaCard = handle;
  document.body.appendChild(element);
  handle.timer = window.setTimeout(() => removeAreaCard(handle), duration + 80);
}

type BarkHandle = { element: HTMLDivElement; timer: number };
const activeBarks: BarkHandle[] = [];

function removeBark(handle: BarkHandle): void {
  window.clearTimeout(handle.timer);
  handle.element.remove();
  const index = activeBarks.indexOf(handle);
  if (index >= 0) activeBarks.splice(index, 1);
  releaseStyle();
}

/** Adds a floating, boxless bark and drops the oldest when two are visible. */
export function showBark(text: string, speakerName: string, screenX: number, screenY: number): void {
  const oldest = activeBarks[0];
  if (activeBarks.length >= 2 && oldest) removeBark(oldest);
  retainStyle();

  const element = makeElement('div', 'dialogue-bark');
  element.setAttribute('role', 'status');
  element.setAttribute('aria-live', 'polite');
  const speaker = makeElement('span', 'dialogue-bark-speaker');
  speaker.textContent = speakerName;
  const line = makeElement('span', 'dialogue-bark-text');
  line.textContent = text;
  element.append(speaker, line);
  element.style.left = `${screenX}px`;
  element.style.top = `${screenY}px`;

  const handle: BarkHandle = { element, timer: 0 };
  activeBarks.push(handle);
  document.body.appendChild(element);
  handle.timer = window.setTimeout(() => removeBark(handle), 2480);
}
