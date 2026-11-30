import * as THREE from 'three/webgpu';
import {
  Continue,
  Fn,
  If,
  Loop,
  atan,
  color,
  cos,
  float,
  instanceIndex,
  instancedArray,
  int,
  length,
  mix,
  positionLocal,
  sin,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { HORDE_MAX, WORLD } from './config';
import type { Strike } from './types';

interface Slot {
  active: boolean;
  spawnEpoch: number;
  expectedHp: number;
  prevHp: number;
  confirmed: boolean;
  x: number;
  z: number;
  scale: number;
}

interface Pending {
  index: number;
  x: number;
  z: number;
  hp: number;
  scale: number;
  speed: number;
  homeX: number;
  homeZ: number;
  homeR: number;
}

export interface HordeEvent {
  x: number;
  z: number;
  killed: boolean;
}

/**
 * Imp swarm. The compute kernel is the authority for steering, separation,
 * lunges and strike hits. The CPU only queues spawns and reads health back.
 * Four vec4 buffers is the WebGL2 transform-feedback limit (SEPARATE_ATTRIBS).
 */
export class Horde {
  failed = false;

  private readonly pos;
  private readonly mot;
  private readonly stat;
  private readonly home;

  private readonly dtU = uniform(0);
  private readonly playerPos = uniform(new THREE.Vector3());
  private readonly strikeActive = uniform(0);
  private readonly strikeId = uniform(0);
  private readonly strikeA = uniform(new THREE.Vector2());
  private readonly strikeB = uniform(new THREE.Vector2());
  private readonly strikeRadius = uniform(1);
  private readonly strikeDamage = uniform(1);
  private readonly spawnId = uniform(0);
  private readonly spawnSlot = uniform(0);
  private readonly spawnX = uniform(0);
  private readonly spawnZ = uniform(0);
  private readonly spawnHp = uniform(0);
  private readonly spawnScale = uniform(1);
  private readonly spawnSpeed = uniform(3);
  private readonly spawnHomeX = uniform(0);
  private readonly spawnHomeZ = uniform(0);
  private readonly spawnHomeR = uniform(12);
  private readonly pillars = WORLD.pillars.map((p) => uniform(new THREE.Vector2(p.x, p.z)));

  private readonly updateKernel;
  readonly initKernel;

  private readonly slots: Slot[] = [];
  private pending: Pending | null = null;
  private spawnSerial = 0;
  private epoch = 0;
  private requesting = false;
  private needAnother = false;
  private snapshot: { epoch: number; pos: Float32Array; stat: Float32Array } | null = null;

  constructor(scene: THREE.Scene) {
    for (let i = 0; i < HORDE_MAX; i++) {
      this.slots.push({
        active: false,
        spawnEpoch: Infinity,
        expectedHp: 0,
        prevHp: 0,
        confirmed: false,
        x: 0,
        z: 0,
        scale: 1,
      });
    }

    this.pos = instancedArray(HORDE_MAX, 'vec4').setPBO(true);
    this.mot = instancedArray(HORDE_MAX, 'vec4').setPBO(true);
    this.stat = instancedArray(HORDE_MAX, 'vec4').setPBO(true);
    this.home = instancedArray(HORDE_MAX, 'vec4').setPBO(true);

    const dt = this.dtU;
    const player = this.playerPos;

    this.initKernel = Fn(() => {
      const i = instanceIndex;
      this.pos.element(i).assign(vec4(0, -1, 0, 0));
      this.mot.element(i).assign(vec4(0, 0, 0, 0));
      this.stat.element(i).assign(vec4(0, 0, 0, 0));
      this.home.element(i).assign(vec4(0, 0, 0, 0));
    })().compute(HORDE_MAX);

    this.updateKernel = Fn(() => {
      const p = this.pos.element(instanceIndex);
      const m = this.mot.element(instanceIndex);
      const s = this.stat.element(instanceIndex);
      const h = this.home.element(instanceIndex);

      const px = p.x.toVar();
      const lastStrike = p.y.toVar();
      const pz = p.z.toVar();
      const scale = p.w.toVar();
      const vx = m.x.toVar();
      const vz = m.y.toVar();
      const yaw = m.z.toVar();
      const speed = m.w.toVar();
      const hp = s.x.toVar();
      const state = s.y.toVar();
      const timer = s.z.toVar();
      const flash = s.w.toVar();
      const cd = h.x.toVar();
      const homeX = h.y.toVar();
      const homeZ = h.z.toVar();
      const seen = h.w.toVar();
      const homeR = homeZ.lessThan(-8).select(float(WORLD.bossHomeR), float(WORLD.arenaHomeR));

      If(
        this.spawnId.greaterThan(0).and(float(instanceIndex).equal(this.spawnSlot)).and(seen.lessThan(this.spawnId)),
        () => {
          px.assign(this.spawnX);
          pz.assign(this.spawnZ);
          scale.assign(this.spawnScale);
          vx.assign(0);
          vz.assign(0);
          yaw.assign(0);
          speed.assign(this.spawnSpeed);
          hp.assign(this.spawnHp);
          state.assign(1);
          timer.assign(0);
          flash.assign(0);
          cd.assign(0.35);
          homeX.assign(this.spawnHomeX);
          homeZ.assign(this.spawnHomeZ);
          lastStrike.assign(-1);
          seen.assign(this.spawnId);
        },
      );

      If(hp.greaterThan(0.4), () => {
        If(this.strikeActive.greaterThan(0.5).and(lastStrike.notEqual(this.strikeId)), () => {
          const abx = this.strikeB.x.sub(this.strikeA.x);
          const abz = this.strikeB.y.sub(this.strikeA.y);
          const apx = px.sub(this.strikeA.x);
          const apz = pz.sub(this.strikeA.y);
          const ab2 = abx.mul(abx).add(abz.mul(abz)).max(0.0001);
          const t = apx.mul(abx).add(apz.mul(abz)).div(ab2).max(0).min(1);
          const cx = this.strikeA.x.add(abx.mul(t));
          const cz = this.strikeA.y.add(abz.mul(t));
          const distHit = length(vec2(px.sub(cx), pz.sub(cz)));
          If(distHit.lessThan(this.strikeRadius.add(scale.mul(0.36))), () => {
            hp.subAssign(this.strikeDamage);
            flash.assign(1);
            lastStrike.assign(this.strikeId);
            const ax = px.sub(player.x);
            const az = pz.sub(player.z);
            const ad = length(vec2(ax, az)).max(0.2);
            vx.assign(ax.div(ad).mul(11));
            vz.assign(az.div(ad).mul(11));
            state.assign(5);
            timer.assign(0.26);
            If(hp.lessThanEqual(0.4), () => {
              hp.assign(0);
              state.assign(0);
              vx.assign(0);
              vz.assign(0);
            });
          });
        });

        If(hp.greaterThan(0.4), () => {
          cd.subAssign(dt);
          flash.assign(flash.sub(dt.mul(3.5)).max(0));
          const toX = player.x.sub(px);
          const toZ = player.z.sub(pz);
          const dist = length(vec2(toX, toZ)).max(0.001);
          const ndx = toX.div(dist);
          const ndz = toZ.div(dist);

          If(state.equal(1), () => {
            const sepX = float(0).toVar();
            const sepZ = float(0).toVar();
            Loop({ start: 0, end: HORDE_MAX, type: 'int' }, ({ i }) => {
              If(i.equal(int(instanceIndex)), () => {
                Continue();
              });
              const other = this.pos.element(i);
              const otherHp = this.stat.element(i).x;
              If(otherHp.lessThan(0.5), () => {
                Continue();
              });
              const dx = px.sub(other.x);
              const dz = pz.sub(other.z);
              const d = length(vec2(dx, dz));
              If(d.greaterThan(0.001).and(d.lessThan(1.35)), () => {
                sepX.addAssign(dx.div(d));
                sepZ.addAssign(dz.div(d));
              });
            });
            const steerX = ndx.mul(speed).add(sepX.mul(1.7));
            const steerZ = ndz.mul(speed).add(sepZ.mul(1.7));
            const blend = dt.mul(3.4).min(1);
            vx.assign(vx.add(steerX.sub(vx).mul(blend)));
            vz.assign(vz.add(steerZ.sub(vz).mul(blend)));
            If(dist.lessThan(1.9).and(cd.lessThanEqual(0)), () => {
              state.assign(2);
              timer.assign(0.5);
              vx.assign(0);
              vz.assign(0);
            });
          }).ElseIf(state.equal(2), () => {
            vx.mulAssign(float(1).sub(dt.mul(10)).max(0));
            vz.mulAssign(float(1).sub(dt.mul(10)).max(0));
            timer.subAssign(dt);
            If(timer.lessThanEqual(0), () => {
              state.assign(3);
              timer.assign(0.24);
              vx.assign(ndx.mul(11.5));
              vz.assign(ndz.mul(11.5));
            });
          }).ElseIf(state.equal(3), () => {
            timer.subAssign(dt);
            If(timer.lessThanEqual(0), () => {
              state.assign(4);
              timer.assign(0.36);
              cd.assign(0.62);
            });
          }).ElseIf(state.equal(4), () => {
            vx.mulAssign(0.9);
            vz.mulAssign(0.9);
            timer.subAssign(dt);
            If(timer.lessThanEqual(0), () => {
              state.assign(1);
            });
          }).ElseIf(state.equal(5), () => {
            vx.mulAssign(float(1).sub(dt.mul(2.2)).max(0));
            vz.mulAssign(float(1).sub(dt.mul(2.2)).max(0));
            timer.subAssign(dt);
            If(timer.lessThanEqual(0), () => {
              state.assign(1);
              cd.assign(0.4);
            });
          });

          px.addAssign(vx.mul(dt));
          pz.addAssign(vz.mul(dt));

          for (const pillar of this.pillars) {
            const dxp = px.sub(pillar.x);
            const dzp = pz.sub(pillar.y);
            const dp = length(vec2(dxp, dzp)).max(0.0001);
            If(dp.lessThan(1.28), () => {
              const push = float(1.28).div(dp);
              px.assign(pillar.x.add(dxp.mul(push)));
              pz.assign(pillar.y.add(dzp.mul(push)));
            });
          }

          const hx = px.sub(homeX);
          const hz = pz.sub(homeZ);
          const hd = length(vec2(hx, hz)).max(0.001);
          If(hd.greaterThan(homeR), () => {
            const sc = homeR.div(hd);
            px.assign(homeX.add(hx.mul(sc)));
            pz.assign(homeZ.add(hz.mul(sc)));
          });

          If(length(vec2(vx, vz)).greaterThan(0.45), () => {
            yaw.assign(atan(vx, vz));
          }).Else(() => {
            yaw.assign(atan(toX, toZ));
          });

          const distNow = length(vec2(player.x.sub(px), player.z.sub(pz)));
          const hitR = float(0.72).add(scale.mul(0.28));
          If(state.equal(3).and(distNow.lessThan(hitR)), () => {
            flash.assign(2);
          });
        });
      }).Else(() => {
        vx.assign(0);
        vz.assign(0);
      });

      p.assign(vec4(px, lastStrike, pz, scale));
      m.assign(vec4(vx, vz, yaw, speed));
      s.assign(vec4(hp, state, timer, flash));
      h.assign(vec4(cd, homeX, homeZ, seen));
    })().compute(HORDE_MAX);

    this.buildMeshes(scene);
  }

  private buildMeshes(scene: THREE.Scene): void {
    const posA = this.pos.element(instanceIndex);
    const motA = this.mot.element(instanceIndex);
    const statA = this.stat.element(instanceIndex);
    const alive = statA.x.greaterThan(0.45);
    const scl = alive.select(posA.w, float(0));
    const flash = statA.w.saturate();
    const telegraph = statA.y.equal(2);
    const widen = telegraph.select(float(1.3), float(1));
    const squash = telegraph.select(float(0.7), float(1));
    const local = vec3(
      positionLocal.x.mul(scl).mul(widen),
      positionLocal.y.mul(scl).mul(squash),
      positionLocal.z.mul(scl).mul(widen),
    );
    const y = local.y.add(scl.mul(0.52));
    const yaw = motA.z;
    const c = cos(yaw);
    const sn = sin(yaw);
    const rx = local.x.mul(c).add(local.z.mul(sn));
    const rz = local.x.mul(sn).negate().add(local.z.mul(c));

    const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.52, metalness: 0.14 });
    mat.positionNode = vec3(rx.add(posA.x), y, rz.add(posA.z));
    mat.colorNode = mix(color('#8a1c28'), color('#ffe8dc'), flash);
    mat.emissiveNode = color('#ff3814').mul(float(0.65).add(flash.mul(1.1)).add(telegraph.select(0.45, 0)));

    const mesh = new THREE.InstancedMesh(new THREE.ConeGeometry(0.4, 1.05, 6), mat, HORDE_MAX);
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    scene.add(mesh);

    const ringGeo = new THREE.RingGeometry(0.7, 1, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicNodeMaterial();
    ringMat.transparent = true;
    ringMat.depthWrite = false;
    ringMat.blending = THREE.AdditiveBlending;
    const show = telegraph.and(alive);
    ringMat.positionNode = vec3(
      positionLocal.x.mul(show.select(1.45, 0)),
      float(0.05),
      positionLocal.z.mul(show.select(1.45, 0)),
    ).add(vec3(posA.x, 0, posA.z));
    ringMat.colorNode = vec3(1, 0.28, 0.12).mul(1.4);
    ringMat.opacityNode = show.select(0.9, 0);
    const rings = new THREE.InstancedMesh(ringGeo, ringMat, HORDE_MAX);
    rings.frustumCulled = false;
    scene.add(rings);
  }

  trySpawn(opts: Omit<Pending, 'index'>): boolean {
    if (this.pending || this.failed) return false;
    const index = this.slots.findIndex((s) => !s.active);
    if (index < 0) return false;
    const slot = this.slots[index];
    slot.active = true;
    slot.spawnEpoch = Infinity;
    slot.expectedHp = opts.hp;
    slot.prevHp = opts.hp;
    slot.confirmed = false;
    slot.x = opts.x;
    slot.z = opts.z;
    slot.scale = opts.scale;
    this.pending = { index, ...opts };
    return true;
  }

  prepare(dt: number, px: number, pz: number, strike: Strike): void {
    this.dtU.value = dt;
    this.playerPos.value.set(px, 0, pz);
    this.strikeActive.value = strike.active ? 1 : 0;
    this.strikeId.value = strike.id;
    this.strikeA.value.set(strike.ax, strike.az);
    this.strikeB.value.set(strike.bx, strike.bz);
    this.strikeRadius.value = strike.radius;
    this.strikeDamage.value = strike.damage;
    if (!this.pending) return;
    const s = this.pending;
    this.spawnSerial += 1;
    this.spawnId.value = this.spawnSerial;
    this.spawnSlot.value = s.index;
    this.spawnX.value = s.x;
    this.spawnZ.value = s.z;
    this.spawnHp.value = s.hp;
    this.spawnScale.value = s.scale;
    this.spawnSpeed.value = s.speed;
    this.spawnHomeX.value = s.homeX;
    this.spawnHomeZ.value = s.homeZ;
    this.spawnHomeR.value = s.homeR;
  }

  compute(renderer: THREE.WebGPURenderer): void {
    if (this.failed) return;
    try {
      renderer.compute(this.updateKernel);
    } catch {
      this.failed = true;
      return;
    }
    this.epoch += 1;
    if (this.pending) {
      this.slots[this.pending.index].spawnEpoch = this.epoch;
      this.pending = null;
    }
    this.requestRead(renderer);
  }

  reset(renderer: THREE.WebGPURenderer): void {
    this.spawnId.value = 0;
    this.pending = null;
    this.snapshot = null;
    for (const slot of this.slots) slot.active = false;
    try {
      renderer.compute(this.initKernel);
    } catch {
      this.failed = true;
    }
  }

  activeCount(): number {
    let n = 0;
    for (const slot of this.slots) if (slot.active) n += 1;
    return n;
  }

  consume(px: number, pz: number): { playerHit: boolean; events: HordeEvent[] } {
    const snap = this.snapshot;
    this.snapshot = null;
    const events: HordeEvent[] = [];
    let playerHit = false;
    if (!snap) return { playerHit, events };
    for (let i = 0; i < HORDE_MAX; i++) {
      const slot = this.slots[i];
      if (!slot.active || snap.epoch < slot.spawnEpoch) continue;
      const hp = snap.stat[i * 4];
      const state = snap.stat[i * 4 + 1];
      const flash = snap.stat[i * 4 + 3];
      const x = snap.pos[i * 4];
      const z = snap.pos[i * 4 + 2];
      const scale = snap.pos[i * 4 + 3];
      if (Number.isFinite(x) && Number.isFinite(z)) {
        slot.x = x;
        slot.z = z;
      }
      const lunging = state > 2.5 && state < 3.5;
      const reach = 0.78 + scale * 0.3;
      if (lunging && (flash > 1.35 || Math.hypot(px - x, pz - z) < reach)) playerHit = true;
      if (hp <= 0.4) {
        events.push({ x: slot.x, z: slot.z, killed: true });
        slot.active = false;
      } else {
        const before = slot.confirmed ? slot.prevHp : slot.expectedHp;
        if (hp + 0.2 < before) events.push({ x: slot.x, z: slot.z, killed: false });
        slot.confirmed = true;
        slot.prevHp = hp;
      }
    }
    return { playerHit, events };
  }

  syncLights(
    setImp: (i: number, x: number, y: number, z: number, on: boolean, score: number, scale: number) => void,
    playerX: number,
    playerZ: number,
  ): void {
    for (let i = 0; i < HORDE_MAX; i++) {
      const slot = this.slots[i];
      const dx = slot.x - playerX;
      const dz = slot.z - playerZ;
      const score = 30 - Math.hypot(dx, dz) * 0.2;
      setImp(i, slot.x, 0.75, slot.z, slot.active, score, slot.scale);
    }
  }

  private requestRead(renderer: THREE.WebGPURenderer): void {
    if (this.requesting) {
      this.needAnother = true;
      return;
    }
    this.requesting = true;
    const epoch = this.epoch;
    void Promise.all([
      renderer.getArrayBufferAsync(this.pos.value),
      renderer.getArrayBufferAsync(this.stat.value),
    ]).then(([pos, stat]) => {
      if (!this.snapshot || epoch >= this.snapshot.epoch) {
        this.snapshot = {
          epoch,
          pos: new Float32Array(pos),
          stat: new Float32Array(stat),
        };
      }
      this.requesting = false;
      if (this.needAnother) {
        this.needAnother = false;
        this.requestRead(renderer);
      }
    }).catch(() => {
      this.requesting = false;
      this.readFailed = true;
    });
  }

  readFailed = false;
}
