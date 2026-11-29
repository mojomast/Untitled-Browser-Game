/** Tracks which keys are currently held. Uses KeyboardEvent.code so WASD works on any layout (AZERTY included). */
export class Input {
  private held = new Set<string>();

  constructor(target: Window = window) {
    target.addEventListener('keydown', (e) => this.held.add(e.code));
    target.addEventListener('keyup', (e) => this.held.delete(e.code));
    target.addEventListener('blur', () => this.held.clear());
  }

  isDown(code: string): boolean {
    return this.held.has(code);
  }

  /** Movement axis in the range -1..1 on x (right) and y (forward/up the screen). */
  moveAxis(): { x: number; y: number } {
    const x = (this.isDown('KeyD') || this.isDown('ArrowRight') ? 1 : 0) - (this.isDown('KeyA') || this.isDown('ArrowLeft') ? 1 : 0);
    const y = (this.isDown('KeyW') || this.isDown('ArrowUp') ? 1 : 0) - (this.isDown('KeyS') || this.isDown('ArrowDown') ? 1 : 0);
    return { x, y };
  }
}
