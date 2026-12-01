import type { AABB } from './collision';
import { moveCircle } from './collision';
import type { SpriteRig } from './billboard';
import type { BuildStats } from './relics';
import { TUNE, WEAPONS, type WeaponId } from './tune';

export type Buffers = { attack: number; heavy: number; dodge: number; spin: number; javelin: number };

export type Attack = {
  damage: number;
  range: number;
  arc: number;
  ox: number;
  oz: number;
  fx: number;
  fz: number;
  knockback: number;
  isFinisher: boolean;
  isSpin: boolean;
  isDashStrike: boolean;
  kind: 'light' | 'heavy' | 'spin';
  charged: boolean;
  launch: boolean;
  stagger: number;
  /** Short name shown when this swing is a route finisher. */
  finisher: string;
};

export type Player = {
  x: number;
  z: number;
  r: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  weapon: WeaponId;
  facingX: number;
  facingZ: number;
  vx: number;
  vz: number;
  state: 'idle' | 'attack' | 'charge' | 'spin' | 'dodge' | 'hurt' | 'dead';
  stateT: number;
  swing: 1 | 2 | 3;
  swingDur: number;
  comboQueued: boolean;
  /** Next swing waiting at the end of this one. One slot, newest wins. */
  queued: 'light' | 'heavy' | null;
  /** Route so far: L, LL, LLL, LLH, H, HL, HH, D, DH, C. */
  route: string;
  chargeT: number;
  hitCounter: number;
  dashStrikeT: number;
  hasteT: number;
  guaranteedCrit: boolean;
  iframes: number;
  perfectDodgeWindow: number;
  spinCd: number;
  dodgeCd: number;
  javelinCd: number;
  javelinMaxCd: number;
  dodgeX: number;
  dodgeZ: number;
  hitIds: Set<number>;
  attack: Attack | null;
  cue: 'swing' | 'heavy' | 'spin' | 'dodge' | 'javelin' | null;
  alive: boolean;
  /** Dash ignores phase-tagged solids while this is set. */
  phaseVerb: boolean;
  stamina: number;
  maxStamina: number;
  /** Seconds after a grapple yank where a riposte hits harder. */
  hookT: number;
  /** Seconds left in the dodge hop. Stretch while this is up. */
  hopT: number;
  /** Seconds left in the landing squash after a hop. */
  landT: number;
  rig: SpriteRig;
};

export function createPlayer(rig: SpriteRig, stats: BuildStats): Player {
  const maxHp = TUNE.playerHp + stats.maxHpBonus;
  return {
    x: 0,
    z: 9,
    r: TUNE.playerRadius,
    hp: maxHp,
    maxHp,
    shield: stats.roomShields,
    maxShield: stats.roomShields,
    weapon: 'sword',
    facingX: 0,
    facingZ: -1,
    vx: 0,
    vz: 0,
    state: 'idle',
    stateT: 0,
    swing: 1,
    swingDur: WEAPONS.sword.swingDur[0],
    comboQueued: false,
    queued: null,
    route: '',
    chargeT: 0,
    hitCounter: 0,
    dashStrikeT: 0,
    hasteT: 0,
    guaranteedCrit: false,
    iframes: 0,
    perfectDodgeWindow: 0,
    spinCd: 0,
    dodgeCd: 0,
    javelinCd: 0,
    javelinMaxCd: TUNE.javelinCd * stats.javelinCdMult,
    dodgeX: 0,
    dodgeZ: -1,
    hitIds: new Set<number>(),
    attack: null,
    cue: null,
    alive: true,
    phaseVerb: false,
    stamina: 100,
    maxStamina: 100,
    hookT: 0,
    hopT: 0,
    landT: 0,
    rig,
  };
}

export function resetPlayerForRun(p: Player, stats: BuildStats, x = 0, z = 9): void {
  p.maxHp = TUNE.playerHp + stats.maxHpBonus;
  p.hp = p.maxHp;
  p.maxShield = stats.roomShields;
  p.shield = stats.roomShields;
  p.x = x;
  p.z = z;
  p.facingX = 0;
  p.facingZ = -1;
  p.vx = 0;
  p.vz = 0;
  p.state = 'idle';
  p.stateT = 0;
  p.swing = 1;
  p.comboQueued = false;
  p.queued = null;
  p.route = '';
  p.chargeT = 0;
  p.hitCounter = 0;
  p.dashStrikeT = 0;
  p.hasteT = 0;
  p.guaranteedCrit = false;
  p.iframes = 0;
  p.perfectDodgeWindow = 0;
  p.spinCd = 0;
  p.dodgeCd = 0;
  p.javelinCd = 0;
  p.javelinMaxCd = TUNE.javelinCd * stats.javelinCdMult;
  p.hitIds.clear();
  p.attack = null;
  p.cue = null;
  p.alive = true;
  p.phaseVerb = false;
  p.maxStamina = 100;
  p.stamina = p.maxStamina;
  p.hookT = 0;
  p.hopT = 0;
  p.landT = 0;
  p.rig.mesh.visible = true;
  p.rig.scaleX.value = 1;
  p.rig.scaleY.value = 1;
  p.rig.flash.value = 0;
  p.rig.emissive.value.set(0, 0, 0);
}

