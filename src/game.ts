import * as THREE from 'three/webgpu';
import { lerpAngle, turnToward } from './angles';
import type { BossActor, KnightActor, PlayerActor } from './actors';
import { AudioBus } from './audio';
import { FollowCamera } from './camera';
import { inArc, resolveCircle } from './collision';
import type { Fx, Telegraph } from './fx';
import { Hud } from './hud';
import { Input } from './input';
import { createEmissive } from './materials';
import { activeSolids, type World } from './world';

const ATTACKS = [
  { dur: 0.32, hitStart: 0.1, hitEnd: 0.2, damage: 1, range: 1.62, half: 0.86, kb: 2.2, stop: 0.065, heavy: false },
  { dur: 0.28, hitStart: 0.08, hitEnd: 0.18, damage: 1, range: 1.7, half: 0.92, kb: 2.5, stop: 0.07, heavy: false },
  { dur: 0.44, hitStart: 0.14, hitEnd: 0.26, damage: 2, range: 1.95, half: 1.08, kb: 7.4, stop: 0.11, heavy: true },
] as const;

type Mode = 'play' | 'dead' | 'won';
type PState = 'free' | 'attack' | 'dodge' | 'charge' | 'dead';
type KState = 'chase' | 'bash' | 'slash' | 'recover' | 'stagger' | 'dead';
type BState = 'dormant' | 'approach' | 'sweep' | 'dash' | 'slam' | 'recover' | 'stagger' | 'return' | 'dead';

interface Mover {
  x: number;
  z: number;
  px: number;
  pz: number;
  yaw: number;
  pyaw: number;
  vx: number;
  vz: number;
  radius: number;
}

interface Spark {
  x: number;
  z: number;
  px: number;
  pz: number;
  vx: number;
  vz: number;
  life: number;
  alive: boolean;
}

export interface AshenDebug {
  ready: boolean;
  rendererPath: string;
  shadowReady: boolean;
  mode: string;
  frame: number;
  player: { x: number; z: number; hp: number; yaw: number; state: string; iframes: number };
  knight: { x: number; z: number; hp: number; yaw: number; state: string; alive: boolean; t: number; windup: number };
  boss: { x: number; z: number; hp: number; yaw: number; state: string; alive: boolean; awakened: boolean; t: number; windup: number };
  braziers: { x: number; z: number; lit: boolean }[];
  gateOpen: boolean;
  project: (x: number, y: number, z: number) => { x: number; y: number };
}

export const debug: AshenDebug = {
  ready: false,
  rendererPath: 'pending',
  shadowReady: false,
  mode: 'play',
  frame: 0,
  player: { x: 0, z: 0, hp: 6, yaw: Math.PI, state: 'free', iframes: 0 },
  knight: { x: 0, z: 0, hp: 5, yaw: 0, state: 'chase', alive: true, t: 0, windup: 0.5 },
  boss: { x: 0, z: 0, hp: 10, yaw: 0, state: 'dormant', alive: true, awakened: false, t: 0, windup: 0.5 },
  braziers: [],
  gateOpen: false,
  project: () => ({ x: 0, y: 0 }),
};

/**
 * Proposal combat slice. Feel numbers (buffer, hitstop, dodge) are placeholders
 * for a playtest, not a decision about the game.
 */
export class Game {
  hitstop = 0;
  mode: Mode = 'play';

  readonly player: Mover & {
    hp: number;
    maxHp: number;
    state: PState;
    stateT: number;
    combo: number;
    swung: boolean;
    iframes: number;
    lock: number;
    recovery: number;
    dodgeCd: number;
    dodgeX: number;
    dodgeZ: number;
    charge: number;
    chargeWait: boolean;
    deathT: number;
    stepAcc: number;
    moved: boolean;
    blockedOnce: boolean;
    flash: { value: number };
  };

  readonly knight: Mover & {
    hp: number;
    maxHp: number;
    alive: boolean;
    state: KState;
    t: number;
    windup: number;
    activeDur: number;
    cooldown: number;
    contactCd: number;
    didHit: boolean;
    deathT: number;
    flash: { value: number };
  };

  readonly boss: Mover & {
    hp: number;
    maxHp: number;
    alive: boolean;
    state: BState;
    t: number;
    windup: number;
    activeDur: number;
    cooldown: number;
    didHit: boolean;
    deathT: number;
    awakened: boolean;
    pattern: number;
    dashYaw: number;
    homeX: number;
    homeZ: number;
    flash: { value: number };
  };

  private readonly sparks: Spark[];
  private readonly sparkMeshes: THREE.Mesh[];
  private attackLatch = 0;
  private dodgeLatch = 0;
  private sparkQueued = false;
  private titleOn = true;
  private titleTime = 0;
  private winT = 0;
  private readonly raycaster = new THREE.Raycaster();
  private readonly aimNdc = new THREE.Vector2();
  private readonly ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly hitPoint = new THREE.Vector3();
  private readonly proj = new THREE.Vector3();

  constructor(
    private readonly world: World,
    private readonly playerMesh: PlayerActor,
    private readonly knightMesh: KnightActor,
    private readonly bossMesh: BossActor,
    private readonly fx: Fx,
    private readonly hud: Hud,
    private readonly input: Input,
    private readonly audio: AudioBus,
    private readonly camera: FollowCamera,
  ) {
    this.player = {
      x: 0, z: 0, px: 0, pz: 0, yaw: Math.PI, pyaw: Math.PI, vx: 0, vz: 0, radius: 0.36,
      hp: 6, maxHp: 6, state: 'free', stateT: 0, combo: 0, swung: false, iframes: 0, lock: 0,
      recovery: 0, dodgeCd: 0, dodgeX: 0, dodgeZ: -1, charge: 0, chargeWait: false, deathT: 0,
      stepAcc: 0, moved: false, blockedOnce: false, flash: playerMesh.body.flash,
    };
    this.knight = {
      x: 0, z: 0, px: 0, pz: 0, yaw: 0, pyaw: 0, vx: 0, vz: 0, radius: 0.5,
      hp: 4, maxHp: 4, alive: true, state: 'chase', t: 0, windup: 0.5, activeDur: 0.18,
      cooldown: 0, contactCd: 0, didHit: false, deathT: 0, flash: knightMesh.body.flash,
    };
    this.boss = {
      x: 0, z: 0, px: 0, pz: 0, yaw: 0, pyaw: 0, vx: 0, vz: 0, radius: 0.72,
      hp: 10, maxHp: 10, alive: true, state: 'dormant', t: 0, windup: 0.5, activeDur: 0.2,
      cooldown: 0, didHit: false, deathT: 0, awakened: false, pattern: 0, dashYaw: 0,
      homeX: world.bossSpawn.x, homeZ: world.bossSpawn.z, flash: bossMesh.body.flash,
    };
    this.sparks = [];
    this.sparkMeshes = [];
    const geo = new THREE.SphereGeometry(0.12, 8, 6);
    const mat = createEmissive('#ffe1b0', 4.2);
    for (let i = 0; i < 4; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.castShadow = false;
      playerMesh.root.parent?.add(mesh);
      this.sparkMeshes.push(mesh);
      this.sparks.push({ x: 0, z: 0, px: 0, pz: 0, vx: 0, vz: 0, life: 0, alive: false });
    }
    debug.project = (x, y, z) => this.project(x, y, z);
    this.restart();
  }

