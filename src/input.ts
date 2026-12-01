/** Keyboard + mouse + HTML5 Gamepad API (twin-stick aiming & menu navigation). */

export type Buttons = {
  attack: boolean;
  dodge: boolean;
  spin: boolean;
  javelin: boolean;
  swapWeapon: boolean;
  interact: boolean;
  restart: boolean;
  grade: boolean;
  quality: boolean;
  shake: boolean;
  mute: boolean;
  start: boolean;
  pick1: boolean;
  pick2: boolean;
  pick3: boolean;
  menuLeft: boolean;
  menuRight: boolean;
  menuConfirm: boolean;
  riposte: boolean;
  pause: boolean;
  /** Gamepad Start, separate from Escape so the title screen can begin a run. */
  startBtn: boolean;
  pick4: boolean;
};

export type TouchAction = 'attack' | 'dodge' | 'spin' | 'javelin' | 'riposte' | 'pause';

export class Input {
  private held = new Set<string>();
  private pressed = new Set<string>();
  private canvas: HTMLElement | null = null;
  private prevGpButtons: boolean[] = [];
  private prevAxisDir = 0;

  mx = 0;
  my = 0;
  aimFresh = 0;
  leftEdge = false;
  rightEdge = false;
  midEdge = false;
  gamepadConnected = false;
  gpAimX = 0;
  gpAimZ = 0;
  gpAimFresh = 0;

  private virt = {
    attack: false,
    dodge: false,
    spin: false,
    javelin: false,
    riposte: false,
    pause: false,
    wishX: 0,
    wishZ: 0,
  };

  /** On-screen stick. x east, z south, each about −1…1. */
  setStick(x: number, z: number): void {
    this.virt.wishX = x;
    this.virt.wishZ = z;
  }

  pulse(action: TouchAction): void {
    if (action === 'attack') this.virt.attack = true;
    else if (action === 'dodge') this.virt.dodge = true;
    else if (action === 'spin') this.virt.spin = true;
    else if (action === 'javelin') this.virt.javelin = true;
    else if (action === 'riposte') this.virt.riposte = true;
    else this.virt.pause = true;
  }

