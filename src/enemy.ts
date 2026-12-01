import type { AABB } from './collision';
import { contains, hitsAny, moveCircle } from './collision';
import type { SpriteRig } from './billboard';
import { foeSpec } from './bestiary';
import type { FoeModel } from './foemodels';
import { createDangerDisc, createLane, type TelegraphLane, type TelegraphRing } from './vfx';

export type EnemyKind =
  | 'beetle'
  | 'skeleton'
  | 'wisp'
  | 'golem'
  | 'boss'
  | 'shade'
  | 'moth'
  | 'bulwark'
  | 'lancer'
  | 'chanter'
  | 'seneschal'
  | 'hexer'
  | 'gargoyle'
  | 'mite'
  | 'sentinel'
  | 'caster'
  | 'charger'
  | 'swooper'
  | 'burrower'
  | 'splitter'
  | 'harrier';

export type BossVariant = 'sovereign' | 'warden';

export type Enemy = {
  id: number;
  kind: EnemyKind;
  isElite: boolean;
  name: string;
  x: number;
  z: number;
  r: number;
  hp: number;
  maxHp: number;
  facingX: number;
  facingZ: number;
  vx: number;
  vz: number;
  state: 'sleep' | 'idle' | 'patrol' | 'tele' | 'charge' | 'slash' | 'cast' | 'slam' | 'recover' | 'hurt' | 'dead';
  stateT: number;
  /** Seconds this enemy has been simulated. Drives AI wobble instead of the wall clock. */
  aliveT: number;
  teleKind: 'charge' | 'slash' | 'cast' | 'slam' | 'nova' | 'blink' | 'mine' | 'bash' | 'chant' | 'thrust' | 'yank' | 'hex' | 'dive' | 'beam' | 'burrow';
  variant: BossVariant;
  mineX: number;
  mineZ: number;
  didSummon: boolean;
  teleDur: number;
  recoverDur: number;
  chargeDur: number;
  chargeSpeed: number;
  attackX: number;
  attackZ: number;
  goalX: number;
  goalZ: number;
  home: AABB;
  touchCd: number;
  invuln: number;
  pattern: number;
  triggered: boolean;
  awake: boolean;
  alive: boolean;
  // Status effects & breach
  burnT: number;
  burnTick: number;
  chillT: number;
  shockT: number;
  wallSlamCd: number;
  cue: 'impact' | 'slashHit' | 'firebolt' | 'novaBolts' | 'burnTick' | 'wallSlam' | 'die' | 'roar' | 'mine' | 'summon' | 'block' | 'deflect' | 'interrupt' | 'yank' | 'silence' | 'break' | 'land' | 'hex' | 'beam' | null;
  /** Stagger meter. Heavies and ripostes fill it. A full meter opens a punish. */
  poise: number;
  poiseMax: number;
  broken: boolean;
  /** Seconds left in a launch. Landing bounces. */
  airT: number;
  rig: SpriteRig;
  lane: TelegraphLane;
  disc: TelegraphRing;
  model: FoeModel | null;
};

let nextEnemyId = 1;

function isNewKind(kind: EnemyKind): boolean {
  return kind === 'hexer' || kind === 'gargoyle' || kind === 'mite' || kind === 'sentinel'
    || kind === 'caster' || kind === 'charger' || kind === 'swooper' || kind === 'burrower'
    || kind === 'splitter' || kind === 'harrier';
}

function isGaleKind(kind: EnemyKind): boolean {
  return kind === 'caster' || kind === 'charger' || kind === 'swooper' || kind === 'burrower'
    || kind === 'splitter' || kind === 'harrier';
}

function poiseFor(kind: EnemyKind, elite: boolean): number {
  const base = isNewKind(kind) ? foeSpec(kind).poise
    : kind === 'boss' ? 12
      : kind === 'seneschal' ? 10
        : kind === 'golem' || kind === 'bulwark' ? 7
          : kind === 'lancer' ? 5
            : 3;
  return base + (elite ? 2 : 0);
}

