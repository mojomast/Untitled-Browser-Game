/** Keyboard + mouse. Uses KeyboardEvent.code so WASD works on any layout. */

export type Buttons = {
  attack: boolean;
  dodge: boolean;
  spin: boolean;
  restart: boolean;
  grade: boolean;
  shake: boolean;
  start: boolean;
};

export class Input {
  private held = new Set<string>();
  private pressed = new Set<string>();
  private canvas: HTMLElement | null = null;
  mx = 0;
  my = 0;
  aimFresh = 0;
  leftEdge = false;
  rightEdge = false;

  attach(canvas: HTMLElement): void {
    this.canvas = canvas;
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (!this.held.has(e.code)) this.pressed.add(e.code);
      this.held.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.held.delete(e.code));
    window.addEventListener('blur', () => {
      this.held.clear();
      this.pressed.clear();
    });
    window.addEventListener('mousemove', (e) => {
      this.mx = e.clientX;
      this.my = e.clientY;
      this.aimFresh = 1.6;
    });
    canvas.addEventListener('mousedown', (e) => {
      this.mx = e.clientX;
      this.my = e.clientY;
      this.aimFresh = 1.6;
      if (e.button === 0) this.leftEdge = true;
      if (e.button === 2) this.rightEdge = true;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  isDown(code: string): boolean {
    return this.held.has(code);
  }

  /** Wish direction on the ground. +x east, +z south (toward the camera). */
  wish(): { x: number; z: number } {
    const x = (this.isDown('KeyD') || this.isDown('ArrowRight') ? 1 : 0) - (this.isDown('KeyA') || this.isDown('ArrowLeft') ? 1 : 0);
    const z = (this.isDown('KeyS') || this.isDown('ArrowDown') ? 1 : 0) - (this.isDown('KeyW') || this.isDown('ArrowUp') ? 1 : 0);
    return { x, z };
  }

  /** Edges since the previous endFrame. `start` is any gameplay key. */
  edges(): Buttons {
    const key = (code: string) => this.pressed.has(code);
    const attack = this.leftEdge || key('KeyJ') || key('KeyF');
    const spin = this.rightEdge || key('KeyK');
    const dodge = key('Space') || key('ShiftLeft') || key('ShiftRight');
    const start = this.pressed.size > 0 || this.leftEdge || this.rightEdge;
    return {
      attack,
      dodge,
      spin,
      restart: key('KeyR'),
      grade: key('KeyP'),
      shake: key('KeyG'),
      start,
    };
  }

  endFrame(): void {
    this.pressed.clear();
    this.leftEdge = false;
    this.rightEdge = false;
  }

  clearHeld(): void {
    this.held.clear();
    this.pressed.clear();
    this.leftEdge = false;
    this.rightEdge = false;
  }

  canvasSize(): { w: number; h: number } {
    const r = this.canvas?.getBoundingClientRect();
    return { w: r?.width || window.innerWidth, h: r?.height || window.innerHeight };
  }
}
