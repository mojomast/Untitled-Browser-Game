/**
 * Unified Keyboard + Mouse + Browser Gamepad API input.
 * Uses KeyboardEvent.code so WASD follows physical keys on any layout,
 * and polls standard gamepads with twin-stick aiming & dual-rumble haptics.
 */
export class Input {
  private held = new Set<string>();
  private pressed = new Set<string>();
  private padPrev: boolean[] = [];

  mouseX = window.innerWidth * 0.5;
  mouseY = window.innerHeight * 0.5;
  mouseLeft = false;
  mouseRight = false;

  /** Switches automatically between mouse aim and gamepad right-stick aim. */
  aimMode: 'mouse' | 'stick' = 'mouse';
  stickAimX = 0;
  stickAimY = 0;
  gamepadConnected = false;

  attackEdge = false;
  attackHeld = false;
  dodgeEdge = false;
  pounceEdge = false;
  blockHeld = false;
  blockEdge = false;
  restartEdge = false;
  shakeEdge = false;
  moodEdge = false;
  /** Escape or gamepad Start. Not preventDefault'd, so the browser can leave fullscreen. */
  menuEdge = false;
  startEdge = false;
  choiceEdge: number | null = null;

  private prevBlock = false;
  private padMoveX = 0;
  private padMoveY = 0;
  private virtualMoveX = 0;
  private virtualMoveY = 0;
  private virtualBlock = false;
  private virtualAttack = false;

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
      this.aimMode = 'mouse';
    });
    target.addEventListener('mousedown', (e) => {
      const el = e.target as HTMLElement | null;
      if (el?.closest('#title, #end, #charm-modal, #settings-drawer, #pause, #help, #touch-ui, #top-controls, button, select, input, label')) return;
      if (e.button === 0) {
        this.mouseLeft = true;
        this.attackEdge = true;
      }
      if (e.button === 2) {
        this.mouseRight = true;
      }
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

  /** x is right, y is up the screen. Combines keyboard and gamepad left stick/D-pad. */
  moveAxis(): { x: number; y: number } {
    const kx =
      (this.isDown('KeyD') || this.isDown('ArrowRight') ? 1 : 0) -
      (this.isDown('KeyA') || this.isDown('ArrowLeft') ? 1 : 0);
    const ky =
      (this.isDown('KeyW') || this.isDown('ArrowUp') ? 1 : 0) -
      (this.isDown('KeyS') || this.isDown('ArrowDown') ? 1 : 0);
    let x = Math.abs(kx) > 0 ? kx : this.padMoveX;
    let y = Math.abs(ky) > 0 ? ky : this.padMoveY;
    if (Math.abs(x) < 0.01 && Math.abs(y) < 0.01) {
      x = this.virtualMoveX;
      y = this.virtualMoveY;
    }
    return { x, y };
  }

  /** Touch stick. x right, y up the screen. Values are already normalized. */
  setVirtualMove(x: number, y: number): void {
    this.virtualMoveX = Math.max(-1, Math.min(1, x));
    this.virtualMoveY = Math.max(-1, Math.min(1, y));
  }

  setVirtualBlock(down: boolean): void {
    this.virtualBlock = down;
  }

  pulseAttack(): void {
    this.attackEdge = true;
    this.virtualAttack = true;
  }

  releaseAttack(): void {
    this.virtualAttack = false;
  }

  pulseDodge(): void {
    this.dodgeEdge = true;
  }

  pulsePounce(): void {
    this.pounceEdge = true;
  }

  pulseMenu(): void {
    this.menuEdge = true;
  }

  rumble(strong: number, weak: number, durationMs: number, disabled: boolean): void {
    if (disabled || typeof navigator.getGamepads !== 'function') return;
    const pads = navigator.getGamepads();
    for (const pad of pads) {
      if (!pad || !pad.connected) continue;
      const actuator = (pad as Gamepad & {
        vibrationActuator?: { playEffect?: (type: string, opts: Record<string, number>) => Promise<void> };
      }).vibrationActuator;
      if (actuator?.playEffect) {
        void actuator
          .playEffect('dual-rumble', {
            startDelay: 0,
            duration: durationMs,
            weakMagnitude: Math.min(1, weak),
            strongMagnitude: Math.min(1, strong),
          })
          .catch(() => {});
        break;
      }
    }
  }

  beginFrame(): void {
    // Keyboard edges
    if (this.pressed.has('KeyJ')) this.attackEdge = true;
    if (
      this.pressed.has('Space') ||
      this.pressed.has('ShiftLeft') ||
      this.pressed.has('ShiftRight') ||
      this.pressed.has('KeyK')
    ) {
      this.dodgeEdge = true;
    }
    if (this.pressed.has('KeyQ') || this.pressed.has('KeyF')) this.pounceEdge = true;
    if (this.pressed.has('KeyR')) this.restartEdge = true;
    if (this.pressed.has('KeyV')) this.shakeEdge = true;
    if (this.pressed.has('KeyM')) this.moodEdge = true;
    if (this.pressed.has('Escape')) this.menuEdge = true;
    if (this.pressed.has('Enter')) this.startEdge = true;
    if (this.pressed.has('Digit1')) this.choiceEdge = 0;
    if (this.pressed.has('Digit2')) this.choiceEdge = 1;
    if (this.pressed.has('Digit3')) this.choiceEdge = 2;

    let padAttackHeld = false;
    let padBlockHeld = false;
    this.padMoveX = 0;
    this.padMoveY = 0;

    // Poll standard browser Gamepad API
    const pads = typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : [];
    const pad = Array.from(pads).find((p): p is Gamepad => Boolean(p && p.connected));
    this.gamepadConnected = Boolean(pad);

    if (pad) {
      const dead = 0.17;
      const lx = Math.abs(pad.axes[0] ?? 0) > dead ? (pad.axes[0] ?? 0) : 0;
      const ly = Math.abs(pad.axes[1] ?? 0) > dead ? -(pad.axes[1] ?? 0) : 0;
      const dpadX = (pad.buttons[15]?.pressed ? 1 : 0) - (pad.buttons[14]?.pressed ? 1 : 0);
      const dpadY = (pad.buttons[12]?.pressed ? 1 : 0) - (pad.buttons[13]?.pressed ? 1 : 0);
      this.padMoveX = dpadX !== 0 ? dpadX : lx;
      this.padMoveY = dpadY !== 0 ? dpadY : ly;

      const rx = pad.axes[2] ?? 0;
      const ry = pad.axes[3] ?? 0;
      if (Math.hypot(rx, ry) > 0.28) {
        this.aimMode = 'stick';
        this.stickAimX = rx;
        this.stickAimY = ry;
      } else if (Math.hypot(this.padMoveX, this.padMoveY) > 0.35 && this.aimMode === 'stick') {
        this.stickAimX = this.padMoveX;
        this.stickAimY = -this.padMoveY;
      }

      const btn = (idx: number) => Boolean(pad.buttons[idx]?.pressed);
      const edge = (idx: number) => btn(idx) && !this.padPrev[idx];

      // A(0), X(2), RB(5), RT(7) -> Attack
      padAttackHeld = btn(0) || btn(2) || btn(5) || btn(7);
      if (edge(0) || edge(2) || edge(5) || edge(7)) this.attackEdge = true;
      // B(1), LT(6) -> Dodge
      if (edge(1) || edge(6)) this.dodgeEdge = true;
      // LB(4), Y(3) -> Block/Parry
      padBlockHeld = btn(4) || btn(3);
      // A(0) confirms menus. Start(9) pauses or confirms the title. R3(11) pounces.
      if (edge(0)) this.startEdge = true;
      if (edge(9)) {
        this.menuEdge = true;
        this.startEdge = true;
      }
      if (edge(11)) this.pounceEdge = true;
      if (edge(8)) this.restartEdge = true;
      if (edge(14)) this.choiceEdge = 0;
      if (edge(12)) this.choiceEdge = 1;
      if (edge(15)) this.choiceEdge = 2;

      this.padPrev = pad.buttons.map((b) => Boolean(b.pressed));
    } else {
      this.padPrev = [];
    }

    this.attackHeld = this.mouseLeft || this.isDown('KeyJ') || padAttackHeld || this.virtualAttack;
    this.blockHeld = this.mouseRight || this.isDown('KeyL') || padBlockHeld || this.virtualBlock;
    this.blockEdge = this.blockHeld && !this.prevBlock;
    this.prevBlock = this.blockHeld;
    this.pressed.clear();
  }

  endFrame(): void {
    this.attackEdge = false;
    this.dodgeEdge = false;
    this.blockEdge = false;
    this.restartEdge = false;
    this.shakeEdge = false;
    this.moodEdge = false;
    this.menuEdge = false;
    this.pounceEdge = false;
    this.startEdge = false;
    this.choiceEdge = null;
  }
}
