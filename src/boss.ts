import * as THREE from 'three/webgpu';
import { color, float, mix, uniform } from 'three/tsl';
import { BOSS, PLAYER, WORLD } from './config';
import { distPointToSegment } from './math';
import type { AudioBus } from './audio';
import type { Feel } from './feel';
import type { Horde } from './horde';
import type { LightField } from './lights';
import type { Particles } from './particles';
import type { Player } from './player';

interface Ring {
  delay: number;
  r: number;
  alive: boolean;
  mesh: THREE.Mesh;
}

/**
 * Proposal placeholder mini-boss. Slams, then three expanding ring shockwaves.
 * The name is not a spec decision.
 */
export class Boss {
  x = WORLD.boss.x;
  z = WORLD.boss.z;
  hp = BOSS.maxHp;
  active = false;
  defeated = false;
  state: 'idle' | 'approach' | 'telegraph' | 'recover' = 'idle';

  private timer = 0;
  private summon = 3;
  private toSummon = 0;
  private flash = 0;
  private vx = 0;
  private vz = 0;
  private lastStrike = 0;
  private slamX = WORLD.boss.x;
  private slamZ = WORLD.boss.z;
  private readonly flashU = uniform(0);
  private readonly group = new THREE.Group();
  private readonly body: THREE.Mesh;
  private readonly telegraph: THREE.Mesh;
  private readonly rings: Ring[] = [];

