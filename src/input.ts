/**
 * Keyboard, mouse, touch, and the standard Gamepad mapping.
 * Polls getGamepads() every frame. A pad already plugged in only appears
 * after the first button, which is what the Gamepad API specifies.
 */
import type { PadLayout } from './game/metro';
import { ACTIONS, defaultSettings } from './game/settings';

export type InputDevice = 'key' | 'pad' | 'touch';
export type NavDir = 'up' | 'down' | 'left' | 'right';

export interface SimPad {
  axes: number[];
  buttons: boolean[];
  mapping?: string;
  connected?: boolean;
  id?: string;
}

/**
 * Garden keeps the right thumb on the stick: RT is light, RB is heavy.
 * A stays a light alias so face-button mash and menu confirm still attack.
 * Shield uses the same attacks and only swaps block (Y) with sight (LB).
 * Placeholder layout, not a SPEC lock.
 */
const GARDEN = { light: [7, 0], heavy: [5], dodge: [1], block: [4], burrow: [2], sight: [3], glide: [6], pounce: [11] };
const SHIELD = { light: [7, 0], heavy: [5], dodge: [1], block: [3], burrow: [2], sight: [4], glide: [6], pounce: [11] };

function radial(x: number, y: number, dead: number): { x: number; y: number } {
  const m = Math.hypot(x, y);
  if (m < dead || m < 1e-5) return { x: 0, y: 0 };
  const scale = Math.min(1, (m - dead) / (1 - dead)) / m;
  return { x: x * scale, y: y * scale };
}

function freshBinds(): Record<string, string[]> {
  const defaults = defaultSettings().binds;
  const binds: Record<string, string[]> = {};
  for (const action of ACTIONS) binds[action] = [...defaults[action]];
  return binds;
}

export class Input {
  private held = new Set<string>();
  private pressed = new Set<string>();
  private padPrev: boolean[] = [];
  private navCooldown = 0;
  private warnedBare = false;
  private sim: SimPad | null = null;
  private binds = freshBinds();

  mouseX = window.innerWidth * 0.5;
  mouseY = window.innerHeight * 0.5;
  mouseLeft = false;
  mouseRight = false;
  mouseHeavy = false;

  aimMode: 'mouse' | 'stick' = 'mouse';
  stickAimX = 0;
  stickAimY = 0;
  gamepadConnected = false;
  padId = '';
  device: InputDevice = 'key';
  /** Radial deadzone, written from the save each frame. */
  deadzone = 0.18;
  padLayout: PadLayout = 'garden';
  onHotplug: ((connected: boolean, name: string, bare: boolean) => void) | null = null;

  attackEdge = false;
  attackHeld = false;
  heavyEdge = false;
  heavyHeld = false;
  dodgeEdge = false;
  pounceEdge = false;
  burrowEdge = false;
  glideEdge = false;
  sightHeld = false;
  blockHeld = false;
  blockEdge = false;
  restartEdge = false;
  shakeEdge = false;
  moodEdge = false;
  menuEdge = false;
  menuHeld = false;
  startEdge = false;
  confirmEdge = false;
  cancelEdge = false;
  mapEdge = false;
  journalEdge = false;
  interactEdge = false;
  questTrackerEdge = false;
  questPingHeld = false;
  navEdge: NavDir | null = null;
  choiceEdge: number | null = null;

  private prevBlock = false;
  private padMoveX = 0;
  private padMoveY = 0;
  private virtualMoveX = 0;
  private virtualMoveY = 0;
  private virtualBlock = false;
  private virtualAttack = false;
  private virtualHeavy = false;
  private virtualSight = false;