export function refreshPlayerRoom(p: Player, stats: BuildStats, x: number, z: number): void {
  p.x = x;
  p.z = z;
  p.vx = 0;
  p.vz = 0;
  p.facingX = 0;
  p.facingZ = -1;
  p.state = 'idle';
  p.stateT = 0;
  p.attack = null;
  p.maxShield = stats.roomShields;
  p.shield = stats.roomShields;
  p.javelinMaxCd = TUNE.javelinCd * stats.javelinCdMult;
  p.hopT = 0;
  p.landT = 0;
}

function face(p: Player, x: number, z: number): void {
  const d = Math.hypot(x, z);
  if (d > 0.001) {
    p.facingX = x / d;
    p.facingZ = z / d;
  }
}

type StrikeProfile = {
  dur: number;
  damage: number;
  range: number;
  arc: number;
  knock: number;
  stagger: number;
  launch: boolean;
  finisher: string;
  dash: boolean;
};

/** Placeholder timings. Not locked. Halberd adds reach and a point of damage at the call site. */
function profileFor(route: string): StrikeProfile {
  const table: Record<string, StrikeProfile> = {
    L: { dur: 0.3, damage: 1, range: 1.4, arc: 2.05, knock: 1, stagger: 1, launch: false, finisher: '', dash: false },
    LL: { dur: 0.28, damage: 1, range: 1.5, arc: 2.15, knock: 1.05, stagger: 1, launch: false, finisher: '', dash: false },
    LLL: { dur: 0.44, damage: 2, range: 1.78, arc: 2.7, knock: 1.45, stagger: 2, launch: false, finisher: 'CRESCENT', dash: false },
    LLH: { dur: 0.5, damage: 3, range: 1.72, arc: 1.55, knock: 1.7, stagger: 4, launch: true, finisher: 'LAUNCH', dash: false },
    H: { dur: 0.46, damage: 2, range: 1.9, arc: 1.5, knock: 1.65, stagger: 3, launch: false, finisher: '', dash: false },
    HL: { dur: 0.3, damage: 2, range: 1.55, arc: 2.2, knock: 1.2, stagger: 2, launch: false, finisher: 'CRUSH', dash: false },
    HH: { dur: 0.56, damage: 4, range: 2.05, arc: 2.35, knock: 2.1, stagger: 4, launch: false, finisher: 'SLAM', dash: false },
    D: { dur: 0.26, damage: 2, range: 1.72, arc: 1.85, knock: 1.25, stagger: 2, launch: false, finisher: 'DASH', dash: true },
    DH: { dur: 0.42, damage: 3, range: 1.95, arc: 1.5, knock: 1.8, stagger: 4, launch: true, finisher: 'DIVE', dash: true },
    C: { dur: 0.58, damage: 4, range: 2.2, arc: 1.7, knock: 2.2, stagger: 5, launch: true, finisher: 'CHARGE', dash: false },
  };
  return table[route] ?? table.L;
}

function extendRoute(route: string, kind: 'light' | 'heavy', charged: boolean, fromDash: boolean): string {
  if (charged) return 'C';
  if (fromDash && route === '') return kind === 'heavy' ? 'DH' : 'D';
  if (route === '') return kind === 'light' ? 'L' : 'H';
  if (route === 'L' && kind === 'light') return 'LL';
  if (route === 'LL' && kind === 'light') return 'LLL';
  if (route === 'LL' && kind === 'heavy') return 'LLH';
  if (route === 'H' && kind === 'light') return 'HL';
  if (route === 'H' && kind === 'heavy') return 'HH';
  if (route === 'D' && kind === 'heavy') return 'DH';
  return kind === 'light' ? 'L' : 'H';
}

function canFollow(route: string, want: 'light' | 'heavy'): boolean {
  if (route === 'L' && want === 'light') return true;
  if (route === 'LL') return true;
  if (route === 'H') return true;
  if (route === 'D' && want === 'heavy') return true;
  return false;
}

