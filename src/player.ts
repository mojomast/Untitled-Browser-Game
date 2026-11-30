import * as THREE from 'three/webgpu';
import { color, float, mix, uniform, vec3 } from 'three/tsl';
import { PLAYER, WORLD } from './config';
import { moveCircle, type Blocker, type GateFlags } from './collision';
import type { Feel } from './feel';
import type { Input } from './input';
import { emptyStrike, type Strike } from './types';

interface Ghost {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicNodeMaterial;
  life: number;
  x: number;
  z: number;
  yaw: number;
}

/** Dash-strike is the proposal placeholder for the whole dodge + heavy hit. */
export class Player {
  x = WORLD.spawn.x;
  z = WORLD.spawn.z;
  hp = PLAYER.maxHp;
  alive = true;
  facingX = 0;
  facingZ = -1;
  state: 'idle' | 'attack' | 'dash' = 'idle';
  justActed: 'dash' | 'attack' | null = null;
  bonus = 0;
  dashMul = 1;
  iFrames = 0;
  hurtCd = 0;
  dashCd = 0;
  strike: Strike = emptyStrike();

  private stateT = 0;
  private vx = 0;
  private vz = 0;
  private flash = 0;
  private deadT = 0;
  private dashX = 0;
  private dashZ = -1;
  private dashOriginX = 0;
  private dashOriginZ = 0;
  private strikeSerial = 1;
  private ghostAcc = 0;
  private ghostI = 0;
  private readonly flashU = uniform(0);
  private readonly group = new THREE.Group();
  private readonly mat: THREE.MeshStandardNodeMaterial;
  private readonly slash: THREE.Mesh;
  private readonly ghosts: Ghost[] = [];