  toggleShake(): void {
    this.camera.reduced = !this.camera.reduced;
    this.hud.setShakeReduced(this.camera.reduced);
  }

  beginFrame(): void {
    if (this.input.wantsUnlock()) this.audio.unlock();
    if (this.input.edge('KeyR')) this.restart();
    if (this.input.edge('KeyG')) this.toggleShake();
    if (this.input.edge('Space') || this.input.edge('ShiftLeft') || this.input.edge('ShiftRight') || this.input.edge('KeyK')) {
      this.dodgeLatch = 0.2;
    }
    if (this.input.edge('KeyJ') || this.input.attackEdge) this.attackLatch = 0.14;
    if (this.input.edge('KeyF') || this.input.sparkEdge) this.sparkQueued = true;
  }

  endFrame(): void {
    this.input.endFrame();
  }

  restart(): void {
    const p = this.player;
    p.x = this.world.playerSpawn.x;
    p.z = this.world.playerSpawn.z;
    p.px = p.x;
    p.pz = p.z;
    p.yaw = Math.PI;
    p.pyaw = p.yaw;
    p.vx = 0;
    p.vz = 0;
    p.hp = p.maxHp;
    p.state = 'free';
    p.stateT = 0;
    p.combo = 0;
    p.swung = false;
    p.iframes = 0;
    p.lock = 0;
    p.recovery = 0;
    p.dodgeCd = 0;
    p.charge = 0;
    p.chargeWait = false;
    p.deathT = 0;
    p.stepAcc = 0;
    p.moved = false;
    p.blockedOnce = false;
    p.flash.value = 0;

    const k = this.knight;
    k.x = this.world.knightSpawn.x;
    k.z = this.world.knightSpawn.z;
    k.px = k.x;
    k.pz = k.z;
    k.yaw = 0;
    k.pyaw = 0;
    k.vx = 0;
    k.vz = 0;
    k.hp = k.maxHp;
    k.alive = true;
    k.state = 'chase';
    k.t = 0;
    k.cooldown = 0.4;
    k.contactCd = 0;
    k.didHit = false;
    k.deathT = 0;
    k.flash.value = 0;

    const b = this.boss;
    b.x = b.homeX;
    b.z = b.homeZ;
    b.px = b.x;
    b.pz = b.z;
    b.yaw = 0;
    b.pyaw = 0;
    b.vx = 0;
    b.vz = 0;
    b.hp = b.maxHp;
    b.alive = true;
    b.state = 'dormant';
    b.t = 0;
    b.cooldown = 0;
    b.didHit = false;
    b.deathT = 0;
    b.awakened = false;
    b.pattern = 0;
    b.flash.value = 0;

    for (const spark of this.sparks) spark.alive = false;
    for (const bowl of this.world.braziers) bowl.lit = false;
    this.world.gateOpen = false;
    this.world.gateT = 0;
    this.world.doorGlow.value = 0.15;
    this.mode = 'play';
    this.hitstop = 0;
    this.attackLatch = 0;
    this.dodgeLatch = 0;
    this.sparkQueued = false;
    this.titleOn = true;
    this.titleTime = 0;
    this.winT = 0;
    this.camera.snap(p.x, p.z);
  }

  step(dt: number): void {
    this.snapshot();
    if (this.player.state !== 'attack') this.attackLatch = Math.max(0, this.attackLatch - dt);
    this.dodgeLatch = Math.max(0, this.dodgeLatch - dt);
    if (this.mode === 'dead') {
      this.player.deathT += dt;
      this.knight.deathT += this.knight.alive ? 0 : dt;
      this.boss.deathT += this.boss.alive ? 0 : dt;
      this.fx.step(dt);
      return;
    }
    this.updatePlayer(dt);
    this.updateKnight(dt);
    this.updateBoss(dt);
    this.updateSparks(dt);
    this.separate();
    if (this.world.gateOpen && this.world.gateT < 1) {
      this.world.gateT = Math.min(1, this.world.gateT + dt / 1.15);
    }
    this.fx.step(dt);
  }

  sync(alpha: number, realDt: number, frozen: boolean): void {
    const a = frozen ? 1 : alpha;
    this.place(this.playerMesh.root, this.player, a);
    this.place(this.knightMesh.root, this.knight, a);
    this.place(this.bossMesh.root, this.boss, a);
    this.posePlayer();
    this.poseKnight();
    this.poseBoss();
    this.poseSparks(a);
    this.poseTelegraphs(a);
    this.poseWorld(realDt);
    const followDt = frozen ? 0 : realDt;
    this.camera.update(lerp(this.player.px, this.player.x, a), lerp(this.player.pz, this.player.z, a), lerpAngle(this.player.pyaw, this.player.yaw, a), followDt, realDt);
    this.poseBars(a);
    this.refreshHud(realDt);
    debug.frame += 1;
  }

  private snapshot(): void {
    for (const body of [this.player, this.knight, this.boss]) {
      body.px = body.x;
      body.pz = body.z;
      body.pyaw = body.yaw;
    }
    for (const spark of this.sparks) {
      spark.px = spark.x;
      spark.pz = spark.z;
    }
  }