function beginStrike(p: Player, kind: 'light' | 'heavy', charged: boolean, fromDash: boolean): void {
  const route = extendRoute(fromDash ? '' : p.route, kind, charged, fromDash);
  const prof = profileFor(route);
  const pole = p.weapon === 'halberd' ? 1 : 0;
  p.route = route;
  p.state = 'attack';
  p.stateT = 0;
  p.swing = route === 'LLL' || route === 'HH' || route === 'LLH' ? 3 : route === 'LL' || route === 'HL' ? 2 : 1;
  p.swingDur = (prof.dur + pole * 0.05) * (p.hasteT > 0 ? 0.82 : 1);
  p.queued = null;
  p.comboQueued = false;
  p.chargeT = 0;
  p.hitIds.clear();
  p.cue = kind === 'heavy' || charged ? 'heavy' : 'swing';
  p.attack = null;
}

function beginSpin(p: Player, stats: BuildStats): void {
  p.state = 'spin';
  p.stateT = 0;
  p.comboQueued = false;
  p.hitIds.clear();
  p.spinCd = TUNE.spinCd * stats.spinCdMult;
  p.cue = 'spin';
}

function beginDodge(p: Player, wishX: number, wishZ: number, stats: BuildStats): void {
  const d = Math.hypot(wishX, wishZ);
  if (d > 0.2) face(p, wishX, wishZ);
  p.dodgeX = p.facingX;
  p.dodgeZ = p.facingZ;
  p.state = 'dodge';
  p.stateT = 0;
  p.attack = null;
  p.iframes = Math.max(p.iframes, TUNE.dodgeIFrame * stats.dodgeIFrameMult);
  p.perfectDodgeWindow = 0.2;
  p.dodgeCd = TUNE.dodgeCd * stats.dodgeCdMult;
  p.dashStrikeT = TUNE.dodgeTime + TUNE.dashStrikeWindow;
  p.hopT = TUNE.dodgeTime;
  p.landT = 0;
  p.vx = 0;
  p.vz = 0;
  p.cue = 'dodge';
}

