export type OverlayMode = 'none' | 'dead' | 'won';

export class Hud {
  private readonly hearts: HTMLElement;
  private readonly braziers: HTMLElement;
  private readonly boss: HTMLElement;
  private readonly bossFill: HTMLElement;
  private readonly prompt: HTMLElement;
  private readonly title: HTMLElement;
  private readonly overlay: HTMLElement;
  private readonly overlayTitle: HTMLElement;
  private readonly overlaySub: HTMLElement;
  private readonly badge: HTMLElement;
  private readonly vignette: HTMLElement;
  private readonly shake: HTMLButtonElement;
  onShakeToggle: (() => void) | null = null;

  constructor() {
    this.hearts = must('hearts');
    this.braziers = must('braziers');
    this.boss = must('boss');
    this.bossFill = must('boss-fill');
    this.prompt = must('prompt');
    this.title = must('title');
    this.overlay = must('overlay');
    this.overlayTitle = must('overlay-title');
    this.overlaySub = must('overlay-sub');
    this.badge = must('badge');
    this.vignette = must('vignette');
    this.shake = must('shake') as HTMLButtonElement;
    this.shake.addEventListener('click', () => this.onShakeToggle?.());
  }

  setHearts(hp: number, max: number): void {
    this.hearts.replaceChildren();
    for (let i = 0; i < max; i++) {
      const pip = document.createElement('span');
      pip.className = i < hp ? 'pip on' : 'pip off';
      this.hearts.appendChild(pip);
    }
  }

  setBraziers(lit: number, total: number): void {
    this.braziers.replaceChildren();
    for (let i = 0; i < total; i++) {
      const bowl = document.createElement('span');
      bowl.className = i < lit ? 'bowl on' : 'bowl off';
      this.braziers.appendChild(bowl);
    }
  }

  setBoss(show: boolean, hp: number, max: number): void {
    this.boss.classList.toggle('hidden', !show);
    const ratio = max <= 0 ? 0 : Math.max(0, hp) / max;
    this.bossFill.style.transform = `scaleX(${ratio})`;
  }

  setPrompt(text: string): void {
    this.prompt.textContent = text;
  }

  setTitleVisible(visible: boolean): void {
    this.title.classList.toggle('hide', !visible);
  }

  setOverlay(mode: OverlayMode): void {
    this.overlay.classList.toggle('hidden', mode === 'none');
    if (mode === 'dead') {
      this.overlayTitle.textContent = 'THE CRYPT KEEPS YOU';
      this.overlaySub.textContent = 'Press R to stand back up';
    } else if (mode === 'won') {
      this.overlayTitle.textContent = 'THE ASHEN DOOR OPENS';
      this.overlaySub.textContent = 'A proposal, not a promise. Press R to run it again.';
    }
  }

  setBadge(text: string): void {
    this.badge.textContent = text;
  }

  setLow(low: boolean): void {
    this.vignette.classList.toggle('low', low);
  }

  setShakeReduced(reduced: boolean): void {
    this.shake.textContent = reduced ? 'Shake: low' : 'Shake: full';
  }
}

function must(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el;
}