  constructor(scene: THREE.Scene) {
    const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.4, metalness: 0.24 });
    mat.colorNode = mix(color('#2c1218'), color('#fff4ea'), this.flashU);
    mat.emissiveNode = color('#ff6a2e').mul(float(0.9).add(this.flashU.mul(2.6)));
    this.body = new THREE.Mesh(new THREE.CapsuleGeometry(0.95, 1.3, 6, 12), mat);
    this.body.position.y = 1.45;
    this.body.castShadow = true;
    this.group.add(this.body);
    const hornMat = new THREE.MeshStandardNodeMaterial({ color: 0x1a0c10, roughness: 0.5, emissive: new THREE.Color('#ff4a1a'), emissiveIntensity: 0.5 });
    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.7, 5), hornMat);
      horn.position.set(side * 0.45, 2.35, 0);
      horn.rotation.z = side * -0.4;
      this.group.add(horn);
    }
    scene.add(this.group);

    const telMat = new THREE.MeshBasicNodeMaterial();
    telMat.colorNode = color('#ff2a18').mul(1.8);
    telMat.transparent = true;
    telMat.opacity = 0.45;
    telMat.depthWrite = false;
    telMat.blending = THREE.AdditiveBlending;
    this.telegraph = new THREE.Mesh(new THREE.CircleGeometry(1, 32), telMat);
    this.telegraph.rotation.x = -Math.PI / 2;
    this.telegraph.visible = false;
    scene.add(this.telegraph);

    const ringGeo = new THREE.RingGeometry(0.8, 1, 48);
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 3; i++) {
      const ringMat = new THREE.MeshBasicNodeMaterial();
      ringMat.colorNode = color('#ffb070').mul(3);
      ringMat.transparent = true;
      ringMat.depthWrite = false;
      ringMat.blending = THREE.AdditiveBlending;
      ringMat.side = THREE.DoubleSide;
      const mesh = new THREE.Mesh(ringGeo, ringMat);
      mesh.visible = false;
      scene.add(mesh);
      this.rings.push({ delay: 0, r: 0.6, alive: false, mesh });
    }
  }

  activate(): void {
    if (this.defeated) return;
    this.active = true;
    this.state = 'approach';
    this.timer = 0.6;
  }

  update(
    dt: number,
    player: Player,
    horde: Horde,
    feel: Feel,
    audio: AudioBus,
    particles: Particles,
    lights: LightField,
  ): 'down' | null {
    this.flash = Math.max(0, this.flash - dt * 3.2);
    this.present(performance.now() / 1000);

    if (this.defeated) {
      this.clearRings(lights);
      return null;
    }

    if (player.strike.active && player.strike.id !== this.lastStrike && this.active) {
      const d = distPointToSegment(this.x, this.z, player.strike.ax, player.strike.az, player.strike.bx, player.strike.bz);
      if (d < BOSS.radius + player.strike.radius * 0.55) {
        this.lastStrike = player.strike.id;
        this.hp -= player.strike.damage;
        this.flash = 1;
        const dx = this.x - player.x;
        const dz = this.z - player.z;
        const len = Math.hypot(dx, dz) || 1;
        this.vx += (dx / len) * 2.4;
        this.vz += (dz / len) * 2.4;
        feel.addHitstop(player.strike.damage >= 2 ? 0.1 : 0.06);
        feel.addTrauma(0.22);
        audio.hit();
        particles.burst(this.x, 1.4, this.z, 28, 7);
        if (this.hp <= 0) {
          this.hp = 0;
          this.defeated = true;
          this.active = false;
          particles.burst(this.x, 1.5, this.z, 90, 11);
          feel.addTrauma(0.75);
          feel.addHitstop(0.14);
          audio.roar();
          this.clearRings(lights);
          return 'down';
        }
      }
    }

    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.vx *= Math.exp(-6 * dt);
    this.vz *= Math.exp(-6 * dt);
    this.clampHome();

    if (this.active && player.alive) {
      const dist = Math.hypot(player.x - this.x, player.z - this.z);
      if (dist < BOSS.radius + PLAYER.radius + 0.05 && player.applyHit(1, this.x, this.z, feel)) audio.hurt();
      this.stepAi(dt, player, dist, feel, audio);
      if (this.toSummon > 0) {
        const spot = spawnNear(this.x, this.z, player.x, player.z);
        const ok = horde.trySpawn({
          x: spot.x,
          z: spot.z,
          hp: 2,
          scale: 1,
          speed: 3.4,
          homeX: WORLD.boss.x,
          homeZ: WORLD.boss.z,
          homeR: WORLD.bossHomeR,
        });
        if (ok) this.toSummon -= 1;
      } else {
        this.summon -= dt;
        if (this.summon <= 0 && horde.activeCount() < 8) {
          this.summon = BOSS.summonEvery;
          this.toSummon = 4;
        }
      }
    }

    this.stepRings(dt, player, feel, audio, lights);
    this.present(performance.now() / 1000);
    return null;
  }

  syncLight(lights: LightField): void {
    lights.setBoss(this.x, this.z, this.hp > 0);
  }

  reset(): void {
    this.x = WORLD.boss.x;
    this.z = WORLD.boss.z;
    this.hp = BOSS.maxHp;
    this.active = false;
    this.defeated = false;
    this.state = 'idle';
    this.timer = 0;
    this.summon = 3;
    this.toSummon = 0;
    this.flash = 0;
    this.vx = 0;
    this.vz = 0;
    this.lastStrike = 0;
    for (const ring of this.rings) {
      ring.alive = false;
      ring.mesh.visible = false;
    }
    this.group.visible = true;
  }

  private stepAi(dt: number, player: Player, dist: number, feel: Feel, audio: AudioBus): void {
    if (this.state === 'approach') {
      if (dist > 3.1) {
        this.x += ((player.x - this.x) / dist) * BOSS.speed * dt;
        this.z += ((player.z - this.z) / dist) * BOSS.speed * dt;
        this.clampHome();
      }
      this.timer -= dt;
      if (this.timer <= 0) {
        this.state = 'telegraph';
        this.timer = BOSS.telegraph;
      }
    } else if (this.state === 'telegraph') {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.slamX = this.x;
        this.slamZ = this.z;
        for (let i = 0; i < this.rings.length; i++) {
          this.rings[i].alive = true;
          this.rings[i].delay = i * 0.16;
          this.rings[i].r = 0.65;
          this.rings[i].mesh.visible = false;
        }
        feel.addTrauma(0.62);
        feel.addHitstop(0.09);
        audio.slam();
        this.state = 'recover';
        this.timer = BOSS.recover;
      }
    } else if (this.state === 'recover') {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.state = 'approach';
        this.timer = 0.55 + Math.random() * 0.35;
      }
    }
  }

  private stepRings(dt: number, player: Player, feel: Feel, audio: AudioBus, lights: LightField): void {
    for (let i = 0; i < this.rings.length; i++) {
      const ring = this.rings[i];
      if (!ring.alive) {
        for (let k = 0; k < 4; k++) lights.setRing(i * 4 + k, 0, -2, 0, false);
        ring.mesh.visible = false;
        continue;
      }
      if (ring.delay > 0) {
        ring.delay -= dt;
        continue;
      }
      ring.r += BOSS.ringSpeed * dt;
      ring.mesh.visible = true;
      ring.mesh.position.set(this.slamX, 0.08, this.slamZ);
      ring.mesh.scale.setScalar(Math.max(0.2, ring.r));
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + ring.r * 0.35;
        lights.setRing(
          i * 4 + k,
          this.slamX + Math.cos(a) * ring.r * 0.92,
          0.55,
          this.slamZ + Math.sin(a) * ring.r * 0.92,
          true,
        );
      }
      const d = Math.hypot(player.x - this.slamX, player.z - this.slamZ);
      if (d >= ring.r * 0.78 && d <= ring.r * 1.05 && player.applyHit(1, this.slamX, this.slamZ, feel)) audio.hurt();
      if (ring.r > BOSS.ringMax) ring.alive = false;
    }
  }

  private clearRings(lights: LightField): void {
    for (let i = 0; i < this.rings.length; i++) {
      this.rings[i].alive = false;
      this.rings[i].mesh.visible = false;
      for (let k = 0; k < 4; k++) lights.setRing(i * 4 + k, 0, -2, 0, false);
    }
  }

  private clampHome(): void {
    const dx = this.x - WORLD.boss.x;
    const dz = this.z - WORLD.boss.z;
    const d = Math.hypot(dx, dz);
    const max = WORLD.bossHomeR;
    if (d > max) {
      this.x = WORLD.boss.x + (dx / d) * max;
      this.z = WORLD.boss.z + (dz / d) * max;
    }
  }

  private present(time: number): void {
    this.flashU.value = this.flash;
    const squash = this.state === 'telegraph' ? 0.72 : 1;
    this.body.scale.set(1.12, squash, 1.12);
    this.group.visible = !this.defeated;
    this.group.position.set(this.x, this.active ? 0 : Math.sin(time * 1.4) * 0.06, this.z);
    this.telegraph.visible = this.state === 'telegraph';
    if (this.state === 'telegraph') {
      const k = 1 - this.timer / BOSS.telegraph;
      this.telegraph.position.set(this.x, 0.05, this.z);
      this.telegraph.scale.setScalar(0.6 + k * 2.8);
      (this.telegraph.material as THREE.MeshBasicNodeMaterial).opacity = 0.25 + k * 0.45;
    }
  }
}

function spawnNear(x: number, z: number, px: number, pz: number): { x: number; z: number } {
  for (let i = 0; i < 6; i++) {
    const a = Math.random() * Math.PI * 2;
    const rad = 3.5 + Math.random() * 2.5;
    const sx = x + Math.cos(a) * rad;
    const sz = z + Math.sin(a) * rad;
    if (Math.hypot(sx - px, sz - pz) > 3) return { x: sx, z: sz };
  }
  return { x: x + 4, z };
}