  private updatePlayer(dt: number): void {
    const p = this.player;
    p.flash.value = Math.max(0, p.flash.value - dt * 5.5);
    if (p.iframes > 0) p.iframes -= dt;
    if (p.lock > 0) p.lock -= dt;
    if (p.recovery > 0) p.recovery -= dt;
    if (p.dodgeCd > 0) p.dodgeCd -= dt;
    p.vx *= Math.exp(-10 * dt);
    p.vz *= Math.exp(-10 * dt);
    if (!this.input.mouse.down) p.chargeWait = false;
    if (p.state === 'dead') {
      p.deathT += dt;
      return;
    }

    const axis = this.input.moveAxis();
    let mx = axis.x;
    let mz = axis.z;
    const moving = mx * mx + mz * mz > 0.01;
    if (moving) {
      const inv = 1 / Math.hypot(mx, mz);
      mx *= inv;
      mz *= inv;
      p.moved = true;
    }
    if (p.state === 'free' || p.state === 'charge') this.face(mx, mz, moving);

    const holdingSpark = this.input.mouse.down && this.input.holdMs() > 170;
    if (p.state === 'free' && holdingSpark && !p.chargeWait && p.lock <= 0 && p.recovery <= 0) {
      p.state = 'charge';
      p.stateT = 0;
      p.charge = 0;
    }

    if (p.state === 'charge') {
      this.stepCharge(dt, mx, mz, moving);
      return;
    }
    if (p.state === 'attack') {
      this.stepAttack(dt, mx, mz, moving);
      return;
    }
    if (p.state === 'dodge') {
      p.stateT += dt;
      this.tryMove(p, p.dodgeX * 12.5 * dt + p.vx * dt, p.dodgeZ * 12.5 * dt + p.vz * dt);
      if (p.stateT >= 0.3) p.state = 'free';
      return;
    }

    if (p.lock <= 0) {
      this.tryMove(p, mx * 6.35 * dt + p.vx * dt, mz * 6.35 * dt + p.vz * dt);
      if (moving) {
        p.stepAcc += dt;
        if (p.stepAcc > 0.38) {
          p.stepAcc = 0;
          this.audio.step();
        }
      }
    } else {
      this.tryMove(p, p.vx * dt, p.vz * dt);
    }

    if (p.recovery > 0 || p.lock > 0) return;
    if (this.dodgeLatch > 0 && p.dodgeCd <= 0) {
      this.startDodge(mx, mz, moving);
      return;
    }
    if (this.sparkQueued) {
      this.fireSpark();
      this.sparkQueued = false;
      return;
    }
    if (this.attackLatch > 0 || this.input.heldKey('KeyJ')) this.startAttack();
  }

  private stepCharge(dt: number, mx: number, mz: number, moving: boolean): void {
    const p = this.player;
    p.stateT += dt;
    p.charge = Math.min(1, p.stateT / 0.45);
    this.tryMove(p, mx * 6.35 * 0.62 * dt + p.vx * dt, mz * 6.35 * 0.62 * dt + p.vz * dt);
    if (this.dodgeLatch > 0 && p.dodgeCd <= 0) {
      this.sparkQueued = false;
      this.startDodge(mx, mz, moving);
      return;
    }
    const release = !this.input.mouse.down || p.charge >= 1;
    if (!release) return;
    this.fireSpark();
    this.sparkQueued = false;
    p.charge = 0;
    p.state = 'free';
    if (this.input.mouse.down) p.chargeWait = true;
  }

  private stepAttack(dt: number, mx: number, mz: number, moving: boolean): void {
    const p = this.player;
    const spec = ATTACKS[p.combo];
    p.stateT += dt;
    this.tryMove(p, mx * 6.35 * 0.22 * dt + p.vx * dt, mz * 6.35 * 0.22 * dt + p.vz * dt);
    if (!p.swung && p.stateT >= spec.hitStart && p.stateT <= spec.hitEnd) {
      p.swung = true;
      this.melee(spec);
    }
    // A tell can come out while a cut is still playing. The roll is allowed to cancel it.
    if (this.dodgeLatch > 0 && p.dodgeCd <= 0) {
      this.startDodge(mx, mz, moving);
      return;
    }
    if (p.stateT < spec.dur) return;
    if (p.combo < 2 && (this.attackLatch > 0 || this.input.heldKey('KeyJ'))) {
      p.combo += 1;
      p.stateT = 0;
      p.swung = false;
      this.attackLatch = 0;
      this.audio.swing();
      return;
    }
    p.state = 'free';
    p.combo = 0;
    p.recovery = spec.heavy ? 0.16 : 0.04;
    if (this.sparkQueued) {
      this.fireSpark();
      this.sparkQueued = false;
    }
  }

  private startAttack(): void {
    const p = this.player;
    p.state = 'attack';
    p.stateT = 0;
    p.combo = 0;
    p.swung = false;
    p.charge = 0;
    this.attackLatch = 0;
    this.audio.swing();
  }

  private startDodge(mx: number, mz: number, moving: boolean): void {
    const p = this.player;
    let dx = mx;
    let dz = mz;
    if (!moving) {
      dx = Math.sin(p.yaw);
      dz = Math.cos(p.yaw);
    }
    p.state = 'dodge';
    p.stateT = 0;
    p.dodgeX = dx;
    p.dodgeZ = dz;
    p.dodgeCd = 0.34;
    p.iframes = Math.max(p.iframes, 0.4);
    p.charge = 0;
    this.dodgeLatch = 0;
    this.audio.dodge();
    this.fx.burst(p.x, p.z, 'dust', 7);
  }

  private melee(spec: (typeof ATTACKS)[number]): void {
    const p = this.player;
    p.vx += Math.sin(p.yaw) * (spec.heavy ? 2.4 : 1.4);
    p.vz += Math.cos(p.yaw) * (spec.heavy ? 2.4 : 1.4);
    this.strikeKnight(spec.damage, spec.kb, spec.stop, spec.heavy, p.x, p.z, p.yaw, spec.range, spec.half);
    this.strikeBoss(spec.damage, spec.heavy ? 5.5 : 1.4, spec.stop, spec.heavy, p.x, p.z, p.yaw, spec.range, spec.half);
  }

