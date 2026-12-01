import {
  AdditiveBlending,
  Color,
  type ComputeNode,
  InstancedBufferAttribute,
  Mesh,
  PlaneGeometry,
  SpriteNodeMaterial,
  StorageInstancedBufferAttribute,
  Vector3,
  type Scene,
  type WebGPURenderer,
} from 'three/webgpu';
import {
  Fn,
  If,
  attribute,
  cos,
  float,
  hash,
  instanceIndex,
  mix,
  sin,
  smoothstep,
  storage,
  time,
  uniform,
  uv,
  vec4,
} from 'three/tsl';
import type { QualityTier } from './core/types.ts';

export type ParticleKind = 'ember' | 'dust' | 'spark' | 'loot' | 'ice' | 'heal';
export type { QualityTier } from './core/types.ts';

const TIER_AMBIENT: Record<QualityTier, number> = {
  low: 140,
  medium: 320,
  high: 560,
  ultra: 900,
};

const MAX_AMBIENT = 900;
const MAX_BURST = 480;

type EmitterPoint = { x: number; y: number; z: number; kind: 'ember' | 'dust' };

/**
 * Dual-path HD-2D Particle System:
 *
 * 1. Ambient atmospheric layer (torch/lava embers + floating sunlit dust motes):
 *    - On WebGPU (`isWebGPUBackend === true`), runs a genuine WGSL compute shader
 *      via `StorageInstancedBufferAttribute` + `storage()` + `Fn(...).compute(count)`
 *      dispatched every frame with `renderer.compute()`.
 *    - On WebGL2 fallback, updates the exact same instanced quad shader using a
 *      zero-allocation Float32Array CPU simulation loop.
 *
 * 2. Combat & loot burst layer (hit sparks, crit fountains, elemental bursts, loot glints):
 *    - Ring-buffered instanced billboard quads with additive HDR emissive output
 *      so sparks & embers bloom warmly in `RenderPipeline`.
 */
export class ParticleSystem {
  readonly isCompute: boolean;
  private renderer: WebGPURenderer;
  private activeAmbient = TIER_AMBIENT.high;
  private emitters: EmitterPoint[] = [];
  private roomBounds = { minX: -11, maxX: 11, minZ: -11, maxZ: 11 };

  // Ambient WebGPU compute path
  private ambientMesh: Mesh;
  private ambientPosAttr: StorageInstancedBufferAttribute | InstancedBufferAttribute;
  private ambientVelAttr: StorageInstancedBufferAttribute | InstancedBufferAttribute;
  private ambientColAttr: StorageInstancedBufferAttribute | InstancedBufferAttribute;
  private computeUpdate: ComputeNode | null = null;
  private uDt = uniform(0.016);
  private uBoundsMin = uniform(new Vector3(-11, 0, -11));
  private uBoundsMax = uniform(new Vector3(11, 5.5, 11));
  private uActiveCount = uniform(MAX_AMBIENT);

  // Burst instanced path (works identically on WebGPU and WebGL2)
  private burstMesh: Mesh;
  private burstPos: Float32Array;
  private burstVel: Float32Array;
  private burstCol: Float32Array;
  private burstPosAttr: InstancedBufferAttribute;
  private burstColAttr: InstancedBufferAttribute;
  private burstCursor = 0;