export function createEnemy(
  kind: EnemyKind,
  x: number,
  z: number,
  rig: SpriteRig,
  home: AABB,
  isElite = false,
  hpScale = 1,
  variant: BossVariant = 'sovereign',
): Enemy {
  const lane = kind === 'sentinel' ? createLane(0.55, 10.8)
    : kind === 'mite' ? createLane(0.55, 3.2)
      : createLane(kind === 'skeleton' ? 1.15 : 0.85, kind === 'skeleton' ? 2.4 : 5.4);
  const disc = createDangerDisc();
  const newSpec = isNewKind(kind) ? foeSpec(kind) : null;

  const baseHp = newSpec?.hp ?? (kind === 'boss'
    ? (variant === 'warden' ? 22 : 18)
    : kind === 'seneschal' ? 16
      : kind === 'golem' ? 8
        : kind === 'bulwark' ? 7
          : kind === 'beetle' ? 5
            : kind === 'shade' || kind === 'lancer' || kind === 'chanter' ? 4
              : 3);
  const maxHp = Math.max(1, Math.round(baseHp * (isElite ? 1.65 : 1) * hpScale));
  const r = newSpec?.radius ?? (kind === 'boss'
    ? (variant === 'warden' ? 0.98 : 1.05)
    : kind === 'seneschal' ? 0.9
      : kind === 'golem' || kind === 'bulwark' ? 0.78
        : kind === 'beetle' ? 0.56
          : kind === 'shade' ? 0.48
            : 0.46);

  if (variant === 'warden') {
    rig.tint.value.set(1.2, 0.95, 0.72);
    rig.emissive.value.set(0.45, 0.22, 0.05);
  } else if (isElite) {
    rig.tint.value.set(1.22, 0.82, 1.25);
  } else if (kind === 'boss') {
    rig.tint.value.set(1.12, 0.9, 0.72);
  } else if (kind === 'hexer') {
    rig.tint.value.set(0.82, 0.58, 1.25);
    rig.emissive.value.set(0.52, 0.16, 0.85);
  } else if (kind === 'gargoyle') {
    rig.tint.value.set(0.78, 0.82, 0.9);
    rig.emissive.value.set(0.12, 0.16, 0.24);
  } else if (kind === 'mite') {
    rig.tint.value.set(1.25, 0.58, 0.22);
    rig.emissive.value.set(1.0, 0.24, 0.04);
  } else if (kind === 'sentinel') {
    rig.tint.value.set(0.65, 1.1, 1.25);
    rig.emissive.value.set(0.18, 0.65, 0.85);
  } else if (isGaleKind(kind)) {
    const tint = foeSpec(kind).tint;
    const r = ((tint >> 16) & 255) / 255;
    const g = ((tint >> 8) & 255) / 255;
    const b = (tint & 255) / 255;
    rig.tint.value.set(r * 1.2, g * 1.15, b * 1.2);
    rig.emissive.value.set(r * 0.55, g * 0.4, b * 0.7);
  } else if (kind === 'wisp') {
    rig.emissive.value.set(0.85, 0.35, 0.08);
  } else if (kind === 'shade') {
    rig.tint.value.set(0.72, 0.62, 1.15);
    rig.emissive.value.set(0.35, 0.15, 0.7);
  } else if (kind === 'moth') {
    rig.tint.value.set(0.7, 1.05, 1.2);
    rig.emissive.value.set(0.15, 0.55, 0.85);
  } else if (kind === 'beetle') {
    rig.tint.value.set(0.86, 1.06, 0.84);
  } else if (kind === 'bulwark') {
    rig.tint.value.set(0.7, 0.86, 1.25);
    rig.emissive.value.set(0.15, 0.28, 0.55);
  } else if (kind === 'lancer') {
    rig.tint.value.set(1.2, 0.95, 0.55);
    rig.emissive.value.set(0.45, 0.28, 0.05);
  } else if (kind === 'chanter') {
    rig.tint.value.set(0.85, 0.55, 1.2);
    rig.emissive.value.set(0.45, 0.12, 0.7);
  } else if (kind === 'seneschal') {
    rig.tint.value.set(1.15, 0.72, 0.42);
    rig.emissive.value.set(0.55, 0.22, 0.05);
  }

  const names: Record<EnemyKind, string> = {
    beetle: isElite ? 'Obsidian Beetle' : 'Armored Beetle',
    skeleton: isElite ? 'Dread Skeleton' : 'Bone Skeleton',
    wisp: isElite ? 'Inferno Wisp' : 'Fire Wisp',
    golem: isElite ? 'Runic Golem' : 'Stone Golem',
    boss: variant === 'warden' ? 'Ash Warden' : 'Sovereign Beetle',
    shade: isElite ? 'Nightshade' : 'Crypt Shade',
    moth: isElite ? 'Grave Moth' : 'Lantern Moth',
    bulwark: isElite ? 'Aegis Knight' : 'Shield Bulwark',
    lancer: isElite ? 'Ash Pike' : 'Crypt Lancer',
    chanter: isElite ? 'Dirge Chanter' : 'Bell Chanter',
    seneschal: 'Chain Seneschal',
    hexer: isElite ? 'Hex Hierophant' : 'Hex Acolyte',
    gargoyle: isElite ? 'Granite Gargoyle' : 'Gargoyle',
    mite: isElite ? 'Cinder Mite' : 'Ember Mite',
    sentinel: isElite ? 'Prism Castellan' : 'Prism Sentinel',
    caster: isElite ? 'White Cantor' : 'Rime Cantor',
    charger: isElite ? 'Aegis Vanguard' : 'Aegis Charger',
    swooper: isElite ? 'Gale Razor' : 'Gale Swooper',
    burrower: isElite ? 'Salt Wyrm' : 'Salt Burrower',
    splitter: isElite ? 'Glass Brood' : 'Glass Splitter',
    harrier: 'Gale Harrier',
  };

  return {
    id: nextEnemyId++,
    kind,
    isElite,
    name: names[kind],
    x,
    z,
    r,
    hp: maxHp,
    maxHp,
    facingX: 0,
    facingZ: 1,
    vx: 0,
    vz: 0,
    state: kind === 'boss' || kind === 'gargoyle' ? 'sleep' : kind === 'seneschal' ? 'idle' : 'patrol',
    stateT: 0,
    aliveT: 0,
    teleKind: 'charge',
    teleDur: 0.5,
    recoverDur: 0.5,
    chargeDur: kind === 'boss' ? 0.62 : kind === 'mite' ? 0.24 : 0.44,
    chargeSpeed: kind === 'boss' ? 9.5 : kind === 'mite' ? 11.2 : 7.8,
    attackX: 0,
    attackZ: 1,
    goalX: x,
    goalZ: z,
    home,
    touchCd: 0,
    invuln: 0,
    pattern: 0,
    triggered: false,
    awake: kind !== 'boss' && kind !== 'gargoyle',
    alive: true,
    burnT: 0,
    burnTick: 0,
    chillT: 0,
    shockT: 0,
    wallSlamCd: 0,
    poise: 0,
    poiseMax: poiseFor(kind, isElite),
    broken: false,
    airT: 0,
    variant: kind === 'boss' ? variant : 'sovereign',
    mineX: x,
    mineZ: z,
    didSummon: false,
    cue: null,
    rig,
    lane,
    disc,
    model: null,
  };
}

export function wakeBoss(e: Enemy): void {
  if (e.kind !== 'boss' || e.awake || !e.alive) return;
  e.awake = true;
  e.state = 'idle';
  e.stateT = 0;
  e.cue = 'roar';
}

export function hasAnyStatus(e: Enemy): boolean {
  return e.burnT > 0 || e.chillT > 0 || e.shockT > 0;
}

function pickGoal(e: Enemy): void {
  const pad = 1.4;
  e.goalX = e.home.minX + pad + Math.random() * Math.max(1, e.home.maxX - e.home.minX - pad * 2);
  e.goalZ = e.home.minZ + pad + Math.random() * Math.max(1, e.home.maxZ - e.home.minZ - pad * 2);
}

function faceTarget(e: Enemy, px: number, pz: number): void {
  const d = Math.hypot(px - e.x, pz - e.z) || 1;
  e.facingX = (px - e.x) / d;
  e.facingZ = (pz - e.z) / d;
}

function turnToward(e: Enemy, px: number, pz: number, maxTurn: number): void {
  const current = Math.atan2(e.facingX, e.facingZ);
  const desired = Math.atan2(px - e.x, pz - e.z);
  const delta = Math.atan2(Math.sin(desired - current), Math.cos(desired - current));
  const yaw = current + Math.max(-maxTurn, Math.min(maxTurn, delta));
  e.facingX = Math.sin(yaw);
  e.facingZ = Math.cos(yaw);
}

