/**
 * Keyboard + mouse. Attack and dash presses are buffered so a slightly early
 * press still comes out. KeyboardEvent.code so WASD works on AZERTY.
 */

const ATTACK = new Set(['KeyJ']);
const DASH = new Set(['Space', 'ShiftLeft', 'ShiftRight', 'KeyK']);

export class Input {
  private held = new Set<string>();
  private edges: string[] = [];
  private attackUntil = 0;
  private dashUntil = 0;
  private gestureCbs: Array<() => void> = [];
  private gestured = false;

  mouseX = window.innerWidth * 0.5;
  mouseY = window.innerHeight * 0.5;
  readonly bufferMs = 140;

  constructor(target: Window = window) {
    target.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.held.add(e.code);
      this.edges.push(e.code);
      if (ATTACK.has(e.code)) this.attackUntil = performance.now() + this.bufferMs;
      if (DASH.has(e.code)) this.dashUntil = performance.now() + this.bufferMs;
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      this.noteGesture();
    });
    target.addEventListener('keyup', (e) => this.held.delete(e.code));
    target.addEventListener('blur', () => {
      this.held.clear();
      this.attackUntil = 0;
      this.dashUntil = 0;
    });
    target.addEventListener('pointermove', (e) => {
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
    });
    target.addEventListener('pointerdown', (e) => {
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
      if (e.button === 0) this.attackUntil = performance.now() + this.bufferMs;
      if (e.button === 2) this.dashUntil = performance.now() + this.bufferMs;
      this.noteGesture();
    });
    target.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  onFirstGesture(cb: () => void): void {
    if (this.gestured) cb();
    else this.gestureCbs.push(cb);
  }

  private noteGesture(): void {
    if (this.gestured) return;
    this.gestured = true;
    for (const cb of this.gestureCbs) cb();
    this.gestureCbs = [];
  }

  isDown(code: string): boolean {
    return this.held.has(code);
  }

  wasPressed(code: string): boolean {
    return this.edges.includes(code);
  }

  /** Movement axis. x is right, y is up the screen (forward is -Z in the world). */
  moveAxis(): { x: number; y: number } {
    const x = (this.isDown('KeyD') || this.isDown('ArrowRight') ? 1 : 0) - (this.isDown('KeyA') || this.isDown('ArrowLeft') ? 1 : 0);
    const y = (this.isDown('KeyW') || this.isDown('ArrowUp') ? 1 : 0) - (this.isDown('KeyS') || this.isDown('ArrowDown') ? 1 : 0);
    return { x, y };
  }

  peekAttack(): boolean {
    return performance.now() <= this.attackUntil;
  }

  peekDash(): boolean {
    return performance.now() <= this.dashUntil;
  }

  consumeAttack(): boolean {
    if (performance.now() > this.attackUntil) return false;
    this.attackUntil = 0;
    return true;
  }

  consumeDash(): boolean {
    if (performance.now() > this.dashUntil) return false;
    this.dashUntil = 0;
    return true;
  }

  clearBuffers(): void {
    this.attackUntil = 0;
    this.dashUntil = 0;
  }

  endFrame(): void {
    this.edges = [];
  }
}
