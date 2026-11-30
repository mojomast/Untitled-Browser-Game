import type { AABB } from './collision';
import { moveCircle } from './collision';
import type { SpriteRig } from './billboard';
import { createLane, createRing } from './vfx';
import type { Mesh } from 'three/webgpu';

export type Kind = 'beetle' | 'goblin' | 'slime' | 'armor' | 'wisp' | 'boss';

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
  state: 'idle' | 'tele' | 'charge' | 'hop' | 'recover' | 'hurt' | 'dead';
  stateT: number;
  tele: 'charge' | 'slam' | 'shot' | 'hop';
  aimX: number;
  aimZ: number;
  landX: number;
  landZ: number;
  impactR: number;
  impactInner: number;
  touchCd: number;
  invuln: number;
  alive: boolean;
  pattern: number;
  summoned: boolean;
  rig: SpriteRig;
  lane: Mesh;
  ring: Mesh;
  cue: 'shot' | 'impact' | 'die' | 'summon' | null;
};

let nextId = 1;

const SIZE: Record<Kind, [number, number, number, number]> = {
  beetle: [1.15, 1.15, 0.48, 3],
  goblin: [1.05, 1.25, 0.4, 2],
  slime: [1.2, 0.95, 0.5, 3],
  armor: [1.4, 1.75, 0.62, 8],
  wisp: [0.95, 1.15, 0.36, 2],
  boss: [2.1, 2.2, 1.05, 14],
};

export function makeEnemy(kind: Kind, x: number, z: number, rig: SpriteRig, hpBonus = 0): Enemy {
  const [w, h, r, hp] = SIZE[kind];
  void w;
  void h;
  const lane = createLane();
  const ring = createRing();
  const e: Enemy = {
    id: nextId++,
    kind,
    x,
    z,
    r,
    hp: hp + hpBonus,
    maxHp: hp + hpBonus,
    facingX: 0,
    facingZ: 1,
    vx: 0,
    vz: 0,
    state: 'idle',
    stateT: 0,
    tele: 'charge',
    aimX: 0,
    aimZ: 1,
    landX: x,
    landZ: z,
    impactR: 1.3,
    impactInner: 0,
    touchCd: 0,
    invuln: 0,
    alive: true,
    pattern: 0,
    summoned: false,
    rig,
    lane,
    ring,
    cue: null,
  };
  rig.mesh.position.set(x, 0, z);
  if (kind === 'wisp') rig.glow.value = 0.85;
  if (kind === 'boss') rig.tint.value.set(1.08, 0.9, 0.7);
  return e;
}

function face(e: Enemy, x: number, z: number): void {
  const d = Math.hypot(x, z) || 1;
  e.facingX = x / d;
  e.facingZ = z / d;
}

function beginTele(e: Enemy, tele: Enemy['tele'], px: number, pz: number, durAim: boolean): void {
  e.state = 'tele';
  e.stateT = 0;
  e.tele = tele;
  face(e, px - e.x, pz - e.z);
  e.aimX = e.facingX;
  e.aimZ = e.facingZ;
  if (tele === 'hop' || tele === 'slam') {
    const reach = tele === 'hop' ? 2.3 : 0;
    e.landX = durAim ? e.x + e.aimX * reach : px;
    e.landZ = durAim ? e.z + e.aimZ * reach : pz;
    if (tele === 'slam') {
      e.landX = e.x;
      e.landZ = e.z;
      e.impactR = e.kind === 'boss' ? 3.4 : 2.6;
      e.impactInner = 1.05;
    } else {
      e.impactR = 1.35;
      e.impactInner = 0;
    }
  }
}