export function updatePlayer(
  p: Player,
  dt: number,
  wishX: number,
  wishZ: number,
  aim: { x: number; z: number } | null,
  buffers: Buffers,
  solids: readonly AABB[],
  control: boolean,
  stats: BuildStats,
  phaseDash = false,
  heavyHeld = false,
): void {
  p.cue = null;
  p.iframes = Math.max(0, p.iframes - dt);
  p.perfectDodgeWindow = Math.max(0, p.perfectDodgeWindow - dt);
  p.dashStrikeT = Math.max(0, p.dashStrikeT - dt);
  p.hopT = Math.max(0, p.hopT - dt);
  p.landT = Math.max(0, p.landT - dt);
  p.hasteT = Math.max(0, p.hasteT - dt);
  p.spinCd = Math.max(0, p.spinCd - dt);
  p.dodgeCd = Math.max(0, p.dodgeCd - dt);
  p.javelinCd = Math.max(0, p.javelinCd - dt);
  p.hookT = Math.max(0, p.hookT - dt);
  if (p.state === 'idle') p.stamina = Math.min(p.maxStamina, p.stamina + 22 * dt);
  p.javelinMaxCd = TUNE.javelinCd * stats.javelinCdMult;
  p.attack = null;

  if (!p.alive) {
    p.state = 'dead';
    p.stateT += dt;
    p.rig.walking.value = 0;
    return;
  }
  if (!control) {
    p.stateT += dt;
    p.rig.walking.value = 0;
    return;
  }

  if (aim && p.state !== 'dodge' && p.state !== 'hurt') {
    face(p, aim.x - p.x, aim.z - p.z);
  } else if (p.state === 'idle' && (wishX !== 0 || wishZ !== 0)) {
    face(p, wishX, wishZ);
  }

  const canCancelToDodge = p.state === 'idle'
    || p.state === 'charge'
    || (p.state === 'attack' && p.stateT > p.swingDur * 0.42)
    || (p.state === 'hurt' && p.stateT > 0.08);

  const lateAttack = p.state === 'attack' && p.stateT > p.swingDur * 0.34;
  const want: 'light' | 'heavy' | null = buffers.heavy > 0 && buffers.heavy >= buffers.attack
    ? 'heavy'
    : buffers.attack > 0
      ? 'light'
      : null;

  // Javelin cast works cleanly from idle or late attack recovery
  if ((p.state === 'idle' || lateAttack) && buffers.javelin > 0 && p.javelinCd <= 0) {
    buffers.javelin = 0;
    p.javelinCd = p.javelinMaxCd;
    p.cue = 'javelin';
  } else if (canCancelToDodge && buffers.dodge > 0 && p.dodgeCd <= 0) {
    buffers.dodge = 0;
    p.queued = null;
    p.route = '';
    beginDodge(p, wishX, wishZ, stats);
  } else if ((p.state === 'idle' || lateAttack) && buffers.spin > 0 && p.spinCd <= 0) {
    buffers.spin = 0;
    p.route = '';
    beginSpin(p, stats);
  } else if (p.state === 'idle' && want === 'heavy') {
    buffers.heavy = 0;
    buffers.attack = 0;
    p.state = 'charge';
    p.stateT = 0;
    p.chargeT = 0;
    p.attack = null;
  } else if (p.state === 'idle' && want === 'light') {
    buffers.attack = 0;
    beginStrike(p, 'light', false, p.dashStrikeT > 0);
  } else if (lateAttack && want && canFollow(p.route, want)) {
    buffers.attack = 0;
    buffers.heavy = 0;
    p.queued = want;
  }

  p.stateT += dt;
  const spec = WEAPONS[p.weapon];

  if (p.state === 'charge') {
    p.chargeT += dt;
    p.rig.emissive.value.set(0.85, 0.45, 0.08);
    const release = !heavyHeld || p.chargeT >= 0.9;
    if (release) {
      const charged = p.chargeT >= 0.28;
      beginStrike(p, 'heavy', charged, p.dashStrikeT > 0 && !charged);
    }
  } else if (p.state === 'attack') {
    const prof = profileFor(p.route);
    const pole = p.weapon === 'halberd' ? 1 : 0;
    const startFrac = prof.finisher ? 0.28 : 0.2;
    const endFrac = prof.finisher ? 0.7 : 0.6;
    const active = p.stateT >= p.swingDur * startFrac && p.stateT <= p.swingDur * endFrac;
    if (active) {
      const isDash = prof.dash || p.dashStrikeT > 0;
      const isFinisher = prof.finisher !== '';
      p.attack = {
        damage: prof.damage + pole + (isFinisher ? stats.finisherBonusDmg : 0) + (isDash && p.route === 'D' ? 1 : 0),
        range: prof.range + pole * 0.48 + (isDash ? 0.2 : 0),
        arc: prof.arc,
        ox: p.x + p.facingX * 0.36,
        oz: p.z + p.facingZ * 0.36,
        fx: p.facingX,
        fz: p.facingZ,
        knockback: spec.knockback * stats.knockbackMult * prof.knock,
        isFinisher,
        isSpin: false,
        isDashStrike: isDash,
        kind: p.route === 'H' || p.route === 'HH' || p.route === 'LLH' || p.route === 'DH' || p.route === 'C' ? 'heavy' : 'light',
        charged: p.route === 'C',
        launch: prof.launch,
        stagger: prof.stagger + (pole && isFinisher ? 1 : 0),
        finisher: prof.finisher,
      };
      const lungeSpeed = spec.lunge * (isDash ? 1.45 : p.route === 'H' || p.route === 'C' ? 0.7 : 1);
      const step = moveCircle(p.x, p.z, p.r, p.facingX * lungeSpeed * dt, p.facingZ * lungeSpeed * dt, solids);
      p.x = step.x;
      p.z = step.z;
    }
    if (p.stateT >= p.swingDur) {
      const follow = p.queued ?? (buffers.heavy > 0 ? 'heavy' : buffers.attack > 0 ? 'light' : null);
      if (follow && canFollow(p.route, follow)) {
        buffers.attack = 0;
        buffers.heavy = 0;
        beginStrike(p, follow, false, false);
      } else {
        p.queued = null;
        p.state = 'idle';
        p.stateT = 0;
      }
    }
  } else if (p.state === 'spin') {
    if (p.stateT >= 0.08 && p.stateT <= 0.38) {
      p.attack = {
        damage: spec.spinDmg + stats.finisherBonusDmg,
        range: spec.spinRange,
        arc: 7,
        ox: p.x,
        oz: p.z,
        fx: p.facingX,
        fz: p.facingZ,
        knockback: spec.knockback * stats.knockbackMult * 1.25,
        isFinisher: true,
        isSpin: true,
        isDashStrike: false,
        kind: 'spin',
        charged: false,
        launch: false,
        stagger: 2,
        finisher: '',
      };
    }
    if (p.stateT >= TUNE.spinTime) p.state = 'idle';
  } else if (p.state === 'dodge') {
    const k = 1 - p.stateT / TUNE.dodgeTime;
    const speed = TUNE.dodgeSpeed * stats.moveSpeedMult * (0.38 + 0.62 * Math.max(0, k));
    const dodgeSolids = phaseDash ? solids.filter((box) => !box.phase) : solids;
    const step = moveCircle(p.x, p.z, p.r, p.dodgeX * speed * dt, p.dodgeZ * speed * dt, dodgeSolids);
    p.x = step.x;
    p.z = step.z;
    if (p.stateT >= TUNE.dodgeTime) {
      p.state = 'idle';
      p.stateT = 0;
      p.hopT = 0;
      p.landT = 0.16;
    }
  } else if (p.state === 'hurt') {
    const step = moveCircle(p.x, p.z, p.r, p.vx * dt, p.vz * dt, solids);
    p.x = step.x;
    p.z = step.z;
    if (p.stateT >= TUNE.hurtTime) p.state = 'idle';
  } else {
    if (p.stateT > 0.45) p.route = '';
    const len = Math.hypot(wishX, wishZ) || 1;
    const scale = Math.hypot(wishX, wishZ) > 1 ? 1 / len : 1;
    const hasteMult = p.hasteT > 0 ? 1.28 : 1;
    const speed = TUNE.playerSpeed * stats.moveSpeedMult * hasteMult;
    const step = moveCircle(
      p.x,
      p.z,
      p.r,
      wishX * scale * speed * dt + p.vx * dt,
      wishZ * scale * speed * dt + p.vz * dt,
      solids,
    );
    p.x = step.x;
    p.z = step.z;
  }

  const decay = Math.exp(-TUNE.knockDecay * dt);
  p.vx *= decay;
  p.vz *= decay;
  p.rig.walking.value = p.state === 'idle' && Math.hypot(wishX, wishZ) > 0.15 ? 1 : 0;

  // Subtle cyan/gold aura when Haste or Guaranteed Crit is active
  if (p.state === 'charge') {
    p.rig.emissive.value.set(0.9, 0.42, 0.05);
  } else if (p.guaranteedCrit) {
    p.rig.emissive.value.set(0.55, 0.42, 0.08);
  } else if (p.hasteT > 0) {
    p.rig.emissive.value.set(0.12, 0.45, 0.65);
  } else {
    p.rig.emissive.value.set(0, 0, 0);
  }

  buffers.attack = Math.max(0, buffers.attack - dt);
  buffers.heavy = Math.max(0, buffers.heavy - dt);
  buffers.dodge = Math.max(0, buffers.dodge - dt);
  buffers.spin = Math.max(0, buffers.spin - dt);
  buffers.javelin = Math.max(0, buffers.javelin - dt);
}