  private fireSpark(): void {
    const p = this.player;
    const spark = this.sparks.find((s) => !s.alive);
    if (!spark) return;
    spark.alive = true;
    spark.life = 1.2;
    spark.x = p.x + Math.sin(p.yaw) * 0.75;
    spark.z = p.z + Math.cos(p.yaw) * 0.75;
    spark.px = spark.x;
    spark.pz = spark.z;
    spark.vx = Math.sin(p.yaw) * 22;
    spark.vz = Math.cos(p.yaw) * 22;
    this.audio.spark();
  }

  private updateSparks(dt: number): void {
    const solids = activeSolids(this.world);
    for (const spark of this.sparks) {
      if (!spark.alive) continue;
      spark.life -= dt;
      if (spark.life <= 0) {
        spark.alive = false;
        continue;
      }
      const nx = spark.x + spark.vx * dt;
      const nz = spark.z + spark.vz * dt;
      if (this.sparkHitsBowl(nx, nz)) {
        spark.alive = false;
        continue;
      }
      const solved = resolveCircle(nx, nz, 0.12, solids);
      if (Math.hypot(solved.x - nx, solved.z - nz) > 0.04) {
        spark.alive = false;
        this.fx.burst(spark.x, spark.z, 'block', 4);
        continue;
      }
      spark.x = solved.x;
      spark.z = solved.z;
      if (this.sparkHitsFighter(spark, true)) continue;
      if (this.sparkHitsFighter(spark, false)) continue;
    }
  }

  private sparkHitsBowl(x: number, z: number): boolean {
    for (const bowl of this.world.braziers) {
      if (bowl.lit) continue;
      if (Math.hypot(x - bowl.x, z - bowl.z) > 1.75) continue;
      bowl.lit = true;
      this.audio.ignite();
      this.fx.burst(bowl.x, bowl.z, 'fire', 14);
      this.camera.addTrauma(0.14);
      this.openGateIfReady();
      return true;
    }
    return false;
  }

  private sparkHitsFighter(spark: Spark, knight: boolean): boolean {
    if (knight) {
      if (!this.knight.alive) return false;
      if (Math.hypot(spark.x - this.knight.x, spark.z - this.knight.z) > this.knight.radius + 0.28) return false;
      if (this.shieldBlocks(spark.x, spark.z)) {
        this.blockFeedback();
        spark.alive = false;
        return true;
      }
      this.applyKnightDamage(1, 3.2, 0.05, false);
      spark.alive = false;
      return true;
    }
    if (!this.boss.alive) return false;
    if (Math.hypot(spark.x - this.boss.x, spark.z - this.boss.z) > this.boss.radius + 0.28) return false;
    this.applyBossDamage(1, 1.2, 0.05, false);
    spark.alive = false;
    return true;
  }

  private strikeKnight(damage: number, kb: number, stop: number, heavy: boolean, x: number, z: number, yaw: number, range: number, half: number): void {
    const k = this.knight;
    if (!k.alive) return;
    if (!inArc(x, z, yaw, range, half, k.x, k.z, k.radius)) return;
    if (this.shieldBlocks(x, z)) {
      this.blockFeedback();
      return;
    }
    this.applyKnightDamage(damage, kb, stop, heavy);
  }

  private strikeBoss(damage: number, kb: number, stop: number, heavy: boolean, x: number, z: number, yaw: number, range: number, half: number): void {
    const b = this.boss;
    if (!b.alive) return;
    if (!inArc(x, z, yaw, range, half, b.x, b.z, b.radius)) return;
    this.applyBossDamage(damage, kb, stop, heavy);
  }

  private shieldBlocks(fromX: number, fromZ: number): boolean {
    const k = this.knight;
    if (!k.alive) return false;
    const ang = Math.atan2(fromX - k.x, fromZ - k.z);
    let d = ang - k.yaw;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return Math.abs(d) < 0.72;
  }

  private blockFeedback(): void {
    const p = this.player;
    const k = this.knight;
    p.blockedOnce = true;
    p.vx -= Math.sin(p.yaw) * 3.6;
    p.vz -= Math.cos(p.yaw) * 3.6;
    this.hitstop = Math.max(this.hitstop, 0.04);
    this.camera.addTrauma(0.16);
    this.audio.block();
    const x = k.x + Math.sin(k.yaw) * 0.55;
    const z = k.z + Math.cos(k.yaw) * 0.55;
    this.fx.burst(x, z, 'block', 6);
  }

  private applyKnightDamage(damage: number, kb: number, stop: number, heavy: boolean): void {
    const p = this.player;
    const k = this.knight;
    k.hp -= damage;
    k.flash.value = 1;
    p.flash.value = Math.max(p.flash.value, 0.25);
    const ang = Math.atan2(k.x - p.x, k.z - p.z);
    k.vx += Math.sin(ang) * kb;
    k.vz += Math.cos(ang) * kb;
    k.state = 'stagger';
    k.t = heavy ? 0.42 : 0.28;
    this.audio.hit();
    this.fx.burst(k.x, k.z, 'hit', heavy ? 12 : 8);
    this.camera.addTrauma(heavy ? 0.34 : 0.2);
    const killing = k.hp <= 0;
    this.hitstop = Math.max(this.hitstop, killing ? 0.15 : stop);
    if (killing) {
      k.hp = 0;
      k.alive = false;
      k.state = 'dead';
      k.deathT = 0;
    }
  }

  private applyBossDamage(damage: number, kb: number, stop: number, heavy: boolean): void {
    const p = this.player;
    const b = this.boss;
    b.hp -= damage;
    b.flash.value = 1;
    p.flash.value = Math.max(p.flash.value, 0.25);
    const ang = Math.atan2(b.x - p.x, b.z - p.z);
    b.vx += Math.sin(ang) * kb;
    b.vz += Math.cos(ang) * kb;
    const winding = b.t < b.windup && (b.state === 'sweep' || b.state === 'dash' || b.state === 'slam' || b.state === 'approach');
    if (heavy && winding) {
      b.state = 'stagger';
      b.t = 0.32;
    }
    this.audio.hit();
    this.fx.burst(b.x, b.z, 'hit', heavy ? 14 : 8);
    this.camera.addTrauma(heavy ? 0.4 : 0.18);
    const killing = b.hp <= 0;
    this.hitstop = Math.max(this.hitstop, killing ? 0.16 : stop);
    if (killing) {
      b.hp = 0;
      b.alive = false;
      b.state = 'dead';
      b.deathT = 0;
      this.mode = 'won';
      this.audio.win();
      this.camera.addTrauma(0.55);
    }
  }