  constructor(scene: THREE.Scene) {
    this.mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.38, metalness: 0.28 });
    this.mat.transparent = true;
    this.mat.colorNode = mix(color('#f2d2a6'), color('#ffffff'), this.flashU);
    this.mat.emissiveNode = color('#ff8636').mul(float(0.65).add(this.flashU.mul(2.2)));
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.7, 5, 10), this.mat);
    body.position.y = 0.84;
    body.castShadow = true;
    this.group.add(body);

    const bladeMat = new THREE.MeshStandardNodeMaterial({ color: 0xffd2a4, roughness: 0.25, metalness: 0.6, emissive: new THREE.Color('#ff8a3c'), emissiveIntensity: 0.6 });
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.9), bladeMat);
    blade.position.set(0.32, 0.72, 0.28);
    blade.castShadow = true;
    this.group.add(blade);

    const slashGeo = new THREE.TorusGeometry(0.82, 0.045, 6, 16, Math.PI * 0.9);
    slashGeo.rotateX(Math.PI / 2);
    const slashMat = new THREE.MeshBasicNodeMaterial();
    slashMat.colorNode = vec3(1, 0.7, 0.3).mul(3.2);
    slashMat.transparent = true;
    slashMat.depthWrite = false;
    slashMat.blending = THREE.AdditiveBlending;
    slashMat.side = THREE.DoubleSide;
    this.slash = new THREE.Mesh(slashGeo, slashMat);
    this.slash.position.set(0, 0.7, 0.15);
    this.slash.visible = false;
    this.group.add(this.slash);

    scene.add(this.group);

    for (let i = 0; i < 5; i++) {
      const mat = new THREE.MeshBasicNodeMaterial();
      mat.colorNode = vec3(1, 0.5, 0.2);
      mat.transparent = true;
      mat.depthWrite = false;
      mat.opacity = 0;
      const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.7, 4, 8), mat);
      mesh.visible = false;
      scene.add(mesh);
      this.ghosts.push({ mesh, mat, life: 0, x: 0, z: 0, yaw: 0 });
    }
  }

  get dashReady(): boolean {
    return this.dashCd <= 0;
  }

  update(dt: number, input: Input, aimX: number, aimZ: number, gates: GateFlags, block: Blocker | null): void {
    this.justActed = null;
    if (!this.alive) return;
    this.iFrames = Math.max(0, this.iFrames - dt);
    this.hurtCd = Math.max(0, this.hurtCd - dt);
    this.dashCd = Math.max(0, this.dashCd - dt);
    this.flash = Math.max(0, this.flash - dt * 4);

    if (this.state !== 'dash') {
      const slid = moveCircle(this.x, this.z, this.vx * dt, this.vz * dt, PLAYER.radius, gates, block);
      this.x = slid.x;
      this.z = slid.z;
    }
    this.vx *= Math.exp(-8 * dt);
    this.vz *= Math.exp(-8 * dt);

    if (this.state === 'dash') this.tickDash(dt, gates, block);
    else this.tickMove(dt, input, aimX, aimZ, gates, block);

    if (this.state !== 'dash') {
      const dx = aimX - this.x;
      const dz = aimZ - this.z;
      if (dx * dx + dz * dz > 0.36) {
        const len = Math.hypot(dx, dz);
        this.facingX = dx / len;
        this.facingZ = dz / len;
      }
    }
  }

  applyHit(amount: number, fromX: number, fromZ: number, feel: Feel): boolean {
    if (!this.alive || this.iFrames > 0 || this.hurtCd > 0) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.hurtCd = PLAYER.hurtCooldown;
    this.iFrames = Math.max(this.iFrames, 0.12);
    const dx = this.x - fromX;
    const dz = this.z - fromZ;
    const len = Math.hypot(dx, dz) || 1;
    this.vx += (dx / len) * 7.5;
    this.vz += (dz / len) * 7.5;
    this.flash = 1;
    feel.addHitstop(0.055);
    feel.addTrauma(0.45);
    if (this.hp <= 0) this.alive = false;
    return true;
  }

  present(realDt: number): void {
    if (!this.alive) this.deadT += realDt;
    this.group.position.set(this.x, this.alive ? 0 : -this.deadT * 1.5, this.z);
    this.group.rotation.y = Math.atan2(this.facingX, this.facingZ);
    this.group.rotation.z = this.alive ? 0 : Math.min(1.2, this.deadT);
    this.flashU.value = this.flash;
    this.mat.opacity = this.iFrames > 0 ? 0.45 + 0.2 * Math.sin(performance.now() * 0.045) : 1;
    this.slash.visible = this.alive && this.state === 'attack' && this.strike.active;
    for (const g of this.ghosts) {
      g.life = Math.max(0, g.life - realDt * 3.1);
      g.mesh.visible = g.life > 0.05;
      g.mesh.position.set(g.x, 0.84, g.z);
      g.mesh.rotation.y = g.yaw;
      g.mat.opacity = g.life * 0.4;
    }
  }

  reset(): void {
    this.x = WORLD.spawn.x;
    this.z = WORLD.spawn.z;
    this.hp = PLAYER.maxHp;
    this.alive = true;
    this.facingX = 0;
    this.facingZ = -1;
    this.state = 'idle';
    this.stateT = 0;
    this.bonus = 0;
    this.dashMul = 1;
    this.iFrames = 0;
    this.hurtCd = 0;
    this.dashCd = 0;
    this.vx = 0;
    this.vz = 0;
    this.flash = 0;
    this.deadT = 0;
    this.strike = emptyStrike();
    for (const g of this.ghosts) g.life = 0;
  }

  private tickMove(dt: number, input: Input, _aimX: number, _aimZ: number, gates: GateFlags, block: Blocker | null): void {
    const axis = input.moveAxis();
    let mx = axis.x;
    let mz = -axis.y;
    const len = Math.hypot(mx, mz);
    if (len > 1) {
      mx /= len;
      mz /= len;
    }
    const speed = this.state === 'attack' ? PLAYER.speed * 0.38 : PLAYER.speed;
    const moved = moveCircle(this.x, this.z, mx * speed * dt, mz * speed * dt, PLAYER.radius, gates, block);
    this.x = moved.x;
    this.z = moved.z;

    if (this.state === 'idle') {
      this.strike.active = false;
      if (this.dashCd <= 0 && input.consumeDash()) this.startDash();
      else if (input.consumeAttack()) this.startAttack();
      return;
    }

    this.stateT += dt;
    const active = this.stateT >= PLAYER.meleeActiveStart && this.stateT <= PLAYER.meleeActiveEnd;
    this.strike.active = active;
    this.strike.ax = this.x + this.facingX * 0.35;
    this.strike.az = this.z + this.facingZ * 0.35;
    this.strike.bx = this.x + this.facingX * 1.7;
    this.strike.bz = this.z + this.facingZ * 1.7;
    if (this.stateT >= PLAYER.meleeCancel && this.dashCd <= 0 && input.consumeDash()) {
      this.startDash();
      return;
    }
    if (this.stateT >= PLAYER.meleeDuration) {
      this.strike.active = false;
      if (input.peekAttack()) {
        input.consumeAttack();
        this.startAttack();
      } else {
        this.state = 'idle';
      }
    }
  }

  private tickDash(dt: number, gates: GateFlags, block: Blocker | null): void {
    this.stateT += dt;
    const step = moveCircle(
      this.x,
      this.z,
      this.dashX * PLAYER.dashSpeed * dt,
      this.dashZ * PLAYER.dashSpeed * dt,
      PLAYER.radius,
      gates,
      block,
    );
    this.x = step.x;
    this.z = step.z;
    this.facingX = this.dashX;
    this.facingZ = this.dashZ;
    const active = this.stateT > 0.04 && this.stateT < 0.24;
    this.strike.active = active;
    this.strike.ax = this.dashOriginX;
    this.strike.az = this.dashOriginZ;
    this.strike.bx = this.x;
    this.strike.bz = this.z;
    this.ghostAcc += dt;
    if (this.ghostAcc > 0.032) {
      this.ghostAcc = 0;
      const g = this.ghosts[this.ghostI];
      g.x = this.x;
      g.z = this.z;
      g.yaw = Math.atan2(this.facingX, this.facingZ);
      g.life = 0.72;
      this.ghostI = (this.ghostI + 1) % this.ghosts.length;
    }
    if (this.stateT >= PLAYER.dashDuration) {
      this.state = 'idle';
      this.strike.active = false;
    }
  }

  private startDash(): void {
    this.state = 'dash';
    this.stateT = 0;
    this.iFrames = PLAYER.dashIFrames;
    this.dashCd = PLAYER.dashCooldown * this.dashMul;
    const len = Math.hypot(this.facingX, this.facingZ) || 1;
    this.dashX = this.facingX / len;
    this.dashZ = this.facingZ / len;
    this.dashOriginX = this.x;
    this.dashOriginZ = this.z;
    this.strikeSerial += 1;
    this.strike.id = this.strikeSerial;
    this.strike.damage = PLAYER.dashDamage + this.bonus;
    this.strike.radius = PLAYER.dashRadius;
    this.strike.active = false;
    this.justActed = 'dash';
  }

  private startAttack(): void {
    this.state = 'attack';
    this.stateT = 0;
    this.strikeSerial += 1;
    this.strike.id = this.strikeSerial;
    this.strike.damage = PLAYER.meleeDamage + this.bonus;
    this.strike.radius = PLAYER.meleeRadius;
    this.strike.active = false;
    this.justActed = 'attack';
  }
}