  constructor(renderer: WebGPURenderer, scene: Scene, isWebGPU: boolean) {
    this.renderer = renderer;
    this.isCompute = isWebGPU;

    // --- 1. Ambient particle buffers ---
    const posData = new Float32Array(MAX_AMBIENT * 4);
    const velData = new Float32Array(MAX_AMBIENT * 4);
    const colData = new Float32Array(MAX_AMBIENT * 4);
    this.seedAmbientArrays(posData, velData, colData);

    const ambGeo = new PlaneGeometry(1, 1);
    const ambMat = new SpriteNodeMaterial();
    ambMat.transparent = true;
    ambMat.depthWrite = false;
    ambMat.blending = AdditiveBlending;

    const radial = float(1).sub(uv().sub(0.5).length().mul(2)).clamp(0, 1);
    const softDisc = smoothstep(0, 0.85, radial);

    if (isWebGPU) {
      const sPos = new StorageInstancedBufferAttribute(posData, 4);
      const sVel = new StorageInstancedBufferAttribute(velData, 4);
      const sCol = new StorageInstancedBufferAttribute(colData, 4);
      this.ambientPosAttr = sPos;
      this.ambientVelAttr = sVel;
      this.ambientColAttr = sCol;

      const posBuf = storage(sPos, 'vec4', MAX_AMBIENT);
      const velBuf = storage(sVel, 'vec4', MAX_AMBIENT);
      const colBuf = storage(sCol, 'vec4', MAX_AMBIENT);

      const uDt = this.uDt;
      const uMin = this.uBoundsMin;
      const uMax = this.uBoundsMax;
      const uActive = this.uActiveCount;

      this.computeUpdate = Fn(() => {
        const idx = instanceIndex;
        const p = posBuf.element(idx).toVar();
        const v = velBuf.element(idx).toVar();
        const c = colBuf.element(idx).toVar();

        If(float(idx).greaterThanEqual(uActive), () => {
          p.w.assign(0);
          posBuf.element(idx).assign(p);
        }).Else(() => {
          const isEmber = v.w.greaterThan(0.5);
          const sway = sin(time.mul(1.8).add(float(idx).mul(0.37))).mul(0.28);
          const swayZ = cos(time.mul(1.4).add(float(idx).mul(0.53))).mul(0.28);

          p.x.addAssign(v.x.add(sway).mul(uDt));
          p.y.addAssign(v.y.mul(uDt));
          p.z.addAssign(v.z.add(swayZ).mul(uDt));
          p.w.subAssign(uDt.mul(mix(float(0.14), float(0.42), v.w)));

          // Respawn when expired or out of vertical ceiling
          If(p.w.lessThanEqual(0).or(p.y.greaterThan(uMax.y)), () => {
            const r1 = hash(float(idx).add(time.mul(13.7)));
            const r2 = hash(float(idx).mul(1.73).add(time.mul(7.3)));
            const r3 = hash(float(idx).mul(2.31).add(time.mul(19.1)));
            p.x.assign(mix(uMin.x, uMax.x, r1));
            p.z.assign(mix(uMin.z, uMax.z, r2));
            If(isEmber, () => {
              p.y.assign(float(0.25).add(r3.mul(1.4)));
              p.w.assign(float(0.6).add(r1.mul(0.4)));
            }).Else(() => {
              p.y.assign(float(0.4).add(r3.mul(3.8)));
              p.w.assign(float(0.55).add(r2.mul(0.45)));
            });
          });

          posBuf.element(idx).assign(p);
          // Slight twinkle in alpha/size channel
          c.w.assign(mix(float(0.085), float(0.11), v.w));
          colBuf.element(idx).assign(c);
        });
      })().compute(MAX_AMBIENT);

      const pNode = posBuf.toAttribute();
      const cNode = colBuf.toAttribute();
      const fade = smoothstep(0, 0.2, pNode.w).mul(smoothstep(1.0, 0.72, pNode.w));
      ambMat.positionNode = pNode.xyz;
      ambMat.scaleNode = cNode.w.mul(float(0.65).add(fade.mul(0.55)));
      ambMat.colorNode = vec4(cNode.rgb.mul(1.75), softDisc.mul(fade).mul(0.85));
    } else {
      const aPos = new InstancedBufferAttribute(posData, 4);
      const aVel = new InstancedBufferAttribute(velData, 4);
      const aCol = new InstancedBufferAttribute(colData, 4);
      this.ambientPosAttr = aPos;
      this.ambientVelAttr = aVel;
      this.ambientColAttr = aCol;
      ambGeo.setAttribute('aPos', aPos);
      ambGeo.setAttribute('aCol', aCol);

      const pNode = attribute('aPos', 'vec4');
      const cNode = attribute('aCol', 'vec4');
      const fade = smoothstep(0, 0.2, pNode.w).mul(smoothstep(1.0, 0.72, pNode.w));
      ambMat.positionNode = pNode.xyz;
      ambMat.scaleNode = cNode.w.mul(float(0.65).add(fade.mul(0.55)));
      ambMat.colorNode = vec4(cNode.rgb.mul(1.75), softDisc.mul(fade).mul(0.85));
    }

    this.ambientMesh = new Mesh(ambGeo, ambMat);
    (this.ambientMesh as unknown as { count: number }).count = MAX_AMBIENT;
    this.ambientMesh.frustumCulled = false;
    this.ambientMesh.renderOrder = 5;
    scene.add(this.ambientMesh);

    // --- 2. Burst instanced particle layer ---
    this.burstPos = new Float32Array(MAX_BURST * 4);
    this.burstVel = new Float32Array(MAX_BURST * 4);
    this.burstCol = new Float32Array(MAX_BURST * 4);
    for (let i = 0; i < MAX_BURST; i++) {
      this.burstPos[i * 4 + 1] = -999;
      this.burstPos[i * 4 + 3] = 0;
    }
    this.burstPosAttr = new InstancedBufferAttribute(this.burstPos, 4);
    this.burstColAttr = new InstancedBufferAttribute(this.burstCol, 4);

    const bGeo = new PlaneGeometry(1, 1);
    bGeo.setAttribute('bPos', this.burstPosAttr);
    bGeo.setAttribute('bCol', this.burstColAttr);

    const bMat = new SpriteNodeMaterial();
    bMat.transparent = true;
    bMat.depthWrite = false;
    bMat.blending = AdditiveBlending;

    const bPosNode = attribute('bPos', 'vec4');
    const bColNode = attribute('bCol', 'vec4');
    const bFade = smoothstep(0, 0.28, bPosNode.w);
    bMat.positionNode = bPosNode.xyz;
    bMat.scaleNode = bColNode.w.mul(float(0.45).add(bFade.mul(0.75)));
    bMat.colorNode = vec4(bColNode.rgb.mul(2.15), softDisc.mul(bFade));

    this.burstMesh = new Mesh(bGeo, bMat);
    (this.burstMesh as unknown as { count: number }).count = MAX_BURST;
    this.burstMesh.frustumCulled = false;
    this.burstMesh.renderOrder = 6;
    scene.add(this.burstMesh);
  }