function beginTele(e: Enemy, kind: Enemy['teleKind'], px: number, pz: number, pace = 1): void {
  e.state = 'tele';
  e.stateT = 0;
  e.teleKind = kind;
  e.triggered = false;
  const enraged = e.kind === 'boss' && e.hp <= e.maxHp * 0.5;
  const chillSlow = e.chillT > 0 ? 1.28 : 1;
  if (kind === 'slam') e.teleDur = (e.kind === 'boss' ? 0.62 : 0.68) * chillSlow;
  else if (kind === 'nova') e.teleDur = 0.65 * chillSlow;
  else if (kind === 'cast') e.teleDur = 0.58 * chillSlow;
  else if (kind === 'slash') e.teleDur = 0.42 * chillSlow;
  else if (kind === 'blink') e.teleDur = 0.52 * chillSlow;
  else if (kind === 'hex' || kind === 'dive') {
    e.teleDur = (kind === 'dive' ? 0.9 : 1) * chillSlow;
    e.mineX = px;
    e.mineZ = pz;
  } else if (kind === 'mine') {
    e.teleDur = 0.7 * chillSlow;
    e.mineX = px;
    e.mineZ = pz;
  } else if (kind === 'beam') e.teleDur = 0.9 * chillSlow;
  else if (kind === 'bash') e.teleDur = 0.46 * chillSlow;
  else if (kind === 'chant') e.teleDur = 1.15 * chillSlow;
  else if (kind === 'thrust') e.teleDur = 0.5 * chillSlow;
  else if (kind === 'yank') e.teleDur = 0.62 * chillSlow;
  else if (kind === 'burrow') {
    e.teleDur = 1.05 * chillSlow;
    e.mineX = px;
    e.mineZ = pz;
  } else e.teleDur = (enraged ? 0.38 : e.kind === 'boss' ? 0.54 : e.kind === 'mite' ? 0.35 : 0.48) * chillSlow;
  if (isGaleKind(e.kind)) e.teleDur = foeSpec(e.kind).teleSeconds * chillSlow;
  e.teleDur *= Math.max(0.55, pace);
  if (kind === 'dive') e.teleDur = Math.max(0.8, e.teleDur);
  faceTarget(e, px, pz);
  e.attackX = e.facingX;
  e.attackZ = e.facingZ;
}

function beginRecover(e: Enemy, dur: number): void {
  e.state = 'recover';
  e.stateT = 0;
  e.recoverDur = dur;
  e.lane.mesh.visible = false;
  e.disc.mesh.visible = false;
}

function tryMove(e: Enemy, dx: number, dz: number, solids: readonly AABB[]): boolean {
  const next = moveCircle(e.x, e.z, e.r, dx, dz, solids);
  const blocked = Math.abs(next.x - (e.x + dx)) > 0.002 || Math.abs(next.z - (e.z + dz)) > 0.002;
  if (!contains(e.home, next.x, next.z)) {
    if (e.state === 'charge') beginRecover(e, 0.35);
    return true;
  }
  e.x = next.x;
  e.z = next.z;
  return blocked;
}