  attach(canvas: HTMLElement): void {
    this.canvas = canvas;
    window.addEventListener('keydown', (e) => {
      // Allow typing in the seed input field without hijacking keys
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space' || e.code === 'Tab' || e.code.startsWith('Arrow')) e.preventDefault();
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
      if (e.button === 1) {
        e.preventDefault();
        this.midEdge = true;
      }
      if (e.button === 2) this.rightEdge = true;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('gamepadconnected', () => {
      this.gamepadConnected = true;
    });
    window.addEventListener('gamepaddisconnected', () => {
      this.gamepadConnected = false;
    });
  }

  private activePad(): Gamepad | null {
    const pads = navigator.getGamepads?.();
    if (!pads) return null;
    for (const p of pads) {
      if (p && p.connected) {
        this.gamepadConnected = true;
        return p;
      }
    }
    return null;
  }

  isDown(code: string): boolean {
    return this.held.has(code);
  }

  /** Wish direction on the ground. +x east, +z south (toward camera). */
  wish(): { x: number; z: number } {
    let x = (this.isDown('KeyD') || this.isDown('ArrowRight') ? 1 : 0)
      - (this.isDown('KeyA') || this.isDown('ArrowLeft') ? 1 : 0);
    let z = (this.isDown('KeyS') || this.isDown('ArrowDown') ? 1 : 0)
      - (this.isDown('KeyW') || this.isDown('ArrowUp') ? 1 : 0);

    const pad = this.activePad();
    if (pad) {
      const ax = pad.axes[0] ?? 0;
      const az = pad.axes[1] ?? 0;
      if (Math.hypot(ax, az) > 0.18) {
        x = ax;
        z = az;
      } else {
        // D-pad fallback (buttons 12..15)
        if (pad.buttons[14]?.pressed) x = -1;
        if (pad.buttons[15]?.pressed) x = 1;
        if (pad.buttons[12]?.pressed) z = -1;
        if (pad.buttons[13]?.pressed) z = 1;
      }
      const rx = pad.axes[2] ?? 0;
      const rz = pad.axes[3] ?? 0;
      if (Math.hypot(rx, rz) > 0.28) {
        const len = Math.hypot(rx, rz);
        this.gpAimX = rx / len;
        this.gpAimZ = rz / len;
        this.gpAimFresh = 1.4;
      }
    }
    if (x === 0 && z === 0 && Math.hypot(this.virt.wishX, this.virt.wishZ) > 0.16) {
      x = this.virt.wishX;
      z = this.virt.wishZ;
    }
    const mag = Math.hypot(x, z);
    if (mag > 1) return { x: x / mag, z: z / mag };
    return { x, z };
  }

  /** Edges since previous endFrame, combining keyboard, mouse, and gamepad. */
  edges(): Buttons {
    const key = (code: string) => this.pressed.has(code);
    const pad = this.activePad();
    const gpEdge = (idx: number): boolean => {
      if (!pad) return false;
      const cur = Boolean(pad.buttons[idx]?.pressed);
      const prev = Boolean(this.prevGpButtons[idx]);
      return cur && !prev;
    };

    let gpAxisLeft = false;
    let gpAxisRight = false;
    if (pad) {
      const ax = pad.axes[0] ?? 0;
      const dir = ax < -0.55 ? -1 : ax > 0.55 ? 1 : 0;
      if (dir !== 0 && dir !== this.prevAxisDir) {
        if (dir < 0) gpAxisLeft = true;
        else gpAxisRight = true;
      }
      this.prevAxisDir = dir;
    } else {
      this.prevAxisDir = 0;
    }

    const attack = this.leftEdge || key('KeyJ') || key('KeyF') || gpEdge(2) || gpEdge(7) || this.virt.attack;
    const spin = this.rightEdge || key('KeyK') || gpEdge(1) || gpEdge(6) || this.virt.spin;
    const dodge = key('Space') || key('ShiftLeft') || key('ShiftRight') || gpEdge(0) || this.virt.dodge;
    const javelin = this.midEdge || key('KeyE') || key('KeyL') || gpEdge(3) || gpEdge(5) || this.virt.javelin;
    const swapWeapon = key('Tab') || key('KeyC') || gpEdge(4);
    const interact = key('KeyE') || key('Enter') || gpEdge(0);
    const gpAnyStart = gpEdge(0) || gpEdge(2) || gpEdge(9);

    if (pad) {
      this.prevGpButtons = pad.buttons.map((b) => Boolean(b.pressed));
    } else {
      this.prevGpButtons = [];
    }

    const start = this.pressed.size > 0 || this.leftEdge || this.rightEdge || gpAnyStart;
    return {
      attack,
      dodge,
      spin,
      javelin,
      swapWeapon,
      interact,
      restart: key('KeyR') || gpEdge(8),
      grade: key('KeyP'),
      quality: key('KeyV'),
      shake: key('KeyG'),
      mute: key('KeyM'),
      start,
      pick1: key('Digit1'),
      pick2: key('Digit2'),
      pick3: key('Digit3'),
      pick4: key('Digit4'),
      menuLeft: key('ArrowLeft') || key('KeyA') || gpEdge(14) || gpAxisLeft,
      menuRight: key('ArrowRight') || key('KeyD') || gpEdge(15) || gpAxisRight,
      menuConfirm: key('Enter') || key('Space') || gpEdge(0),
      riposte: key('KeyQ') || this.virt.riposte,
      pause: key('Escape') || this.virt.pause,
      startBtn: gpEdge(9),
    };
  }

  endFrame(): void {
    this.pressed.clear();
    this.leftEdge = false;
    this.rightEdge = false;
    this.midEdge = false;
    this.virt.attack = false;
    this.virt.dodge = false;
    this.virt.spin = false;
    this.virt.javelin = false;
    this.virt.riposte = false;
    this.virt.pause = false;
  }

  clearHeld(): void {
    this.held.clear();
    this.pressed.clear();
    this.leftEdge = false;
    this.rightEdge = false;
    this.midEdge = false;
  }

  canvasSize(): { w: number; h: number } {
    const r = this.canvas?.getBoundingClientRect();
    return { w: r?.width || window.innerWidth, h: r?.height || window.innerHeight };
  }
}