  private seedAmbientArrays(pos: Float32Array, vel: Float32Array, col: Float32Array): void {
    const b = this.roomBounds;
    for (let i = 0; i < MAX_AMBIENT; i++) {
      const isEmber = i % 3 !== 0;
      const o = i * 4;
      const em = this.emitters.length > 0 && isEmber ? this.emitters[i % this.emitters.length] : null;
      pos[o] = em ? em.x + (Math.random() - 0.5) * 2.4 : b.minX + Math.random() * (b.maxX - b.minX);
      pos[o + 1] = em ? em.y + Math.random() * 2.2 : 0.3 + Math.random() * 4.4;
      pos[o + 2] = em ? em.z + (Math.random() - 0.5) * 2.4 : b.minZ + Math.random() * (b.maxZ - b.minZ);
      pos[o + 3] = Math.random();

      if (isEmber) {
        vel[o] = (Math.random() - 0.5) * 0.45;
        vel[o + 1] = 0.7 + Math.random() * 1.1;
        vel[o + 2] = (Math.random() - 0.5) * 0.45;
        vel[o + 3] = 1; // ember flag
        col[o] = 1.0;
        col[o + 1] = 0.42 + Math.random() * 0.35;
        col[o + 2] = 0.08 + Math.random() * 0.1;
        col[o + 3] = 0.08 + Math.random() * 0.06;
      } else {
        vel[o] = (Math.random() - 0.5) * 0.22;
        vel[o + 1] = 0.06 + Math.random() * 0.14;
        vel[o + 2] = (Math.random() - 0.5) * 0.22;
        vel[o + 3] = 0; // dust mote flag
        col[o] = 0.92;
        col[o + 1] = 0.88;
        col[o + 2] = 0.72;
        col[o + 3] = 0.065 + Math.random() * 0.045;
      }
    }
  }

  setQuality(tier: QualityTier): void {
    this.activeAmbient = TIER_AMBIENT[tier];
    this.uActiveCount.value = this.activeAmbient;
    (this.ambientMesh as unknown as { count: number }).count = this.activeAmbient;
  }

  setRoom(
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
    emitters: EmitterPoint[],
    themeEmberHex = 0xff7b28,
  ): void {
    this.roomBounds = bounds;
    this.emitters = emitters;
    this.uBoundsMin.value.set(bounds.minX, 0, bounds.minZ);
    this.uBoundsMax.value.set(bounds.maxX, 5.5, bounds.maxZ);

    const pos = this.ambientPosAttr.array as Float32Array;
    const vel = this.ambientVelAttr.array as Float32Array;
    const col = this.ambientColAttr.array as Float32Array;
    this.seedAmbientArrays(pos, vel, col);
    const c = new Color(themeEmberHex);
    for (let i = 0; i < MAX_AMBIENT; i++) {
      if (vel[i * 4 + 3] > 0.5) {
        col[i * 4] = c.r;
        col[i * 4 + 1] = c.g;
        col[i * 4 + 2] = c.b;
      }
    }
    this.ambientPosAttr.needsUpdate = true;
    this.ambientVelAttr.needsUpdate = true;
    this.ambientColAttr.needsUpdate = true;
  }

