import type { AABB } from './collision';
import { contains, moveCircle } from './collision';
import type { SpriteRig } from './billboard';
import { createLane } from './vfx';
import type { Mesh } from 'three/webgpu';

export type Kind = 'grunt' | 'boss';

export type Enemy = {
  id: number;
  kind: Kind;
  x: number;
  z: number;
  r: number;
  hp: number;
  maxHp: number;
  facingX: number;
  facingZ: number;
  vx: number;
  vz: number;
  state: 'sleep' | 'idle' | 'patrol' | 'tele' | 'charge' | 'slam' | 'recover' | 'hurt' | 'dead';
  stateT: number;
  teleKind: 'charge' | 'slam';
  teleDur: number;
  recoverDur: number;
  chargeDur: number;
  chargeSpeed: number;
  attackX: number;
  attackZ: number;
  goalX: number;
  goalZ: number;
  home: AABB;
  spawnX: number;
  spawnZ: number;
  touchCd: number;
  invuln: number;
  pattern: number;
  slammed: boolean;
  awake: boolean;
  alive: boolean;
  cue: 'impact' | 'die' | 'roar' | null;
  rig: SpriteRig;
  lane: Mesh;
};

let nextId = 1;

function make(
  kind: Kind,
  x: number,
  z: number,
  rig: SpriteRig,
  home: AABB,
): Enemy {
  const boss = kind === 'boss';
  const lane = createLane();
  return {
    id: nextId++,
    kind,
    x,
    z,
    r: boss ? 1.02 : 0.56,
    hp: boss ? 9 : 3,
    maxHp: boss ? 9 : 3,
    facingX: 0,
    facingZ: 1,
    vx: 0,
    vz: 0,
    state: boss ? 'sleep' : 'patrol',
    stateT: 0,
    teleKind: 'charge',
    teleDur: 0.5,
    recoverDur: 0.5,
    chargeDur: boss ? 0.62 : 0.42,
    chargeSpeed: boss ? 9.2 : 7.6,
    attackX: 0,
    attackZ: 1,
    goalX: x,
    goalZ: z,
    home,
    spawnX: x,
    spawnZ: z,
    touchCd: 0,
    invuln: 0,
    pattern: 0,
    slammed: false,
    awake: !boss,
    alive: true,
    cue: null,
    rig,
    lane,
  };
}

export function createGrunt(x: number, z: number, rig: SpriteRig, home: AABB): Enemy {
  return make('grunt', x, z, rig, home);
}

export function createBoss(x: number, z: number, rig: SpriteRig, home: AABB): Enemy {
  const e = make('boss', x, z, rig, home);
  e.rig.tint.value.set(1.08, 0.92, 0.72);
  return e;
}

export function resetEnemy(e: Enemy): void {
  e.x = e.spawnX;
  e.z = e.spawnZ;
  e.hp = e.maxHp;
  e.facingX = 0;
  e.facingZ = 1;
  e.vx = 0;
  e.vz = 0;
  e.state = e.kind === 'boss' ? 'sleep' : 'patrol';
  e.stateT = 0;
  e.touchCd = 0;
  e.invuln = 0;
  e.pattern = 0;
  e.slammed = false;
  e.awake = e.kind !== 'boss';
  e.alive = true;
  e.cue = null;
  e.lane.visible = false;
  e.rig.mesh.visible = true;
  e.rig.scaleX.value = 1;
  e.rig.scaleY.value = 1;
  e.rig.flash.value = 0;
  e.rig.alert.value = 0;
}

function pickGoal(e: Enemy): void {
  const pad = 1.2;
  e.goalX = e.home.minX + pad + Math.random() * (e.home.maxX - e.home.minX - pad * 2);
  e.goalZ = e.home.minZ + pad + Math.random() * (e.home.maxZ - e.home.minZ - pad * 2);
}

function facePlayer(e: Enemy, px: number, pz: number): void {
  const d = Math.hypot(px - e.x, pz - e.z) || 1;
  e.facingX = (px - e.x) / d;
  e.facingZ = (pz - e.z) / d;
}

function lockAim(e: Enemy, px: number, pz: number): void {
  facePlayer(e, px, pz);
  e.attackX = e.facingX;
  e.attackZ = e.facingZ;
}

function beginTele(e: Enemy, kind: 'charge' | 'slam', px: number, pz: number): void {
  e.state = 'tele';
  e.stateT = 0;
  e.teleKind = kind;
  e.slammed = false;
  const fast = e.kind === 'boss' && e.hp <= e.maxHp * 0.5;
  e.teleDur = kind === 'slam' ? 0.62 : fast ? 0.4 : e.kind === 'boss' ? 0.58 : 0.48;
  lockAim(e, px, pz);
}

function beginRecover(e: Enemy, dur: number): void {
  e.state = 'recover';
  e.stateT = 0;
  e.recoverDur = dur;
  e.lane.visible = false;
}

function tryMove(e: Enemy, dx: number, dz: number, solids: readonly AABB[]): void {
  const next = moveCircle(e.x, e.z, e.r, dx, dz, solids);
  if (!contains(e.home, next.x, next.z)) {
    if (e.state === 'charge') beginRecover(e, 0.35);
    return;
  }
  e.x = next.x;
  e.z = next.z;
}