export function updateEnemy(
  e: Enemy,
  dt: number,
  px: number,
  pz: number,
  solids: readonly AABB[],
  seePlayer: boolean,
  highContrast: boolean,
  wallSlamBonus: number,
  pace = 1,
): void {
  e.cue = null;
  e.touchCd = Math.max(0, e.touchCd - dt);
  e.invuln = Math.max(0, e.invuln - dt);
  e.wallSlamCd = Math.max(0, e.wallSlamCd - dt);

  if (!e.alive) {
    e.state = 'dead';
    e.stateT += dt;
  e.aliveT += dt;
    e.lane.mesh.visible = false;
    e.disc.mesh.visible = false;
    e.rig.walking.value = 0;
    e.rig.alert.value = 0;
    return;
  }

  // Elemental status timers & visual auras
  if (e.chillT > 0) e.chillT = Math.max(0, e.chillT - dt);
  if (e.shockT > 0) e.shockT = Math.max(0, e.shockT - dt);
  if (e.burnT > 0) {
    e.burnT = Math.max(0, e.burnT - dt);
    e.burnTick += dt;
    if (e.burnTick >= 1.1) {
      e.burnTick = 0;
      e.hp -= 1;
      e.rig.flash.value = 0.65;
      if (e.hp <= 0) {
        e.hp = 0;
        e.alive = false;
        e.state = 'dead';
        e.stateT = 0;
        e.lane.mesh.visible = false;
        e.disc.mesh.visible = false;
        e.cue = 'die';
        return;
      }
      e.cue = 'burnTick';
    }
  }

  // Update emissive glow for status effects / wisp / enraged boss
  if (e.burnT > 0) {
    e.rig.emissive.value.set(0.95, 0.34, 0.06);
  } else if (e.chillT > 0) {
    e.rig.emissive.value.set(0.18, 0.52, 0.95);
  } else if (e.shockT > 0) {
    e.rig.emissive.value.set(0.75, 0.85, 0.2);
  } else if (e.kind === 'wisp') {
    e.rig.emissive.value.set(0.85, 0.35, 0.08);
  } else if (e.kind === 'boss' && e.hp <= e.maxHp * 0.5) {
    e.rig.emissive.value.set(e.variant === 'warden' ? 0.95 : 0.65, e.variant === 'warden' ? 0.28 : 0.16, 0.08);
  } else if (e.variant === 'warden') {
    e.rig.emissive.value.set(0.45, 0.22, 0.05);
  } else if (e.kind === 'shade') {
    e.rig.emissive.value.set(0.4, 0.16, 0.75);
  } else if (e.kind === 'moth') {
    e.rig.emissive.value.set(0.2, 0.62, 0.9);
  } else if (e.kind === 'hexer') {
    e.rig.emissive.value.set(0.52, 0.16, 0.85);
  } else if (e.kind === 'gargoyle') {
    e.rig.emissive.value.set(0.12, 0.16, 0.24);
  } else if (e.kind === 'mite') {
    e.rig.emissive.value.set(1.0, 0.24, 0.04);
  } else if (e.kind === 'sentinel') {
    e.rig.emissive.value.set(0.18, 0.65, 0.85);
  } else if (e.isElite) {
    e.rig.emissive.value.set(0.35, 0.12, 0.45);
  } else {
    e.rig.emissive.value.set(0, 0, 0);
  }

  if ((e.kind === 'boss' || e.kind === 'gargoyle') && !e.awake) {
    e.rig.walking.value = 0;
    e.rig.alert.value = 0;
    if (e.kind === 'gargoyle' && Math.hypot(px - e.x, pz - e.z) <= 4.5) {
      e.awake = true;
      e.state = 'idle';
      e.stateT = 0;
      e.cue = 'roar';
    }
    return;
  }

  const speedMult = e.chillT > 0 ? 0.58 : 1;
  e.stateT += dt;
  const dist = Math.hypot(px - e.x, pz - e.z);
  const inRoom = contains(e.home, px, pz, 0.6);

  if (e.state === 'patrol') {
    if (e.kind === 'wisp') {
      // Orbit mid-range around the player
      if (inRoom && seePlayer) {
        faceTarget(e, px, pz);
        const wantDist = 5.4;
        const radial = dist < wantDist - 1.0 ? -1 : dist > wantDist + 1.4 ? 1 : 0;
        const strafe = Math.sin(e.id + e.aliveT * 1.4) >= 0 ? 1 : -1;
        const mx = (e.facingX * radial - e.facingZ * strafe * 0.8) * 2.1 * speedMult;
        const mz = (e.facingZ * radial + e.facingX * strafe * 0.8) * 2.1 * speedMult;
        tryMove(e, mx * dt, mz * dt, solids);
        if (e.stateT > 1.35 && dist < 9.5) {
          beginTele(e, 'cast', px, pz, pace);
        }
      } else {
        const dx = e.goalX - e.x;
        const dz = e.goalZ - e.z;
        if (Math.hypot(dx, dz) < 0.4) pickGoal(e);
        else tryMove(e, (dx / Math.hypot(dx, dz)) * 1.6 * speedMult * dt, (dz / Math.hypot(dx, dz)) * 1.6 * speedMult * dt, solids);
      }
    } else if (e.kind === 'hexer') {
      if (inRoom && seePlayer) {
        faceTarget(e, px, pz);
        const radial = dist < 6 ? -1 : dist > 8 ? 1 : 0;
        const strafe = Math.sin(e.id + e.aliveT * 1.2) >= 0 ? 1 : -1;
        tryMove(
          e,
          (e.facingX * radial - e.facingZ * strafe * 0.35) * 2.15 * speedMult * dt,
          (e.facingZ * radial + e.facingX * strafe * 0.35) * 2.15 * speedMult * dt,
          solids,
        );
        if (e.stateT > 1.05 && dist < 10) beginTele(e, 'hex', px, pz, pace);
      } else {
        const dx = e.goalX - e.x;
        const dz = e.goalZ - e.z;
        if (Math.hypot(dx, dz) < 0.4) pickGoal(e);
        else tryMove(e, (dx / Math.hypot(dx, dz)) * 1.6 * speedMult * dt, (dz / Math.hypot(dx, dz)) * 1.6 * speedMult * dt, solids);
      }
    } else if (e.kind === 'skeleton') {
      if (inRoom && seePlayer) {
        faceTarget(e, px, pz);
        tryMove(e, e.facingX * 2.85 * speedMult * dt, e.facingZ * 2.85 * speedMult * dt, solids);
        if (dist < 2.35) beginTele(e, 'slash', px, pz, pace);
      } else {
        const dx = e.goalX - e.x;
        const dz = e.goalZ - e.z;
        if (Math.hypot(dx, dz) < 0.4) pickGoal(e);
        else tryMove(e, (dx / Math.hypot(dx, dz)) * 1.9 * speedMult * dt, (dz / Math.hypot(dx, dz)) * 1.9 * speedMult * dt, solids);
      }
    } else if (e.kind === 'golem') {
      if (inRoom && seePlayer) {
        faceTarget(e, px, pz);
        tryMove(e, e.facingX * 1.55 * speedMult * dt, e.facingZ * 1.55 * speedMult * dt, solids);
        if (dist < 2.8) beginTele(e, 'slam', px, pz, pace);
      } else {
        const dx = e.goalX - e.x;
        const dz = e.goalZ - e.z;
        if (Math.hypot(dx, dz) < 0.4) pickGoal(e);
        else tryMove(e, (dx / Math.hypot(dx, dz)) * 1.2 * speedMult * dt, (dz / Math.hypot(dx, dz)) * 1.2 * speedMult * dt, solids);
      }
    } else if (e.kind === 'gargoyle') {
      if (inRoom && seePlayer) {
        faceTarget(e, px, pz);
        if (dist > 5.5) tryMove(e, e.facingX * 1.25 * speedMult * dt, e.facingZ * 1.25 * speedMult * dt, solids);
        if (e.stateT > 0.65 && dist < 9) beginTele(e, 'dive', px, pz, pace);
      } else {
        const dx = e.goalX - e.x;
        const dz = e.goalZ - e.z;
        if (Math.hypot(dx, dz) < 0.4) pickGoal(e);
        else tryMove(e, (dx / Math.hypot(dx, dz)) * speedMult * dt, (dz / Math.hypot(dx, dz)) * speedMult * dt, solids);
      }
    } else if (e.kind === 'shade') {
      if (inRoom && seePlayer) {
        faceTarget(e, px, pz);
        tryMove(e, e.facingX * 2.35 * speedMult * dt, e.facingZ * 2.35 * speedMult * dt, solids);
        if (dist < 4.5 && e.stateT > 0.65) beginTele(e, 'blink', px, pz, pace);
      } else {
        const dx = e.goalX - e.x;
        const dz = e.goalZ - e.z;
        if (Math.hypot(dx, dz) < 0.4) pickGoal(e);
        else tryMove(e, (dx / Math.hypot(dx, dz)) * 1.8 * speedMult * dt, (dz / Math.hypot(dx, dz)) * 1.8 * speedMult * dt, solids);
      }
    } else if (e.kind === 'bulwark') {
      if (inRoom && seePlayer) {
        faceTarget(e, px, pz);
        tryMove(e, e.facingX * 1.45 * speedMult * dt, e.facingZ * 1.45 * speedMult * dt, solids);
        if (dist < 2.6 && e.stateT > 0.7) beginTele(e, 'bash', px, pz, pace);
      } else {
        const dx = e.goalX - e.x;
        const dz = e.goalZ - e.z;
        if (Math.hypot(dx, dz) < 0.4) pickGoal(e);
        else tryMove(e, (dx / Math.hypot(dx, dz)) * 1.3 * speedMult * dt, (dz / Math.hypot(dx, dz)) * 1.3 * speedMult * dt, solids);
      }
    } else if (e.kind === 'lancer') {
      if (inRoom && seePlayer) {
        faceTarget(e, px, pz);
        const want = 4.8;
        const step = dist < want ? -0.6 : 1;
        tryMove(e, e.facingX * step * 2.2 * speedMult * dt, e.facingZ * step * 2.2 * speedMult * dt, solids);
        if (dist < 6.4 && dist > 1.6 && e.stateT > 0.85) beginTele(e, 'thrust', px, pz, pace);
      } else {
        const dx = e.goalX - e.x;
        const dz = e.goalZ - e.z;
        if (Math.hypot(dx, dz) < 0.4) pickGoal(e);
        else tryMove(e, (dx / Math.hypot(dx, dz)) * 1.7 * speedMult * dt, (dz / Math.hypot(dx, dz)) * 1.7 * speedMult * dt, solids);
      }
    } else if (e.kind === 'chanter') {
      if (inRoom && seePlayer) {
        faceTarget(e, px, pz);
        const want = 5.2;
        const radial = dist < want - 0.6 ? -1 : dist > want + 1 ? 1 : 0;
        tryMove(e, e.facingX * radial * 1.6 * speedMult * dt, e.facingZ * radial * 1.6 * speedMult * dt, solids);
        if (e.stateT > 1.4 && dist < 8) beginTele(e, 'chant', px, pz, pace);
      } else {
        const dx = e.goalX - e.x;
        const dz = e.goalZ - e.z;
        if (Math.hypot(dx, dz) < 0.4) pickGoal(e);
        else tryMove(e, (dx / Math.hypot(dx, dz)) * 1.4 * speedMult * dt, (dz / Math.hypot(dx, dz)) * 1.4 * speedMult * dt, solids);
      }
    } else if (e.kind === 'moth') {
      if (inRoom && seePlayer) {
        faceTarget(e, px, pz);
        const wantDist = 4.6;
        const radial = dist < wantDist - 0.8 ? -1 : dist > wantDist + 1.2 ? 1 : 0;
        const strafe = Math.sin(e.id + e.aliveT * 1.6) >= 0 ? 1 : -1;
        tryMove(
          e,
          (e.facingX * radial - e.facingZ * strafe * 0.7) * 2.0 * speedMult * dt,
          (e.facingZ * radial + e.facingX * strafe * 0.7) * 2.0 * speedMult * dt,
          solids,
        );
        if (e.stateT > 1.55 && dist < 8.2) beginTele(e, 'mine', px, pz, pace);
      } else {
        const dx = e.goalX - e.x;
        const dz = e.goalZ - e.z;
        if (Math.hypot(dx, dz) < 0.4) pickGoal(e);
        else tryMove(e, (dx / Math.hypot(dx, dz)) * 1.5 * speedMult * dt, (dz / Math.hypot(dx, dz)) * 1.5 * speedMult * dt, solids);
      }
    } else if (e.kind === 'mite') {
      if (inRoom && seePlayer) {
        faceTarget(e, px, pz);
        tryMove(e, e.facingX * 4.35 * speedMult * dt, e.facingZ * 4.35 * speedMult * dt, solids);
        if (e.stateT > 0.25 && dist < 5.4) beginTele(e, 'charge', px, pz, pace);
      } else {
        const dx = e.goalX - e.x;
        const dz = e.goalZ - e.z;
        if (Math.hypot(dx, dz) < 0.35) pickGoal(e);
        else tryMove(e, (dx / Math.hypot(dx, dz)) * 3.2 * speedMult * dt, (dz / Math.hypot(dx, dz)) * 3.2 * speedMult * dt, solids);
      }
    } else if (e.kind === 'sentinel') {
      if (inRoom && seePlayer) {
        turnToward(e, px, pz, dt * 1.65);
        const alignment = (e.facingX * (px - e.x) + e.facingZ * (pz - e.z)) / (dist || 1);
        if (e.stateT > 1 && dist < 10.5 && alignment > 0.985) beginTele(e, 'beam', px, pz, pace);
      }
    } else if (e.kind === 'caster') {
      if (inRoom && seePlayer) {
        faceTarget(e, px, pz);
        const want = 6.2;
        const radial = dist < want - 0.8 ? -1 : dist > want + 1.1 ? 1 : 0;
        const strafe = Math.sin(e.stateT * 2.2 + e.id) >= 0 ? 1 : -1;
        tryMove(
          e,
          (e.facingX * radial - e.facingZ * strafe * 0.85) * 1.7 * speedMult * dt,
          (e.facingZ * radial + e.facingX * strafe * 0.85) * 1.7 * speedMult * dt,
          solids,
        );
        if (e.stateT > 1.05 && dist < 9.5) beginTele(e, 'cast', px, pz, pace);
      } else {
        const dx = e.goalX - e.x;
        const dz = e.goalZ - e.z;
        if (Math.hypot(dx, dz) < 0.4) pickGoal(e);
        else tryMove(e, (dx / Math.hypot(dx, dz)) * 1.35 * speedMult * dt, (dz / Math.hypot(dx, dz)) * 1.35 * speedMult * dt, solids);
      }
    } else if (e.kind === 'charger') {
      if (inRoom && seePlayer) {
        faceTarget(e, px, pz);
        tryMove(e, e.facingX * 1.7 * speedMult * dt, e.facingZ * 1.7 * speedMult * dt, solids);
        if (dist < 8.4 && e.stateT > 0.72) beginTele(e, 'charge', px, pz, pace);
      } else {
        const dx = e.goalX - e.x;
        const dz = e.goalZ - e.z;
        if (Math.hypot(dx, dz) < 0.4) pickGoal(e);
        else tryMove(e, (dx / Math.hypot(dx, dz)) * 1.45 * speedMult * dt, (dz / Math.hypot(dx, dz)) * 1.45 * speedMult * dt, solids);
      }
    } else if (e.kind === 'swooper') {
      if (inRoom && seePlayer) {
        faceTarget(e, px, pz);
        const strafe = Math.sin(e.stateT * 2.6 + e.id) >= 0 ? 1 : -1;
        tryMove(e, -e.facingZ * strafe * 2.4 * speedMult * dt, e.facingX * strafe * 2.4 * speedMult * dt, solids);
        if (e.stateT > 0.85 && dist < 8.6) beginTele(e, 'dive', px, pz, pace);
      } else {
        const dx = e.goalX - e.x;
        const dz = e.goalZ - e.z;
        if (Math.hypot(dx, dz) < 0.4) pickGoal(e);
        else tryMove(e, (dx / Math.hypot(dx, dz)) * 2.1 * speedMult * dt, (dz / Math.hypot(dx, dz)) * 2.1 * speedMult * dt, solids);
      }
    } else if (e.kind === 'burrower') {
      if (inRoom && seePlayer) {
        faceTarget(e, px, pz);
        if (dist > 2.2) tryMove(e, e.facingX * 1.5 * speedMult * dt, e.facingZ * 1.5 * speedMult * dt, solids);
        if (e.stateT > 0.9 && dist < 7.5) beginTele(e, 'burrow', px, pz, pace);
      } else {
        const dx = e.goalX - e.x;
        const dz = e.goalZ - e.z;
        if (Math.hypot(dx, dz) < 0.4) pickGoal(e);
        else tryMove(e, (dx / Math.hypot(dx, dz)) * 1.2 * speedMult * dt, (dz / Math.hypot(dx, dz)) * 1.2 * speedMult * dt, solids);
      }
    } else if (e.kind === 'splitter') {
      if (inRoom && seePlayer) {
        faceTarget(e, px, pz);
        tryMove(e, e.facingX * 1.35 * speedMult * dt, e.facingZ * 1.35 * speedMult * dt, solids);
        if (dist < 2.4 && e.stateT > 0.7) beginTele(e, 'slam', px, pz, pace);
      } else {
        const dx = e.goalX - e.x;
        const dz = e.goalZ - e.z;
        if (Math.hypot(dx, dz) < 0.4) pickGoal(e);
        else tryMove(e, (dx / Math.hypot(dx, dz)) * 1.1 * speedMult * dt, (dz / Math.hypot(dx, dz)) * 1.1 * speedMult * dt, solids);
      }
    } else if (e.kind === 'harrier') {
      const phase2 = e.hp <= e.maxHp * 0.5;
      if (inRoom && seePlayer) {
        faceTarget(e, px, pz);
        const want = phase2 ? 3.1 : 5.6;
        const radial = dist < want - 0.7 ? -1 : dist > want + 1 ? 1 : 0;
        const speed = phase2 ? 2.15 : 1.7;
        tryMove(e, e.facingX * radial * speed * speedMult * dt, e.facingZ * radial * speed * speedMult * dt, solids);
        if (e.stateT > (phase2 ? 0.55 : 0.95) && dist < 9) {
          const mod = e.pattern % (phase2 ? 3 : 2);
          e.pattern += 1;
          const next = phase2
            ? (mod === 0 ? 'slam' : mod === 1 ? 'nova' : 'charge')
            : (mod === 0 ? 'dive' : 'cast');
          beginTele(e, next, px, pz, pace);
        }
      } else {
        const dx = e.goalX - e.x;
        const dz = e.goalZ - e.z;
        if (Math.hypot(dx, dz) < 0.4) pickGoal(e);
        else tryMove(e, (dx / Math.hypot(dx, dz)) * 1.5 * speedMult * dt, (dz / Math.hypot(dx, dz)) * 1.5 * speedMult * dt, solids);
      }
    } else {
      // Beetle charger
      const dx = e.goalX - e.x;
      const dz = e.goalZ - e.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.35) pickGoal(e);
      else {
        e.facingX = dx / d;
        e.facingZ = dz / d;
        tryMove(e, e.facingX * 1.7 * speedMult * dt, e.facingZ * 1.7 * speedMult * dt, solids);
      }
      if (inRoom && seePlayer && dist < 7.2) beginTele(e, 'charge', px, pz, pace);
    }
  } else if (e.state === 'idle') {
    if (e.kind === 'gargoyle') {
      faceTarget(e, px, pz);
      if (e.stateT > 0.3) beginTele(e, 'dive', px, pz, pace);
    } else if (e.kind === 'seneschal') {
      faceTarget(e, px, pz);
      if (e.stateT > 0.7) {
        const mod = e.pattern % 3;
        e.pattern += 1;
        beginTele(e, mod === 0 ? 'yank' : mod === 1 ? 'slam' : 'thrust', px, pz, pace);
      }
    } else {
    // Boss decision loop. The Ash Warden leans on slams, a nova, and one moth summon.
    faceTarget(e, px, pz);
    const enraged = e.hp <= e.maxHp * 0.5;
    if (e.variant === 'warden' && enraged && !e.didSummon) {
      e.didSummon = true;
      e.cue = 'summon';
    }
    if (e.stateT > (enraged ? 0.48 : 0.68)) {
      const warden = e.variant === 'warden';
      const mod = e.pattern % (warden ? 3 : 4);
      e.pattern += 1;
      const kind: Enemy['teleKind'] = warden
        ? (mod === 0 ? 'slam' : mod === 1 ? 'nova' : 'charge')
        : (mod === 2 ? 'slam' : mod === 3 && enraged ? 'nova' : 'charge');
      beginTele(e, kind, px, pz, pace);
    }
    }
  } else if (e.state === 'tele') {
    e.facingX = e.attackX;
    e.facingZ = e.attackZ;
    if (e.stateT >= e.teleDur) {
      if (e.teleKind === 'dive' || e.teleKind === 'burrow') {
        const dx = e.mineX - e.x;
        const dz = e.mineZ - e.z;
        const travel = Math.hypot(dx, dz);
        if (travel > 0.001) {
          e.attackX = dx / travel;
          e.attackZ = dz / travel;
        }
        e.goalX = e.x;
        e.goalZ = e.z;
        e.chargeDur = e.teleKind === 'burrow' ? 0.42 : 0.32;
        e.chargeSpeed = travel / e.chargeDur;
        e.state = 'charge';
        e.stateT = 0;
        e.triggered = false;
      } else if (e.teleKind === 'blink') {
        const pad = e.r + 0.15;
        const bx = px - e.attackX * 1.4;
        const bz = pz - e.attackZ * 1.4;
        e.x = Math.min(e.home.maxX - pad, Math.max(e.home.minX + pad, bx));
        e.z = Math.min(e.home.maxZ - pad, Math.max(e.home.minZ + pad, bz));
        faceTarget(e, px, pz);
        e.attackX = e.facingX;
        e.attackZ = e.facingZ;
        e.state = 'slash';
        e.stateT = 0;
        e.triggered = false;
      } else if (e.teleKind === 'slam') {
        e.state = 'slam';
        e.stateT = 0;
        e.triggered = false;
      } else if (e.teleKind === 'slash') {
        e.state = 'slash';
        e.stateT = 0;
        e.triggered = false;
      } else if (e.teleKind === 'cast' || e.teleKind === 'nova' || e.teleKind === 'mine' || e.teleKind === 'chant' || e.teleKind === 'yank' || e.teleKind === 'hex' || e.teleKind === 'beam') {
        e.state = 'cast';
        e.stateT = 0;
        e.triggered = false;
        if (e.teleKind === 'yank') e.cue = 'yank';
        if (e.teleKind === 'chant') e.cue = 'silence';
      } else if (e.teleKind === 'thrust') {
        e.chargeSpeed = 12.5;
        e.chargeDur = 0.32;
        e.state = 'charge';
        e.stateT = 0;
      } else if (e.teleKind === 'bash') {
        e.chargeSpeed = 7.4;
        e.chargeDur = 0.24;
        e.state = 'charge';
        e.stateT = 0;
      } else {
        if (e.kind === 'charger') {
          e.chargeSpeed = 11.6;
          e.chargeDur = 0.36;
        }
        e.state = 'charge';
        e.stateT = 0;
      }
    }
  } else if (e.state === 'charge') {
    e.facingX = e.attackX;
    e.facingZ = e.attackZ;
    if ((e.kind === 'gargoyle' || e.kind === 'swooper' || e.kind === 'harrier') && e.teleKind === 'dive') {
      const k = Math.min(1, e.stateT / e.chargeDur);
      e.x = e.goalX + (e.mineX - e.goalX) * k;
      e.z = e.goalZ + (e.mineZ - e.goalZ) * k;
      if (k >= 1) {
        e.state = 'slam';
        e.stateT = 0;
        e.triggered = false;
      }
    } else if (e.teleKind === 'burrow') {
      const k = Math.min(1, e.stateT / Math.max(0.05, e.chargeDur));
      e.x = e.goalX + (e.mineX - e.goalX) * k;
      e.z = e.goalZ + (e.mineZ - e.goalZ) * k;
      if (k >= 1) {
        e.state = 'slam';
        e.stateT = 0;
        e.triggered = false;
      }
    } else {
      const hunt = pace < 0.95 ? 1.12 : 1;
      tryMove(e, e.attackX * e.chargeSpeed * speedMult * hunt * dt, e.attackZ * e.chargeSpeed * speedMult * hunt * dt, solids);
      if (e.state === 'charge' && e.stateT >= e.chargeDur) {
        beginRecover(e, e.kind === 'boss' ? 0.52 : e.kind === 'mite' ? 0.32 : 0.48);
      }
    }
  } else if (e.state === 'slash') {
    if (!e.triggered) {
      e.triggered = true;
      e.cue = 'slashHit';
    }
    tryMove(e, e.attackX * 4.2 * dt, e.attackZ * 4.2 * dt, solids);
    if (e.stateT >= 0.16) beginRecover(e, 0.52);
  } else if (e.state === 'cast') {
    if (!e.triggered) {
      e.triggered = true;
      e.cue = e.teleKind === 'nova' ? 'novaBolts'
        : e.teleKind === 'mine' ? 'mine'
          : e.teleKind === 'yank' ? 'yank'
            : e.teleKind === 'chant' ? 'silence'
              : e.teleKind === 'hex' ? 'hex'
                : e.teleKind === 'beam' ? 'beam'
                  : 'firebolt';
    }
    if (e.stateT >= 0.14) beginRecover(e, e.kind === 'boss' ? 0.65 : e.kind === 'sentinel' ? 1.05 : 0.85);
  } else if (e.state === 'slam') {
    if (!e.triggered) {
      e.triggered = true;
      e.cue = 'impact';
    }
    if (e.stateT >= 0.12) {
      const landing = e.kind === 'gargoyle' || e.kind === 'swooper' || e.kind === 'burrower';
      beginRecover(e, e.kind === 'boss' ? 0.72 : landing ? 1.15 : e.kind === 'harrier' ? 0.78 : 0.85);
    }
  } else if (e.state === 'recover') {
    if (e.broken) e.rig.flash.value = Math.max(e.rig.flash.value, 0.5);
    if (e.stateT >= e.recoverDur) {
      e.broken = false;
      e.state = e.kind === 'boss' ? 'idle' : 'patrol';
      e.stateT = 0;
    }
  } else if (e.state === 'hurt') {
    const speed = Math.hypot(e.vx, e.vz);
    const hitWall = tryMove(e, e.vx * dt, e.vz * dt, solids);
    if (hitWall && speed > 5.5 && e.wallSlamCd <= 0 && hitsAny(e.x + e.vx * 0.06, e.z + e.vz * 0.06, e.r, solids)) {
      e.wallSlamCd = 0.6;
      e.hp -= wallSlamBonus;
      e.rig.flash.value = 1;
      if (e.hp <= 0) {
        e.hp = 0;
        e.alive = false;
        e.state = 'dead';
        e.stateT = 0;
        e.cue = 'die';
        return;
      }
      e.cue = 'wallSlam';
    }
    e.vx *= Math.exp(-8 * dt);
    e.vz *= Math.exp(-8 * dt);
    if (e.stateT >= 0.22) {
      e.state = e.kind === 'boss' ? 'idle' : 'patrol';
      e.stateT = 0;
    }
  }

  // Update telegraphs (with optional High-Contrast Accessibility color palette)
  const hcColor = highContrast ? [0.15, 1.85, 2.2] : [1.55, 0.25, 0.22];
  const showLane = e.alive && (
    (e.state === 'tele' && (e.teleKind === 'charge' || e.teleKind === 'slash' || e.teleKind === 'blink' || e.teleKind === 'thrust' || e.teleKind === 'bash' || e.teleKind === 'beam'))
    || (e.state === 'charge' && e.teleKind !== 'dive')
    || (e.state === 'cast' && e.teleKind === 'beam')
  );
  e.lane.mesh.visible = showLane;
  if (showLane) {
    const halfLen = e.kind === 'sentinel' ? 5.4
      : e.kind === 'mite' ? 1.6
        : e.teleKind === 'thrust' || e.kind === 'lancer' ? 4.2
          : e.kind === 'skeleton' || e.kind === 'shade' ? 1.45
            : 3.1;
    e.lane.mesh.position.set(e.x + e.attackX * halfLen, 0.06, e.z + e.attackZ * halfLen);
    e.lane.mesh.rotation.y = Math.atan2(e.attackX, e.attackZ);
    e.lane.fill.value = e.state === 'charge' || e.state === 'cast' ? 1 : Math.min(1, e.stateT / Math.max(0.01, e.teleDur));
    e.lane.color.value.set(hcColor[0], hcColor[1], hcColor[2]);
  }

  const showDisc = e.alive && e.state === 'tele' && (
    ((e.kind === 'golem' || e.kind === 'seneschal' || e.kind === 'harrier' || e.kind === 'splitter') && e.teleKind === 'slam')
    || e.teleKind === 'cast'
    || e.teleKind === 'nova'
    || e.teleKind === 'mine'
    || e.teleKind === 'chant'
    || e.teleKind === 'yank'
    || e.teleKind === 'hex'
    || e.teleKind === 'dive'
    || e.teleKind === 'burrow'
  );
  e.disc.mesh.visible = showDisc;
  if (showDisc) {
    const rad = e.kind === 'golem' || (e.kind === 'seneschal' && e.teleKind === 'slam') ? 2.75
    : e.teleKind === 'nova' ? 2.4
      : e.teleKind === 'chant' ? 3.1
        : e.teleKind === 'yank' ? 2.2
          : e.teleKind === 'dive' ? 1.65
            : e.teleKind === 'burrow' ? 1.55
              : e.kind === 'harrier' && e.teleKind === 'slam' ? 2.5
            : e.teleKind === 'hex' ? 1.35
              : e.teleKind === 'mine' ? 1.25
                : 1.15;
    e.disc.mesh.scale.setScalar(rad);
    if (e.teleKind === 'mine' || e.teleKind === 'hex' || e.teleKind === 'dive' || e.teleKind === 'burrow') e.disc.mesh.position.set(e.mineX, 0.07, e.mineZ);
    else e.disc.mesh.position.set(e.x, 0.07, e.z);
    e.disc.progress.value = Math.min(1, e.stateT / Math.max(0.01, e.teleDur));
    if (e.teleKind === 'hex') {
      e.disc.color.value.set(highContrast ? 0.2 : 1.2, highContrast ? 1.8 : 0.3, highContrast ? 2.2 : 1.8);
    } else if (e.teleKind === 'cast' || e.teleKind === 'nova') {
      e.disc.color.value.set(highContrast ? 1.8 : 1.7, highContrast ? 0.2 : 0.72, highContrast ? 2.1 : 0.15);
    } else {
      e.disc.color.value.set(hcColor[0], hcColor[1], hcColor[2]);
    }
  }

  if (e.kind === 'harrier' && e.hp <= e.maxHp * 0.5) {
    e.rig.tint.value.set(1.35, 0.62, 0.42);
    e.rig.emissive.value.set(0.72, 0.18, 0.05);
  }

  e.rig.walking.value = (e.state === 'patrol' && e.kind !== 'sentinel' && e.kind !== 'swooper') || e.state === 'charge' ? 1 : 0;
  e.rig.alert.value = e.state === 'tele' ? 1 : 0;
  const wasAir = e.airT > 0;
  e.airT = Math.max(0, e.airT - dt);
  e.rig.mesh.position.y = e.airT > 0 ? Math.sin(Math.min(1, 1 - e.airT / 0.75) * Math.PI) * 1.25 : 0;
  if (wasAir && e.airT === 0 && e.alive && e.cue === null) e.cue = 'land';
}