  constructor(target: Window = window) {
    target.addEventListener('keydown', (e) => {
      if (e.code === 'Space' || e.code.startsWith('Arrow') || e.code === 'Tab' || this.binds.map.includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.held.add(e.code);
      this.pressed.add(e.code);
      this.device = 'key';
    });
    target.addEventListener('keyup', (e) => this.held.delete(e.code));
    target.addEventListener('blur', () => {
      this.held.clear();
      this.mouseLeft = false;
      this.mouseRight = false;
      this.mouseHeavy = false;
      this.virtualSight = false;
    });
    target.addEventListener('mousemove', (e) => {
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
      this.aimMode = 'mouse';
    });
    target.addEventListener('mousedown', (e) => {
      const el = e.target as HTMLElement | null;
      if (el?.closest('#title, #end, #charm-modal, #settings-drawer, #pause, #help, #touch-ui, #top-controls, #map-screen, .dialogue-panel, .journal-overlay, .lf-ends-screen, button, select, input, label')) return;
      this.device = 'key';
      if (e.button === 0) {
        this.mouseLeft = true;
        this.attackEdge = true;
      }
      if (e.button === 1) {
        e.preventDefault();
        this.mouseHeavy = true;
        this.heavyEdge = true;
      }
      if (e.button === 2) this.mouseRight = true;
    });
    target.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseLeft = false;
      if (e.button === 1) this.mouseHeavy = false;
      if (e.button === 2) this.mouseRight = false;
    });
    target.addEventListener('contextmenu', (e) => e.preventDefault());
    target.addEventListener('gamepadconnected', (e) => {
      const bare = e.gamepad.mapping !== 'standard';
      this.onHotplug?.(true, e.gamepad.id || 'Gamepad', bare);
    });
    target.addEventListener('gamepaddisconnected', (e) => {
      this.onHotplug?.(false, e.gamepad.id || 'Gamepad', false);
    });
  }

  setBinds(binds: Record<string, string[]>): void {
    const next = freshBinds();
    for (const action of ACTIONS) {
      const codes = binds[action];
      if (Array.isArray(codes) && codes.length > 0) next[action] = [...codes];
    }
    this.binds = next;
  }

  private pressedAction(action: string): boolean {
    const codes = this.binds[action] ?? [];
    for (const code of codes) if (this.pressed.has(code)) return true;
    return false;
  }

  private downAction(action: string): boolean {
    const codes = this.binds[action] ?? [];
    for (const code of codes) if (this.held.has(code)) return true;
    return false;
  }

  isDown(code: string): boolean {
    return this.held.has(code);
  }

  moveAxis(): { x: number; y: number } {
    const kx = (this.downAction('moveRight') ? 1 : 0) - (this.downAction('moveLeft') ? 1 : 0);
    const ky = (this.downAction('moveUp') ? 1 : 0) - (this.downAction('moveDown') ? 1 : 0);
    let x = Math.abs(kx) > 0 ? kx : this.padMoveX;
    let y = Math.abs(ky) > 0 ? ky : this.padMoveY;
    if (Math.abs(x) < 0.01 && Math.abs(y) < 0.01) {
      x = this.virtualMoveX;
      y = this.virtualMoveY;
    }
    return { x, y };
  }

  setVirtualMove(x: number, y: number): void {
    this.device = 'touch';
    this.virtualMoveX = Math.max(-1, Math.min(1, x));
    this.virtualMoveY = Math.max(-1, Math.min(1, y));
  }

  setVirtualBlock(down: boolean): void {
    this.device = 'touch';
    this.virtualBlock = down;
  }

  pulseAttack(): void {
    this.device = 'touch';
    this.attackEdge = true;
    this.virtualAttack = true;
  }

  releaseAttack(): void {
    this.virtualAttack = false;
  }

  pulseHeavy(): void {
    this.device = 'touch';
    this.heavyEdge = true;
    this.virtualHeavy = true;
  }

  releaseHeavy(): void {
    this.virtualHeavy = false;
  }

  pulseDodge(): void {
    this.device = 'touch';
    this.dodgeEdge = true;
  }

  pulsePounce(): void {
    this.device = 'touch';
    this.pounceEdge = true;
  }

  pulseBurrow(): void {
    this.device = 'touch';
    this.burrowEdge = true;
  }

  pulseGlide(): void {
    this.device = 'touch';
    this.glideEdge = true;
  }

  pulseSight(down: boolean): void {
    this.device = 'touch';
    this.virtualSight = down;
  }

  pulseMenu(): void {
    this.device = 'touch';
    this.menuEdge = true;
  }

  pulseMap(): void {
    this.device = 'touch';
    this.mapEdge = true;
  }

  /** Headless stand-in that travels the same poll path as a real standard pad. */
  setSimPad(pad: SimPad | null): void {
    this.sim = pad;
  }

  rumble(strong: number, weak: number, durationMs: number, disabled: boolean): void {
    if (disabled) return;
    const pads = this.livePads();
    for (const pad of pads) {
      const actuator = pad.vibrationActuator as (GamepadHapticActuator & { effects?: ReadonlyArray<string> }) | null;
      if (!actuator?.playEffect) continue;
      const effects = actuator.effects;
      if (effects && effects.length > 0 && !effects.includes('dual-rumble')) continue;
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

  private livePads(): Gamepad[] {
    if (typeof navigator.getGamepads !== 'function') return [];
    return Array.from(navigator.getGamepads()).filter((p): p is Gamepad => Boolean(p && p.connected));
  }

  beginFrame(realDt = 1 / 60): void {
    if (this.pressedAction('attack')) this.attackEdge = true;
    if (this.pressedAction('heavy')) this.heavyEdge = true;
    if (this.pressedAction('dodge')) this.dodgeEdge = true;
    if (this.pressedAction('pounce')) this.pounceEdge = true;
    if (this.pressedAction('burrow')) this.burrowEdge = true;
    if (this.pressedAction('glide')) this.glideEdge = true;
    if (this.pressedAction('interact')) this.interactEdge = true;
    if (this.pressedAction('map')) this.mapEdge = true;
    if (this.pressedAction('journal')) this.journalEdge = true;
    if (this.pressedAction('questTracker')) this.questTrackerEdge = true;
    this.questPingHeld = this.downAction('questPing');
    if (this.pressedAction('restart')) this.restartEdge = true;
    if (this.pressedAction('shake')) this.shakeEdge = true;
    if (this.pressedAction('mood')) this.moodEdge = true;
    if (this.pressedAction('pause')) this.menuEdge = true;
    this.menuHeld = this.downAction('pause');
    if (this.pressed.has('Enter')) {
      this.startEdge = true;
      this.confirmEdge = true;
    }
    if (this.pressed.has('Digit1')) this.choiceEdge = 0;
    if (this.pressed.has('Digit2')) this.choiceEdge = 1;
    if (this.pressed.has('Digit3')) this.choiceEdge = 2;
    if (this.pressedAction('moveUp')) this.navEdge = this.navEdge ?? 'up';
    if (this.pressedAction('moveDown')) this.navEdge = this.navEdge ?? 'down';
    if (this.pressedAction('moveLeft')) this.navEdge = this.navEdge ?? 'left';
    if (this.pressedAction('moveRight')) this.navEdge = this.navEdge ?? 'right';

    const scheme = this.padLayout === 'shield' ? SHIELD : GARDEN;
    let padAttackHeld = false;
    let padHeavyHeld = false;
    let padBlockHeld = false;
    this.padMoveX = 0;
    this.padMoveY = 0;
    this.sightHeld = this.downAction('sight') || this.virtualSight;

    const real = this.livePads()[0];
    const sim = this.sim && this.sim.connected !== false ? this.sim : null;
    const pad = real ?? (sim
      ? ({
          id: sim.id ?? 'sim',
          index: 0,
          connected: true,
          mapping: sim.mapping ?? 'standard',
          timestamp: performance.now(),
          axes: sim.axes,
          buttons: sim.buttons.map((pressed) => ({ pressed, touched: pressed, value: pressed ? 1 : 0 })),
        } as unknown as Gamepad)
      : null);
    this.gamepadConnected = Boolean(pad);

    if (pad) {
      if (pad.mapping !== 'standard' && !this.warnedBare && !sim) {
        this.warnedBare = true;
        this.onHotplug?.(true, pad.id || 'Gamepad', true);
      }
      const dead = Math.min(0.45, Math.max(0.05, this.deadzone));
      const left = radial(pad.axes[0] ?? 0, pad.axes[1] ?? 0, dead);
      const dpadX = (pad.buttons[15]?.pressed ? 1 : 0) - (pad.buttons[14]?.pressed ? 1 : 0);
      const dpadY = (pad.buttons[12]?.pressed ? 1 : 0) - (pad.buttons[13]?.pressed ? 1 : 0);
      this.padMoveX = dpadX !== 0 ? dpadX : left.x;
      this.padMoveY = dpadY !== 0 ? dpadY : -left.y;

      const right = radial(pad.axes[2] ?? 0, pad.axes[3] ?? 0, dead);
      if (Math.hypot(right.x, right.y) > 0.01) {
        this.aimMode = 'stick';
        this.stickAimX = right.x;
        this.stickAimY = right.y; // screen-up (axes[3] < 0) aims away from the camera (-Z)
        this.device = 'pad';
        this.padId = pad.id;
      } else if (Math.hypot(this.padMoveX, this.padMoveY) > 0.2 && this.aimMode === 'stick') {
        this.stickAimX = this.padMoveX;
        this.stickAimY = -this.padMoveY;
      }

      const btn = (idx: number) => Boolean(pad.buttons[idx]?.pressed);
      const edge = (idx: number) => btn(idx) && !this.padPrev[idx];
      const anyEdge = scheme.light.some(edge) || scheme.heavy.some(edge) || scheme.dodge.some(edge) || scheme.block.some(edge) ||
        scheme.burrow.some(edge) || scheme.sight.some(edge) || scheme.glide.some(edge) || scheme.pounce.some(edge) || edge(9) || edge(8) || edge(10) || edge(11);
      if (anyEdge || Math.hypot(left.x, left.y) > 0.2 || Math.hypot(right.x, right.y) > 0.2 || dpadX !== 0 || dpadY !== 0) {
        this.device = 'pad';
        this.padId = pad.id;
      }

      padAttackHeld = scheme.light.some(btn);
      padHeavyHeld = scheme.heavy.some(btn);
      if (scheme.light.some(edge)) {
        this.attackEdge = true;
        this.confirmEdge = true;
      }
      if (scheme.heavy.some(edge)) this.heavyEdge = true;
      if (scheme.dodge.some(edge)) {
        this.dodgeEdge = true;
        this.cancelEdge = true;
      }
      padBlockHeld = scheme.block.some(btn);
      if (scheme.burrow.some(edge)) this.burrowEdge = true;
      if (scheme.glide.some(edge)) this.glideEdge = true;
      if (scheme.sight.some(btn)) this.sightHeld = true;
      if (scheme.pounce.some(edge)) this.pounceEdge = true;
      if (edge(9)) {
        this.menuEdge = true;
        this.startEdge = true;
      }
      this.menuHeld = this.menuHeld || btn(9);
      if (edge(8)) this.mapEdge = true;
      if (edge(12)) this.journalEdge = true;
      if (btn(10)) this.questPingHeld = true;
      if (edge(14)) this.choiceEdge = 0;
      if (edge(12)) this.choiceEdge = 1;
      if (edge(15)) this.choiceEdge = 2;

      let dir: NavDir | null = null;
      if (dpadY > 0 || left.y < -0.55) dir = 'up';
      else if (dpadY < 0 || left.y > 0.55) dir = 'down';
      else if (dpadX < 0 || left.x < -0.55) dir = 'left';
      else if (dpadX > 0 || left.x > 0.55) dir = 'right';
      this.navCooldown = Math.max(0, this.navCooldown - realDt);
      if (dir && (edge(12) || edge(13) || edge(14) || edge(15) || this.navCooldown <= 0)) {
        this.navEdge = dir;
        this.navCooldown = 0.18;
      } else if (!dir) {
        this.navCooldown = 0;
      }

      this.padPrev = pad.buttons.map((b) => Boolean(b.pressed));
    } else {
      this.padPrev = [];
    }

    this.attackHeld = this.mouseLeft || this.downAction('attack') || padAttackHeld || this.virtualAttack;
    this.heavyHeld = this.mouseHeavy || this.downAction('heavy') || padHeavyHeld || this.virtualHeavy;
    this.blockHeld = this.mouseRight || this.downAction('block') || padBlockHeld || this.virtualBlock;
    this.blockEdge = this.blockHeld && !this.prevBlock;
    this.prevBlock = this.blockHeld;
    this.pressed.clear();
  }

  endFrame(): void {
    this.attackEdge = false;
    this.heavyEdge = false;
    this.dodgeEdge = false;
    this.blockEdge = false;
    this.restartEdge = false;
    this.shakeEdge = false;
    this.moodEdge = false;
    this.menuEdge = false;
    this.pounceEdge = false;
    this.burrowEdge = false;
    this.glideEdge = false;
    this.startEdge = false;
    this.confirmEdge = false;
    this.cancelEdge = false;
    this.mapEdge = false;
    this.journalEdge = false;
    this.interactEdge = false;
    this.questTrackerEdge = false;
    this.navEdge = null;
    this.choiceEdge = null;
  }
}