export function updateEnemy(e: Enemy, dt: number, px: number, pz: number, solids: readonly AABB[]): void {
  e.cue = null;
  if (!e.alive) {
    e.lane.visible = false;
    e.ring.visible = false;
    e.rig.walking.value = 0;
    e.rig.alert.value = 0;
    return;
  }
  e.invuln = Math.max(0, e.invuln - dt);
  e.touchCd = Math.max(0, e.touchCd - dt);
  e.stateT += dt;
  const dx = px - e.x;
  const dz = pz - e.z;
  const dist = Math.hypot(dx, dz) || 0.001;

  if (e.state === 'idle') {
    const toward = e.kind === 'goblin' || e.kind === 'wisp' ? (dist < 3.2 ? -1 : dist > 5.2 ? 1 : 0) : 1;
    const speed = e.kind === 'armor' || e.kind === 'boss' ? 1.5 : e.kind === 'slime' ? 2.1 : e.kind === 'wisp' ? 2.6 : 2.4;
    if (toward !== 0) {
      face(e, dx * toward, dz * toward);
      const step = moveCircle(e.x, e.z, e.r, e.facingX * speed * dt, e.facingZ * speed * dt, solids);
      e.x = step.x;
      e.z = step.z;
    }
    const ready = e.stateT > (e.kind === 'wisp' ? 0.7 : e.kind === 'goblin' ? 0.85 : 1.05);
    if (ready && dist < 8.5) {
      if (e.kind === 'goblin' || e.kind === 'wisp') beginTele(e, 'shot', px, pz, true);
      else if (e.kind === 'slime') beginTele(e, 'hop', px, pz, true);
      else if (e.kind === 'armor' || e.kind === 'boss') {
        const slam = e.pattern % 3 === 2;
        beginTele(e, slam ? 'slam' : 'charge', px, pz, true);
      } else beginTele(e, 'charge', px, pz, true);
    }
  } else if (e.state === 'tele') {
    const dur = e.tele === 'shot' ? 0.48 : e.tele === 'hop' ? 0.5 : e.tele === 'slam' ? (e.kind === 'boss' ? 0.72 : 0.62) : 0.4;
    if (e.tele === 'shot') face(e, dx, dz);
    if (e.stateT >= dur) {
      e.stateT = 0;
      if (e.tele === 'shot') {
        e.aimX = dx / dist;
        e.aimZ = dz / dist;
        e.cue = 'shot';
        e.state = 'recover';
      } else if (e.tele === 'hop') {
        e.state = 'hop';
      } else if (e.tele === 'slam') {
        e.cue = 'impact';
        e.state = 'recover';
        e.pattern += 1;
      } else {
        e.state = 'charge';
        e.pattern += 1;
      }
    }
  } else if (e.state === 'charge') {
    const speed = e.kind === 'boss' ? 8.4 : e.kind === 'armor' ? 6.4 : 7.4;
    const step = moveCircle(e.x, e.z, e.r, e.aimX * speed * dt, e.aimZ * speed * dt, solids);
    e.x = step.x;
    e.z = step.z;
    face(e, e.aimX, e.aimZ);
    if (e.stateT >= (e.kind === 'boss' ? 0.48 : 0.38)) {
      e.state = 'recover';
      e.stateT = 0;
    }
  } else if (e.state === 'hop') {
    const k = Math.min(1, e.stateT / 0.22);
    e.x += (e.landX - e.x) * Math.min(1, k * 0.45);
    e.z += (e.landZ - e.z) * Math.min(1, k * 0.45);
    if (e.stateT >= 0.22) {
      e.x = e.landX;
      e.z = e.landZ;
      e.cue = 'impact';
      e.state = 'recover';
      e.stateT = 0;
    }
  } else if (e.state === 'recover') {
    if (e.stateT >= (e.kind === 'boss' ? 0.55 : 0.42)) {
      e.state = 'idle';
      e.stateT = 0;
      if (e.kind === 'boss' && e.hp <= e.maxHp * 0.5 && !e.summoned) {
        e.summoned = true;
        e.cue = 'summon';
      }
    }
  } else if (e.state === 'hurt') {
    const step = moveCircle(e.x, e.z, e.r, e.vx * dt, e.vz * dt, solids);
    e.x = step.x;
    e.z = step.z;
    e.vx *= Math.exp(-8 * dt);
    e.vz *= Math.exp(-8 * dt);
    if (e.stateT >= 0.18) {
      e.state = 'idle';
      e.stateT = 0;
    }
  }

  const showLane = e.state === 'tele' && e.tele === 'charge' || e.state === 'charge';
  e.lane.visible = showLane;
  if (showLane) {
    e.lane.position.set(e.x + e.aimX * 2.4, 0.06, e.z + e.aimZ * 2.4);
    e.lane.rotation.y = Math.atan2(e.aimX, e.aimZ);
    const mat = e.lane.material as { opacity: number };
    mat.opacity = 0.18 + Math.sin(performance.now() * 0.02) * 0.06;
  }
  const showRing = (e.state === 'tele' && (e.tele === 'hop' || e.tele === 'slam')) || e.state === 'hop';
  e.ring.visible = showRing;
  if (showRing) {
    const k = e.state === 'hop' ? 1 : Math.min(1, e.stateT / 0.55);
    e.ring.scale.setScalar(0.4 + k * e.impactR);
    const rx = e.tele === 'slam' ? e.x : e.landX;
    const rz = e.tele === 'slam' ? e.z : e.landZ;
    e.ring.position.set(e.state === 'hop' ? e.landX : rx, 0.08, e.state === 'hop' ? e.landZ : rz);
  }
  e.rig.walking.value = e.state === 'idle' || e.state === 'charge' ? 1 : 0;
  e.rig.alert.value = e.state === 'tele' ? 1 : 0;
  if (e.kind === 'wisp') e.rig.glow.value = 0.7 + Math.sin(performance.now() * 0.008) * 0.25;
}

export function strikeEnemy(e: Enemy, damage: number, dirX: number, dirZ: number): 'hit' | 'kill' | 'no' {
  if (!e.alive || e.invuln > 0) return 'no';
  e.hp -= damage;
  e.rig.flash.value = 1;
  e.invuln = 0.08;
  const poise = (e.kind === 'boss' || e.kind === 'armor') && (e.state === 'charge' || e.state === 'tele');
  const knock = e.kind === 'boss' ? 1.4 : e.kind === 'armor' ? 2.2 : 6.4;
  if (!poise) {
    e.vx = dirX * knock;
    e.vz = dirZ * knock;
    if (e.hp > 0 && e.state !== 'hop') {
      e.state = 'hurt';
      e.stateT = 0;
    }
  }
  if (e.hp <= 0) {
    e.hp = 0;
    e.alive = false;
    e.state = 'dead';
    e.cue = 'die';
    e.lane.visible = false;
    e.ring.visible = false;
    return 'kill';
  }
  return 'hit';
}