export function strikeEnemy(
  e: Enemy,
  damage: number,
  dirX: number,
  dirZ: number,
  knockMult = 1,
  pierce = false,
  stagger = 0,
): 'hit' | 'kill' | 'no' {
  if (!e.alive || e.invuln > 0) return 'no';
  if (e.kind === 'gargoyle' && !e.awake) return 'no';
  if (e.kind === 'sentinel') {
    const dot = e.facingX * dirX + e.facingZ * dirZ;
    if (dot < 0) {
      e.cue = 'deflect';
      e.invuln = 0.08;
      return 'no';
    }
  }
  // Bulwark faces the hit. Front swings clang off unless the hit is a spin, javelin, or riposte.
  if (e.kind === 'charger' && !pierce && e.state !== 'recover' && (e.state === 'charge' || e.state === 'tele')) {
    const dot = e.facingX * dirX + e.facingZ * dirZ;
    if (dot > 0.15) {
      e.cue = 'block';
      e.invuln = 0.08;
      return 'no';
    }
  }
  if (e.kind === 'bulwark' && !pierce && e.state !== 'recover') {
    const dot = e.facingX * dirX + e.facingZ * dirZ;
    if (dot > 0.2) {
      e.cue = 'block';
      e.invuln = 0.08;
      return 'no';
    }
  }
  if (e.kind === 'chanter' && e.state === 'tele' && e.teleKind === 'chant') {
    e.state = 'recover';
    e.stateT = 0;
    e.recoverDur = 0.9;
    e.lane.mesh.visible = false;
    e.disc.mesh.visible = false;
    e.cue = 'interrupt';
  }
  if (e.kind === 'hexer' && (e.state === 'tele' || e.state === 'cast') && e.teleKind === 'hex') {
    beginRecover(e, 0.9);
    e.cue = 'interrupt';
  }
  if ((e.kind === 'caster' || (e.kind === 'harrier' && e.hp > e.maxHp * 0.5)) && e.state === 'tele' && e.teleKind === 'cast') {
    beginRecover(e, 0.8);
    e.cue = 'interrupt';
  }
  const enteredPhase2 = e.kind === 'harrier' && !e.didSummon && e.hp > e.maxHp * 0.5 && e.hp - damage <= e.maxHp * 0.5;
  if (enteredPhase2) e.didSummon = true;
  const groundedRecover = e.kind === 'gargoyle' && e.state === 'recover';
  e.hp -= damage;
  e.rig.flash.value = 1;
  e.invuln = 0.09;
  const heavyBody = e.kind === 'boss' || e.kind === 'golem' || e.kind === 'seneschal' || e.kind === 'gargoyle';
  const armored = !pierce && !e.broken && (heavyBody || e.isElite) && (e.state === 'charge' || e.state === 'slam' || e.state === 'tele');
  const knock = (e.kind === 'sentinel' ? 0 : e.kind === 'boss' ? 2.2 : e.kind === 'golem' || e.kind === 'gargoyle' ? 3.5 : 8.2) * knockMult * (e.broken ? 1.35 : 1);
  e.vx = dirX * knock;
  e.vz = dirZ * knock;
  if (stagger > 0 && !e.broken) {
    e.poise += stagger;
    if (e.poise >= e.poiseMax) {
      e.poise = 0;
      e.broken = true;
      e.state = 'recover';
      e.stateT = 0;
      e.recoverDur = e.kind === 'boss' || e.kind === 'seneschal' ? 1.35 : 1.15;
      e.lane.mesh.visible = false;
      e.disc.mesh.visible = false;
      e.cue = 'break';
    }
  }
  if (e.hp <= 0) {
    e.hp = 0;
    e.alive = false;
    e.state = 'dead';
    e.stateT = 0;
    e.lane.mesh.visible = false;
    e.disc.mesh.visible = false;
    e.cue = 'die';
    return 'kill';
  }
  if ((e.broken || groundedRecover) && e.state === 'recover') {
    // The punish window stays open. Knockback still applies.
  } else if (!armored && e.cue !== 'interrupt') {
    e.state = 'hurt';
    e.stateT = 0;
  }
  if (enteredPhase2 && e.cue !== 'break' && e.cue !== 'interrupt') e.cue = 'roar';
  return 'hit';
}