export type HurtOutcome = 'hit' | 'shield' | 'perfect' | 'immune';

export function hurtPlayer(
  p: Player,
  amount: number,
  dirX: number,
  dirZ: number,
  knock: number,
  assistMode: boolean,
): HurtOutcome {
  if (!p.alive) return 'immune';
  if (p.iframes > 0) {
    if (p.state === 'dodge' && p.perfectDodgeWindow > 0) {
      p.perfectDodgeWindow = 0;
      return 'perfect';
    }
    return 'immune';
  }
  if (p.shield > 0) {
    p.shield -= 1;
    p.iframes = TUNE.hurtIFrame * 0.8;
    p.vx = dirX * knock * 0.5;
    p.vz = dirZ * knock * 0.5;
    p.rig.flash.value = 0.85;
    return 'shield';
  }

  // Hades-style Assist Mode reduces heavy hits smoothly without zeroing danger
  const finalDmg = assistMode ? Math.max(1, Math.round(amount * 0.65)) : amount;
  p.hp = Math.max(0, p.hp - finalDmg);
  p.iframes = TUNE.hurtIFrame;
  p.vx = dirX * knock;
  p.vz = dirZ * knock;
  p.rig.flash.value = 1;
  p.attack = null;
  p.route = '';
  p.queued = null;
  p.chargeT = 0;
  if (p.hp <= 0) {
    p.alive = false;
    p.state = 'dead';
    p.stateT = 0;
  } else {
    p.state = 'hurt';
    p.stateT = 0;
  }
  return 'hit';
}

export function coneHit(a: Attack, x: number, z: number, r: number): boolean {
  const dx = x - a.ox;
  const dz = z - a.oz;
  const d = Math.hypot(dx, dz);
  if (d > a.range + r) return false;
  if (a.arc >= 6 || d < Math.max(0.001, r * 0.35)) return true;
  return (dx / d) * a.fx + (dz / d) * a.fz >= Math.cos(a.arc / 2);
}