  private hurtPlayer(damage: number, fromX: number, fromZ: number, stop: number, kb: number): void {
    const p = this.player;
    if (p.iframes > 0 || p.hp <= 0 || this.mode !== 'play') return;
    p.hp -= damage;
    p.iframes = 0.68;
    p.lock = 0.1;
    p.flash.value = 1;
    if (p.state === 'attack' || p.state === 'charge') {
      p.state = 'free';
      p.charge = 0;
    }
    const dx = p.x - fromX;
    const dz = p.z - fromZ;
    const len = Math.hypot(dx, dz) || 1;
    p.vx += (dx / len) * kb;
    p.vz += (dz / len) * kb;
    this.hitstop = Math.max(this.hitstop, stop);
    this.camera.addTrauma(damage >= 2 ? 0.5 : 0.3);
    this.audio.hurt();
    this.fx.burst(p.x, p.z, 'hurt', 10);
    if (p.hp <= 0) {
      p.hp = 0;
      p.state = 'dead';
      p.deathT = 0;
      this.mode = 'dead';
      this.audio.death();
      this.camera.addTrauma(0.7);
      this.hitstop = Math.max(this.hitstop, 0.16);
    }
  }

  private updateKnight(dt: number): void {
    const k = this.knight;
    k.flash.value = Math.max(0, k.flash.value - dt * 5);
    if (!k.alive) {
      k.deathT += dt;
      k.vx *= Math.exp(-6 * dt);
      k.vz *= Math.exp(-6 * dt);
      this.tryMove(k, k.vx * dt, k.vz * dt);
      return;
    }
    if (k.cooldown > 0) k.cooldown -= dt;
    if (k.contactCd > 0) k.contactCd -= dt;
    const p = this.player;
    const dx = p.x - k.x;
    const dz = p.z - k.z;
    const dist = Math.hypot(dx, dz) || 0.0001;
    const to = Math.atan2(dx, dz);
    let front = to - k.yaw;
    while (front > Math.PI) front -= Math.PI * 2;
    while (front < -Math.PI) front += Math.PI * 2;

    if (k.state === 'stagger' || k.state === 'recover') {
      k.t -= dt;
      this.decayMove(k, dt, 0, 0);
      if (k.t <= 0) k.state = 'chase';
    } else if (k.state === 'bash' || k.state === 'slash') {
      this.stepKnightAttack(dt);
    } else if (p.z < -4.2) {
      this.walkToward(k, this.world.knightSpawn.x, -0.4, dt, 2.6);
    } else if (dist > 8.2) {
      k.yaw = turnToward(k.yaw, to, 0.9 * dt);
      this.decayMove(k, dt, 0, 0);
    } else {
      k.yaw = turnToward(k.yaw, to, 1.15 * dt);
      const step = dist > 1.45 ? 2.35 * dt : 0;
      this.decayMove(k, dt, Math.sin(k.yaw) * step, Math.cos(k.yaw) * step);
      if (k.cooldown <= 0 && dist < 2.5 && Math.abs(front) < 0.9) this.beginKnight('bash');
      else if (k.cooldown <= 0 && dist < 2.15 && Math.abs(front) < 1.25) this.beginKnight('slash');
    }

    if (k.contactCd <= 0 && dist < k.radius + p.radius + 0.08) {
      this.hurtPlayer(1, k.x, k.z, 0.07, 5.2);
      k.contactCd = 0.95;
    }
  }

  private beginKnight(kind: 'bash' | 'slash'): void {
    const k = this.knight;
    const p = this.player;
    k.state = kind;
    k.t = 0;
    k.didHit = false;
    k.yaw = Math.atan2(p.x - k.x, p.z - k.z);
    k.windup = kind === 'bash' ? 0.5 : 0.46;
    k.activeDur = kind === 'bash' ? 0.18 : 0.16;
    this.audio.telegraph();
  }

  private stepKnightAttack(dt: number): void {
    const k = this.knight;
    const p = this.player;
    const was = k.t;
    k.t += dt;
    const active = k.t >= k.windup && k.t < k.windup + k.activeDur;
    let extraX = 0;
    let extraZ = 0;
    if (k.state === 'bash' && active) {
      extraX = Math.sin(k.yaw) * 7 * dt;
      extraZ = Math.cos(k.yaw) * 7 * dt;
    }
    this.decayMove(k, dt, extraX, extraZ);
    if (active && !k.didHit && was < k.windup + k.activeDur) {
      const hit = k.state === 'bash'
        ? Math.hypot(p.x - (k.x + Math.sin(k.yaw) * 1.05), p.z - (k.z + Math.cos(k.yaw) * 1.05)) < 0.82
        : inArc(k.x, k.z, k.yaw, 1.75, 0.9, p.x, p.z, p.radius);
      if (hit) {
        k.didHit = true;
        this.hurtPlayer(1, k.x, k.z, 0.07, 6);
      }
    }
    if (k.t >= k.windup + k.activeDur) {
      k.state = 'recover';
      k.t = 0.48;
      k.cooldown = 0.15;
    }
  }

