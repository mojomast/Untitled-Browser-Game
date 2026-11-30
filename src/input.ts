/** Keyboard and mouse. KeyboardEvent.code so WASD follows the physical keys on any layout. */
export class Input {
  private held = new Set<string>();
  private pressed = new Set<string>();

  mouseX = window.innerWidth * 0.5;
  mouseY = window.innerHeight * 0.5;
  mouseLeft = false;
  mouseRight = false;

  attackEdge = false;
  dodgeEdge = false;
  restartEdge = false;
  shakeEdge = false;
  startEdge = false;

  constructor(target: Window = window) {
    target.addEventListener('keydown', (e) => {
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (e.repeat) return;
      this.held.add(e.code);
      this.pressed.add(e.code);
    });
    target.addEventListener('keyup', (e) => this.held.delete(e.code));
    target.addEventListener('blur', () => {
      this.held.clear();
      this.mouseLeft = false;
      this.mouseRight = false;
    });
    target.addEventListener('mousemove', (e) => {
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
    });
    target.addEventListener('mousedown', (e) => {
      const el = e.target as HTMLElement | null;
      if (el?.closest('#title, #end, button')) return;
      if (e.button === 0) {
        this.mouseLeft = true;
        this.attackEdge = true;
      }
      if (e.button === 2) this.mouseRight = true;
    });
    target.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseLeft = false;
      if (e.button === 2) this.mouseRight = false;
    });
    target.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  isDown(code: string): boolean {
    return this.held.has(code);
  }

  /** x is right, y is up the screen. */
  moveAxis(): { x: number; y: number } {
    const x = (this.isDown('KeyD') || this.isDown('ArrowRight') ? 1 : 0) - (this.isDown('KeyA') || this.isDown('ArrowLeft') ? 1 : 0);
    const y = (this.isDown('KeyW') || this.isDown('ArrowUp') ? 1 : 0) - (this.isDown('KeyS') || this.isDown('ArrowDown') ? 1 : 0);
    return { x, y };
  }

  beginFrame(): void {
    if (this.pressed.has('KeyJ')) this.attackEdge = true;
    if (this.pressed.has('Space') || this.pressed.has('ShiftLeft') || this.pressed.has('ShiftRight') || this.pressed.has('KeyK')) {
      this.dodgeEdge = true;
    }
    if (this.pressed.has('KeyR')) this.restartEdge = true;
    if (this.pressed.has('KeyV')) this.shakeEdge = true;
    if (this.pressed.has('Enter')) this.startEdge = true;
    this.pressed.clear();
  }

  endFrame(): void {
    this.attackEdge = false;
    this.dodgeEdge = false;
    this.restartEdge = false;
    this.shakeEdge = false;
    this.startEdge = false;
  }
}
