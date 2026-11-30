const HELD_PREVENT = new Set([
  'Space',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
]);

/**
 * Keyboard and mouse for the proposal slice.
 * Edges last until `endFrame()`, so a press during hitstop can be latched first.
 */
export class Input {
  private held = new Set<string>();
  private edges = new Set<string>();
  readonly mouse = { x: 0, y: 0, moved: false, down: false, downAt: 0 };
  /** Set on a short click. Cleared in `endFrame`. */
  attackEdge = false;
  /** Set when a held click is released. Cleared in `endFrame`. */
  sparkEdge = false;
  private fromCanvas = false;

  constructor(canvas: HTMLCanvasElement) {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (HELD_PREVENT.has(e.code)) e.preventDefault();
      this.held.add(e.code);
      this.edges.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.held.delete(e.code));
    window.addEventListener('blur', () => {
      this.held.clear();
      this.mouse.down = false;
      this.fromCanvas = false;
    });
    window.addEventListener('pointermove', (e) => {
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
      if (Math.hypot(e.movementX, e.movementY) > 0.5) this.mouse.moved = true;
    });
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      this.fromCanvas = true;
      this.mouse.down = true;
      this.mouse.downAt = performance.now();
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
    });
    window.addEventListener('pointerup', (e) => {
      if (e.button !== 0) return;
      const was = this.fromCanvas;
      const ms = performance.now() - this.mouse.downAt;
      this.mouse.down = false;
      this.fromCanvas = false;
      if (!was) return;
      if (ms < 180) this.attackEdge = true;
      else this.sparkEdge = true;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  heldKey(code: string): boolean {
    return this.held.has(code);
  }

  edge(code: string): boolean {
    return this.edges.has(code);
  }

  /** Camera-relative stick. W moves toward -Z (into the crypt, up the screen). */
  moveAxis(): { x: number; z: number } {
    const x = (this.heldKey('KeyD') || this.heldKey('ArrowRight') ? 1 : 0) - (this.heldKey('KeyA') || this.heldKey('ArrowLeft') ? 1 : 0);
    const z = (this.heldKey('KeyS') || this.heldKey('ArrowDown') ? 1 : 0) - (this.heldKey('KeyW') || this.heldKey('ArrowUp') ? 1 : 0);
    return { x, z };
  }

  holdMs(): number {
    if (!this.mouse.down) return 0;
    return performance.now() - this.mouse.downAt;
  }

  wantsUnlock(): boolean {
    return this.held.size > 0 || this.edges.size > 0 || this.mouse.down || this.attackEdge || this.sparkEdge;
  }

  endFrame(): void {
    this.edges.clear();
    this.attackEdge = false;
    this.sparkEdge = false;
  }
}