  private updateBoss(dt: number): void {
    const b = this.boss;
    b.flash.value = Math.max(0, b.flash.value - dt * 4.5);
    if (!b.alive) {
      b.deathT += dt;
      b.vx *= Math.exp(-6 * dt);
      b.vz *= Math.exp(-6 * dt);
      this.tryMove(b, b.vx * dt, b.vz * dt);
      return;
    }
    const p = this.player;
    if (!b.awakened) {
      if (p.z < -5.2) {
        b.awakened = true;
        b.state = 'approach';
        b.cooldown = 1.05;
        this.audio.roar();
        this.camera.addTrauma(0.36);
      }
      return;
    }
    if (p.z > -3.5 && b.state !== 'return') {
      b.state = 'return';
      b.t = 0;
    }
    if (b.cooldown > 0) b.cooldown -= dt;
    if (b.state === 'stagger' || b.state === 'recover') {
      b.t -= dt;
      this.decayMove(b, dt, 0, 0);
      if (b.t <= 0) b.state = p.z > -3.5 ? 'return' : 'approach';
      return;
    }
    if (b.state === 'return') {
      this.walkToward(b, b.homeX, b.homeZ, dt, 3.2);
      if (Math.hypot(b.x - b.homeX, b.z - b.homeZ) < 0.4) {
        b.state = p.z > -3.5 ? 'dormant' : 'approach';
      }
      return;
    }
    if (b.state === 'dormant') {
      if (p.z < -5.2) b.state = 'approach';
      return;
    }
    if (b.state === 'approach') {
      const dist = Math.hypot(p.x - b.x, p.z - b.z);
      const rate = (b.hp <= b.maxHp / 2 ? 2.25 : 1.85) * dt;
      b.yaw = turnToward(b.yaw, Math.atan2(p.x - b.x, p.z - b.z), rate);
      const speed = (b.hp <= b.maxHp / 2 ? 3.5 : 2.9) * dt;
      this.decayMove(b, dt, dist > 2.5 ? Math.sin(b.yaw) * speed : 0, dist > 2.5 ? Math.cos(b.yaw) * speed : 0);
      if (dist < 3.35 && b.cooldown <= 0) this.beginBossAttack();
      return;
    }
    this.stepBossAttack(dt);
  }

  private beginBossAttack(): void {
    const b = this.boss;
    const p = this.player;
    const order = ['sweep', 'dash', 'slam'] as const;
    const kind = order[b.pattern % 3];
    b.pattern += 1;
    b.state = kind;
    b.t = 0;
    b.didHit = false;
    b.yaw = Math.atan2(p.x - b.x, p.z - b.z);
    b.dashYaw = b.yaw;
    const enraged = b.hp <= b.maxHp / 2;
    const scale = enraged ? 0.78 : 1;
    if (kind === 'sweep') {
      b.windup = 0.58 * scale;
      b.activeDur = 0.16;
    } else if (kind === 'dash') {
      b.windup = 0.44 * scale;
      b.activeDur = 0.3;
    } else {
      b.windup = 0.66 * scale;
      b.activeDur = 0.12;
    }
    this.audio.telegraph();
  }

  private stepBossAttack(dt: number): void {
    const b = this.boss;
    const p = this.player;
    const was = b.t;
    b.t += dt;
    let extraX = 0;
    let extraZ = 0;
    if (b.state === 'dash' && b.t >= b.windup && b.t < b.windup + b.activeDur) {
      extraX = Math.sin(b.dashYaw) * 13.5 * dt;
      extraZ = Math.cos(b.dashYaw) * 13.5 * dt;
      if (!b.didHit && Math.hypot(p.x - b.x, p.z - b.z) < b.radius + p.radius + 0.2) {
        b.didHit = true;
        this.hurtPlayer(2, b.x, b.z, 0.1, 7.5);
      }
    }
    this.decayMove(b, dt, extraX, extraZ);
    const impact = was < b.windup && b.t >= b.windup;
    if (impact && b.state === 'sweep') {
      if (inArc(b.x, b.z, b.yaw, 2.75, 1.15, p.x, p.z, p.radius)) this.hurtPlayer(2, b.x, b.z, 0.1, 7);
    }
    if (impact && b.state === 'slam') {
      this.camera.addTrauma(0.32);
      this.audio.roar();
      if (Math.hypot(p.x - b.x, p.z - b.z) < 3.2) this.hurtPlayer(2, b.x, b.z, 0.12, 8);
    }
    if (b.t >= b.windup + b.activeDur) {
      b.state = 'recover';
      b.t = b.hp <= b.maxHp / 2 ? 0.7 : 1.05;
      b.cooldown = 0.12;
    }
  }

