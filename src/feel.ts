/** Hitstop and trauma shake. Hitstop is a sim freeze; rendering keeps going. */
export class Feel {
  trauma = 0;
  hitstop = 0;
  /** Proposal placeholder: H reduces shake. Not a settings-menu decision. */
  reduced = false;

  addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  addHitstop(seconds: number): void {
    this.hitstop = Math.max(this.hitstop, seconds);
  }

  decay(dt: number): void {
    this.trauma = Math.max(0, this.trauma - dt * 1.5);
  }

  shakeAmp(): number {
    const scale = this.reduced ? 0.18 : 1;
    return this.trauma * this.trauma * 0.42 * scale;
  }
}