export function wakeBoss(e: Enemy): void {
  if (e.kind !== 'boss' || e.awake || !e.alive) return;
  e.awake = true;
  e.state = 'idle';
  e.stateT = 0;
  e.cue = 'roar';
}

export function updateEnemy(
  e: Enemy,
  dt: number,
  px: number,
  pz: number,
  solids: readonly AABB[],
  seePlayer: boolean,
): void {
  e.cue = null;
  e.touchCd = Math.max(0, e.touchCd - dt);
  e.invuln = Math.max(0, e.invuln - dt);
  if (!e.alive) {
    e.state = 'dead';
    e.stateT += dt;
    e.lane.visible = false;
    e.rig.walking.value = 0;
    e.rig.alert.value = 0;
    return;
  }
  if (e.kind === 'boss' && !e.awake) {
    e.rig.walking.value = 0;
    e.rig.alert.value = 0;
    return;
  }

  e.stateT += dt;
  const dist = Math.hypot(px - e.x, pz - e.z);
  const inRoom = contains(e.home, px, pz, 0.4);

  if (e.state === 'patrol') {
    const dx = e.goalX - e.x;
    const dz = e.goalZ - e.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.35) pickGoal(e);
    else {
      e.facingX = dx / d;
      e.facingZ = dz / d;
      tryMove(e, e.facingX * 1.55 * dt, e.facingZ * 1.55 * dt, solids);
    }
    if (inRoom && seePlayer && dist < 6.4) beginTele(e, 'charge', px, pz);
  } else if (e.state === 'idle') {
    facePlayer(e, px, pz);
    if (e.stateT > 0.7) {
      const kind = e.pattern % 3 === 2 ? 'slam' : 'charge';
      e.pattern += 1;
      beginTele(e, kind, px, pz);
    }
  } else if (e.state === 'tele') {
    e.facingX = e.attackX;
    e.facingZ = e.attackZ;
    if (e.stateT >= e.teleDur) {
      if (e.teleKind === 'slam') {
        e.state = 'slam';
        e.stateT = 0;
        e.slammed = false;
      } else {
        e.state = 'charge';
        e.stateT = 0;
      }
    }
  } else if (e.state === 'charge') {
    e.facingX = e.attackX;
    e.facingZ = e.attackZ;
    tryMove(e, e.attackX * e.chargeSpeed * dt, e.attackZ * e.chargeSpeed * dt, solids);
    if (e.state === 'charge' && e.stateT >= e.chargeDur) beginRecover(e, e.kind === 'boss' ? 0.55 : 0.5);
  } else if (e.state === 'slam') {
    if (!e.slammed) {
      e.slammed = true;
      e.cue = 'impact';
    }
    if (e.stateT >= 0.1) beginRecover(e, 0.72);
  } else if (e.state === 'recover') {
    if (e.stateT >= e.recoverDur) {
      e.state = e.kind === 'boss' ? 'idle' : 'patrol';
      e.stateT = 0;
    }
  } else if (e.state === 'hurt') {
    tryMove(e, e.vx * dt, e.vz * dt, solids);
    e.vx *= Math.exp(-8 * dt);
    e.vz *= Math.exp(-8 * dt);
    if (e.stateT >= 0.22) {
      e.state = e.kind === 'boss' ? 'idle' : 'patrol';
      e.stateT = 0;
    }
  }

  const showLane = e.alive && (e.state === 'tele' && e.teleKind === 'charge' || e.state === 'charge');
  e.lane.visible = showLane;
  if (showLane) {
    e.lane.position.set(e.x + e.attackX * 3.15, 0.06, e.z + e.attackZ * 3.15);
    e.lane.rotation.y = Math.atan2(e.attackX, e.attackZ);
    const mat = e.lane.material as { opacity: number };
    mat.opacity = 0.16 + Math.sin(performance.now() * 0.018) * 0.06;
  }
  e.rig.walking.value = e.state === 'patrol' || e.state === 'charge' ? 1 : 0;
  e.rig.alert.value = e.state === 'tele' ? 1 : 0;
}

export function strikeEnemy(e: Enemy, damage: number, dirX: number, dirZ: number): 'hit' | 'kill' | 'no' {
  if (!e.alive || e.invuln > 0) return 'no';
  e.hp -= damage;
  e.rig.flash.value = 1;
  e.invuln = 0.1;
  const boss = e.kind === 'boss';
  const poise = boss && (e.state === 'charge' || e.state === 'slam');
  const knock = boss ? (damage > 1 ? 3 : 1.5) : 7.2;
  e.vx = dirX * knock;
  e.vz = dirZ * knock;
  if (e.hp <= 0) {
    e.hp = 0;
    e.alive = false;
    e.state = 'dead';
    e.stateT = 0;
    e.lane.visible = false;
    e.cue = 'die';
    return 'kill';
  }
  if (!poise) {
    e.state = 'hurt';
    e.stateT = 0;
  }
  return 'hit';
}
