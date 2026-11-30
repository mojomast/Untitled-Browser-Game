export class Hud {
  private hearts: HTMLElement;
  private boss: HTMLElement;
  private bossFill: HTMLElement;
  private toast: HTMLElement;
  private manual: HTMLElement;
  private title: HTMLElement;
  private end: HTMLElement;
  private endTitle: HTMLElement;
  private endBody: HTMLElement;
  private banner: HTMLElement;
  private vignette: HTMLElement;
  private badge: HTMLElement;
  private toastUntil = 0;

  constructor() {
    this.hearts = must('#hearts');
    this.boss = must('#boss');
    this.bossFill = must('#boss-fill');
    this.toast = must('#toast');
    this.manual = must('#manual');
    this.title = must('#title');
    this.end = must('#end');
    this.endTitle = must('#end-title');
    this.endBody = must('#end-body');
    this.banner = must('#banner');
    this.vignette = must('#vignette');
    this.badge = must('#badge');
    for (let i = 0; i < 5; i++) {
      const heart = document.createElement('span');
      heart.textContent = '♥';
      this.hearts.append(heart);
    }
  }

  setRenderer(label: string): void {
    this.badge.textContent = label;
  }

  showTitle(show: boolean): void {
    this.title.hidden = !show;
  }

  setHearts(hp: number, max: number): void {
    const nodes = this.hearts.children;
    for (let i = 0; i < nodes.length; i++) {
      nodes[i].classList.toggle('on', i < hp);
      nodes[i].classList.toggle('off', i >= hp);
    }
    const missing = Math.max(0, max - hp) / max;
    this.vignette.style.opacity = String(missing * 0.85);
  }

  setBoss(name: string | null, ratio: number): void {
    this.boss.hidden = name === null;
    if (name !== null) this.bossFill.style.width = `${Math.max(0, Math.min(1, ratio)) * 100}%`;
  }

  say(text: string, seconds = 2.6): void {
    this.toast.textContent = text;
    this.toast.classList.add('show');
    this.toastUntil = performance.now() + seconds * 1000;
  }

  tick(): void {
    if (this.toastUntil > 0 && performance.now() > this.toastUntil) {
      this.toast.classList.remove('show');
      this.toastUntil = 0;
    }
  }

  showManual(show: boolean): void {
    this.manual.hidden = !show;
  }

  showDeath(): void {
    this.end.hidden = false;
    this.endTitle.textContent = 'The garden grows over you';
    this.endBody.textContent = 'Press R, or the button, to try the path again.';
  }

  showBanner(text: string): void {
    this.banner.hidden = false;
    this.banner.textContent = text;
  }

  clearOverlays(): void {
    this.end.hidden = true;
    this.banner.hidden = true;
    this.manual.hidden = true;
  }
}

function must(sel: string): HTMLElement {
  const el = document.querySelector(sel);
  if (!(el instanceof HTMLElement)) throw new Error(`Missing ${sel}`);
  return el;
}