  /** Emit a directional or radial burst of glowing particles (sparks, embers, ice, heal, loot). */
  emitBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    kind: ParticleKind,
    colorHex: number,
    speed = 4.2,
  ): void {
    const c = new Color(colorHex);
    const scale = this.activeAmbient <= 160 ? 0.5 : 1;
    const n = Math.max(2, Math.round(count * scale));
    for (let i = 0; i < n; i++) {
      const idx = this.burstCursor;
      this.burstCursor = (this.burstCursor + 1) % MAX_BURST;
      const o = idx * 4;
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.85);
      this.burstPos[o] = x + (Math.random() - 0.5) * 0.25;
      this.burstPos[o + 1] = y + (Math.random() - 0.5) * 0.2;
      this.burstPos[o + 2] = z + (Math.random() - 0.5) * 0.25;
      this.burstPos[o + 3] = 0.75 + Math.random() * 0.35; // life

      const up = kind === 'loot' || kind === 'heal' || kind === 'ember'
        ? 1.8 + Math.random() * 2.4
        : 1.5 + Math.random() * 3.5;
      this.burstVel[o] = Math.cos(ang) * spd;
      this.burstVel[o + 1] = up;
      this.burstVel[o + 2] = Math.sin(ang) * spd;
      // w stores gravity factor (positive = falls & bounces, negative = rises)
      this.burstVel[o + 3] = kind === 'ember' || kind === 'heal' ? -2.2 : kind === 'loot' ? -0.8 : 11.5;

      const bright = 0.8 + Math.random() * 0.35;
      this.burstCol[o] = c.r * bright;
      this.burstCol[o + 1] = c.g * bright;
      this.burstCol[o + 2] = c.b * bright;
      this.burstCol[o + 3] = kind === 'spark' ? 0.14 : kind === 'loot' ? 0.18 : 0.16;
    }
    this.burstPosAttr.needsUpdate = true;
    this.burstColAttr.needsUpdate = true;
  }

  clearBursts(): void {
    for (let i = 0; i < MAX_BURST; i++) {
      this.burstPos[i * 4 + 1] = -999;
      this.burstPos[i * 4 + 3] = 0;
    }
    this.burstPosAttr.needsUpdate = true;
  }

  update(dt: number, elapsed: number): void {
    // 1. Update ambient layer
    if (this.isCompute && this.computeUpdate) {
      this.uDt.value = dt;
      this.renderer.compute(this.computeUpdate);
    } else {
      const pos = this.ambientPosAttr.array as Float32Array;
      const vel = this.ambientVelAttr.array as Float32Array;
      const b = this.roomBounds;
      const count = this.activeAmbient;
      for (let i = 0; i < count; i++) {
        const o = i * 4;
        const isEmber = vel[o + 3] > 0.5;
        const swayX = Math.sin(elapsed * 1.8 + i * 0.37) * 0.26;
        const swayZ = Math.cos(elapsed * 1.4 + i * 0.53) * 0.26;
        pos[o] += (vel[o] + swayX) * dt;
        pos[o + 1] += vel[o + 1] * dt;
        pos[o + 2] += (vel[o + 2] + swayZ) * dt;
        pos[o + 3] -= dt * (isEmber ? 0.42 : 0.14);
        if (pos[o + 3] <= 0 || pos[o + 1] > 5.5) {
          const em = this.emitters.length > 0 && isEmber ? this.emitters[i % this.emitters.length] : null;
          pos[o] = em ? em.x + (Math.random() - 0.5) * 1.8 : b.minX + Math.random() * (b.maxX - b.minX);
          pos[o + 1] = em ? em.y + Math.random() * 0.6 : 0.4 + Math.random() * 3.6;
          pos[o + 2] = em ? em.z + (Math.random() - 0.5) * 1.8 : b.minZ + Math.random() * (b.maxZ - b.minZ);
          pos[o + 3] = 0.65 + Math.random() * 0.35;
        }
      }
      this.ambientPosAttr.needsUpdate = true;
    }

    // 2. Update burst layer
    let anyBurst = false;
    const drag = Math.exp(-3.2 * dt);
    for (let i = 0; i < MAX_BURST; i++) {
      const o = i * 4;
      if (this.burstPos[o + 3] <= 0) continue;
      anyBurst = true;
      this.burstPos[o + 3] -= dt * 1.65;
      if (this.burstPos[o + 3] <= 0) {
        this.burstPos[o + 1] = -999;
        continue;
      }
      this.burstVel[o] *= drag;
      this.burstVel[o + 2] *= drag;
      this.burstVel[o + 1] -= this.burstVel[o + 3] * dt;
      this.burstPos[o] += this.burstVel[o] * dt;
      this.burstPos[o + 1] += this.burstVel[o + 1] * dt;
      this.burstPos[o + 2] += this.burstVel[o + 2] * dt;
      // Floor bounce for physical sparks
      if (this.burstVel[o + 3] > 0 && this.burstPos[o + 1] < 0.08) {
        this.burstPos[o + 1] = 0.08;
        this.burstVel[o + 1] = Math.abs(this.burstVel[o + 1]) * 0.42;
      }
    }
    if (anyBurst) {
      this.burstPosAttr.needsUpdate = true;
    }
  }
}