  private walkToward(body: Mover, x: number, z: number, dt: number, speed: number): void {
    const dx = x - body.x;
    const dz = z - body.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.05) {
      this.decayMove(body, dt, 0, 0);
      return;
    }
    body.yaw = turnToward(body.yaw, Math.atan2(dx, dz), 2.4 * dt);
    this.decayMove(body, dt, (dx / dist) * speed * dt, (dz / dist) * speed * dt);
  }

  private openGateIfReady(): void {
    if (this.world.gateOpen) return;
    if (!this.world.braziers.every((bowl) => bowl.lit)) return;
    this.world.gateOpen = true;
    this.audio.gate();
    this.camera.addTrauma(0.42);
    this.hitstop = Math.max(this.hitstop, 0.08);
  }

  private face(mx: number, mz: number, moving: boolean): void {
    const aim = this.aimPoint();
    const p = this.player;
    if (aim) {
      const dx = aim.x - p.x;
      const dz = aim.z - p.z;
      if (dx * dx + dz * dz > 0.04) p.yaw = Math.atan2(dx, dz);
      return;
    }
    if (moving) p.yaw = Math.atan2(mx, mz);
  }

  private aimPoint(): { x: number; z: number } | null {
    if (!this.input.mouse.moved) return null;
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.aimNdc.set((this.input.mouse.x / w) * 2 - 1, -(this.input.mouse.y / h) * 2 + 1);
    this.raycaster.setFromCamera(this.aimNdc, this.camera.camera);
    if (!this.raycaster.ray.intersectPlane(this.ground, this.hitPoint)) return null;
    const dx = this.hitPoint.x - this.player.x;
    const dz = this.hitPoint.z - this.player.z;
    if (dx * dx + dz * dz > 70 * 70) return null;
    return { x: this.hitPoint.x, z: this.hitPoint.z };
  }

  private tryMove(body: Mover, dx: number, dz: number): void {
    body.x += dx;
    body.z += dz;
    const solved = resolveCircle(body.x, body.z, body.radius, activeSolids(this.world));
    body.x = solved.x;
    body.z = solved.z;
  }

  private decayMove(body: Mover, dt: number, extraX: number, extraZ: number): void {
    this.tryMove(body, extraX + body.vx * dt, extraZ + body.vz * dt);
    body.vx *= Math.exp(-8 * dt);
    body.vz *= Math.exp(-8 * dt);
  }

  private separate(): void {
    if (this.knight.alive) pushApart(this.player, this.knight, 0.62);
    if (this.boss.alive) pushApart(this.player, this.boss, 0.55);
    this.tryMove(this.player, 0, 0);
    if (this.knight.alive) this.tryMove(this.knight, 0, 0);
    if (this.boss.alive) this.tryMove(this.boss, 0, 0);
  }

  private place(root: THREE.Group, body: Mover, alpha: number): void {
    root.position.set(lerp(body.px, body.x, alpha), 0, lerp(body.pz, body.z, alpha));
    root.rotation.y = lerpAngle(body.pyaw, body.yaw, alpha);
  }

  private posePlayer(): void {
    const p = this.player;
    const visual = this.playerMesh.visual;
    if (p.state === 'dodge') {
      visual.rotation.x = 0.55;
      visual.rotation.y = (p.stateT / 0.3) * Math.PI * 2;
    } else if (p.state === 'dead') {
      visual.rotation.x = Math.min(1.35, p.deathT * 2.4);
      visual.rotation.y = 0;
    } else {
      visual.rotation.x = 0;
      visual.rotation.y = 0;
    }
    const spec = ATTACKS[p.combo] ?? ATTACKS[0];
    if (p.state === 'attack') {
      const u = Math.min(1, p.stateT / spec.dur);
      const swing = Math.sin(u * Math.PI);
      this.playerMesh.sword.rotation.y = (p.combo === 2 ? -1.25 : -0.85) + swing * (p.combo === 2 ? 2.5 : 1.7);
    } else {
      this.playerMesh.sword.rotation.y = -0.35;
    }
    this.playerMesh.orb.visible = p.charge > 0.05;
    this.playerMesh.orb.scale.setScalar(0.08 + p.charge * 0.32);
    this.playerMesh.lantern.intensity = 2.15 + p.charge * 5.5;
  }

  private poseKnight(): void {
    const k = this.knight;
    const visual = this.knightMesh.visual;
    visual.rotation.x = k.alive ? 0 : Math.min(1.4, k.deathT * 2.2);
    const wind = k.windup <= 0 ? 1 : Math.min(1, k.t / k.windup);
    if (k.state === 'bash') {
      this.knightMesh.shield.rotation.x = k.t < k.windup ? -0.55 * wind : 0.35;
      this.knightMesh.sword.rotation.y = -0.2;
    } else if (k.state === 'slash') {
      this.knightMesh.shield.rotation.x = 0;
      const u = k.t < k.windup ? wind : Math.min(1, (k.t - k.windup) / Math.max(0.05, k.activeDur));
      this.knightMesh.sword.rotation.y = -1.1 + u * 2.1;
    } else {
      this.knightMesh.shield.rotation.x = 0;
      this.knightMesh.sword.rotation.y = -0.3;
    }
  }

  private poseBoss(): void {
    const b = this.boss;
    const visual = this.bossMesh.visual;
    visual.rotation.x = b.alive ? 0 : Math.min(1.25, b.deathT * 1.6);
    const wind = b.windup <= 0 ? 1 : Math.min(1, b.t / b.windup);
    if (b.state === 'sweep') {
      const u = b.t < b.windup ? -1.2 * (1 - wind) : Math.min(1, (b.t - b.windup) / 0.16);
      this.bossMesh.scythe.rotation.y = -1.1 + (b.t < b.windup ? wind * 0.2 : u * 2.3);
      this.bossMesh.scythe.rotation.x = 0;
    } else if (b.state === 'slam') {
      this.bossMesh.scythe.rotation.y = 0;
      this.bossMesh.scythe.rotation.x = b.t < b.windup ? -1.1 * wind : 0.4;
    } else if (b.state === 'dash') {
      this.bossMesh.scythe.rotation.y = -0.4;
      this.bossMesh.scythe.rotation.x = -0.6;
    } else {
      this.bossMesh.scythe.rotation.y = -0.5;
      this.bossMesh.scythe.rotation.x = 0;
    }
  }

  private poseSparks(alpha: number): void {
    for (let i = 0; i < this.sparks.length; i++) {
      const spark = this.sparks[i];
      const mesh = this.sparkMeshes[i];
      mesh.visible = spark.alive;
      if (!spark.alive) continue;
      mesh.position.set(lerp(spark.px, spark.x, alpha), 0.85, lerp(spark.pz, spark.z, alpha));
    }
  }

  private poseTelegraphs(alpha: number): void {
    const k = this.knight;
    const kx = lerp(k.px, k.x, alpha);
    const kz = lerp(k.pz, k.z, alpha);
    const ky = lerpAngle(k.pyaw, k.yaw, alpha);
    this.fx.knightBash(k.alive && k.state === 'bash' && k.t < k.windup + k.activeDur * 0.4 ? mark(kx, kz, ky, k.t, k.windup, 2.35) : null);
    this.fx.knightSlash(k.alive && k.state === 'slash' && k.t < k.windup + k.activeDur ? mark(kx, kz, ky, k.t, k.windup, 1.75) : null);
    const b = this.boss;
    const bx = lerp(b.px, b.x, alpha);
    const bz = lerp(b.pz, b.z, alpha);
    const by = lerpAngle(b.pyaw, b.yaw, alpha);
    this.fx.bossSweep(b.alive && b.state === 'sweep' && b.t < b.windup + 0.12 ? mark(bx, bz, by, b.t, b.windup, 2.75) : null);
    this.fx.bossDash(b.alive && b.state === 'dash' && b.t < b.windup + 0.05 ? mark(bx, bz, b.dashYaw, b.t, b.windup, 4.5) : null);
    this.fx.bossSlam(b.alive && b.state === 'slam' && b.t < b.windup + 0.16 ? mark(bx, bz, by, b.t, b.windup, 3.2) : null);
  }

  private poseWorld(realDt: number): void {
    this.world.gate.position.y = this.world.gateT * 4.6;
    const time = performance.now() * 0.001;
    this.world.braziers.forEach((bowl, i) => {
      bowl.flame.visible = bowl.lit;
      bowl.coals.visible = !bowl.lit;
      const flick = 0.82 + Math.sin(time * 11 + i * 2.2) * 0.18;
      bowl.light.intensity = bowl.lit ? 6.4 * flick : 0;
      bowl.flame.scale.setScalar(0.85 + Math.sin(time * 13 + i) * 0.16);
      bowl.flame.rotation.y = time * 0.8 + i;
    });
    if (this.mode === 'won') this.winT += realDt;
    const glow = this.mode === 'won' ? Math.min(3.4, 0.15 + this.winT * 1.5) : 0.15;
    this.world.doorGlow.value = glow;
    this.world.doorLight.intensity = this.mode === 'won' ? glow * 1.6 : 0;
  }

  private poseBars(alpha: number): void {
    const k = this.knight;
    placeBar(this.knightMesh.bar, lerp(k.px, k.x, alpha), 2.15, lerp(k.pz, k.z, alpha), k.hp, k.maxHp, k.alive, this.camera.camera);
    const b = this.boss;
    placeBar(this.bossMesh.bar, lerp(b.px, b.x, alpha), 2.85, lerp(b.pz, b.z, alpha), b.hp, b.maxHp, b.alive && b.awakened, this.camera.camera);
  }

  private refreshHud(realDt: number): void {
    this.titleTime += realDt;
    if (this.player.moved || this.titleTime > 4.2) this.titleOn = false;
    const lit = this.world.braziers.filter((bowl) => bowl.lit).length;
    this.hud.setHearts(this.player.hp, this.player.maxHp);
    this.hud.setBraziers(lit, this.world.braziers.length);
    this.hud.setBoss(this.boss.awakened && this.boss.alive, this.boss.hp, this.boss.maxHp);
    this.hud.setPrompt(this.prompt(lit));
    this.hud.setTitleVisible(this.titleOn && this.mode === 'play');
    this.hud.setOverlay(this.mode === 'dead' ? 'dead' : this.mode === 'won' ? 'won' : 'none');
    this.hud.setLow(this.mode === 'play' && this.player.hp > 0 && this.player.hp <= 2);
    this.publish();
  }

  private prompt(lit: number): string {
    if (this.mode === 'dead' || this.mode === 'won') return '';
    if (!this.player.moved) return 'WASD to walk in. The mouse aims your cuts.';
    if (this.boss.awakened && this.boss.alive) return 'The sweep is drawn on the stone. Roll through it.';
    if (this.world.gateOpen && this.world.gateT < 1) return 'The grate is lifting.';
    if (this.world.gateOpen) return 'The grate is up. The door is north.';
    const near = this.world.braziers.some((bowl) => !bowl.lit && Math.hypot(bowl.x - this.player.x, bowl.z - this.player.z) < 4.3);
    if (near) return 'Hold the mouse, then release. A lantern spark lights the bowl.';
    if (lit < 3 && !this.knight.alive) return `The grate wants three flames. ${lit} of 3 are burning.`;
    if (this.player.blockedOnce && this.knight.alive) return 'The shield drinks a frontal blow. Take a side.';
    if (lit < 3) return 'A shield in the hall, and three cold braziers.';
    return 'Tap to cut. Space to roll.';
  }

  private publish(): void {
    debug.mode = this.mode;
    debug.player.x = this.player.x;
    debug.player.z = this.player.z;
    debug.player.hp = this.player.hp;
    debug.player.yaw = this.player.yaw;
    debug.player.state = this.player.state;
    debug.player.iframes = this.player.iframes;
    debug.knight.x = this.knight.x;
    debug.knight.z = this.knight.z;
    debug.knight.hp = this.knight.hp;
    debug.knight.yaw = this.knight.yaw;
    debug.knight.state = this.knight.state;
    debug.knight.alive = this.knight.alive;
    debug.knight.t = this.knight.t;
    debug.knight.windup = this.knight.windup;
    debug.boss.x = this.boss.x;
    debug.boss.z = this.boss.z;
    debug.boss.hp = this.boss.hp;
    debug.boss.yaw = this.boss.yaw;
    debug.boss.state = this.boss.state;
    debug.boss.alive = this.boss.alive;
    debug.boss.awakened = this.boss.awakened;
    debug.boss.t = this.boss.t;
    debug.boss.windup = this.boss.windup;
    debug.braziers = this.world.braziers.map((bowl) => ({ x: bowl.x, z: bowl.z, lit: bowl.lit }));
    debug.gateOpen = this.world.gateOpen;
  }

  private project(x: number, y: number, z: number): { x: number; y: number } {
    this.proj.set(x, y, z).project(this.camera.camera);
    return {
      x: (this.proj.x * 0.5 + 0.5) * window.innerWidth,
      y: (-this.proj.y * 0.5 + 0.5) * window.innerHeight,
    };
  }
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function mark(x: number, z: number, yaw: number, t: number, windup: number, range: number): Telegraph {
  return { x, z, yaw, progress: Math.max(0.08, Math.min(1, t / Math.max(0.05, windup))), range };
}

function pushApart(a: Mover, b: Mover, weightA: number): void {
  let dx = b.x - a.x;
  let dz = b.z - a.z;
  let dist = Math.hypot(dx, dz);
  const min = (a.radius + b.radius) * 0.92;
  if (dist >= min) return;
  if (dist < 1e-4) {
    dx = 0.02;
    dz = 0;
    dist = 0.02;
  }
  const push = (min - dist) / dist;
  a.x -= dx * push * weightA;
  a.z -= dz * push * weightA;
  b.x += dx * push * (1 - weightA);
  b.z += dz * push * (1 - weightA);
}

function placeBar(bar: { root: THREE.Group; fill: THREE.Mesh }, x: number, y: number, z: number, hp: number, max: number, show: boolean, camera: THREE.Camera): void {
  bar.root.visible = show;
  if (!show) return;
  bar.root.position.set(x, y, z);
  bar.root.lookAt(camera.position);
  bar.root.rotateY(Math.PI);
  const t = max <= 0 ? 0 : Math.max(0, hp) / max;
  bar.fill.scale.x = Math.max(0.001, t);
  const geo = bar.fill.geometry as THREE.PlaneGeometry;
  bar.fill.position.x = (t - 1) * (geo.parameters.width / 2);
}
