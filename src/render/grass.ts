import * as THREE from 'three/webgpu';
import {
  clamp,
  cos,
  float,
  Fn,
  instancedBufferAttribute,
  instanceIndex,
  max,
  mix,
  positionGeometry,
  positionLocal,
  sin,
  smoothstep,
  storage,
  time,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { toonRamp } from './materials';
import type { AtmosphereUniforms } from './moods';

export interface GrassSpot {
  x: number;
  z: number;
  scale: number;
  phase: number;
  hue: number;
}

export interface GrassSystem {
  mesh: THREE.InstancedMesh;
  maxCount: number;
  update: (
    renderer: THREE.WebGPURenderer,
    dt: number,
    playerX: number,
    playerZ: number,
    playerVx: number,
    playerVz: number,
    swingX: number,
    swingZ: number,
    swingStrength: number,
  ) => void;
  setDensityRatio: (ratio: number) => void;
}

/**
 * Builds a single curved 3-blade grass tuft geometry (3 vertical segments per blade)
 * so blades arch naturally instead of tilting like rigid cones.
 */
function createTuftGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const blades = [
    { ox: -0.08, oz: -0.035, rot: 0.25, h: 0.56, w: 0.13, curve: 0.11 },
    { ox: 0.075, oz: -0.02, rot: 2.35, h: 0.64, w: 0.14, curve: 0.13 },
    { ox: 0.0, oz: 0.08, rot: 4.45, h: 0.5, w: 0.125, curve: 0.1 },
  ];

  let vBase = 0;
  for (const b of blades) {
    const c = Math.cos(b.rot);
    const s = Math.sin(b.rot);
    const segs = 3;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const y = t * b.h;
      const bend = t * t * b.curve;
      const halfW = b.w * 0.5 * (1 - t * 0.85);

      const cx = b.ox + s * bend;
      const cz = b.oz + c * bend;

      const lx = cx - c * halfW;
      const lz = cz + s * halfW;
      const rx = cx + c * halfW;
      const rz = cz - s * halfW;

      // Up-biased normals give soft painterly shading like Breath of the Wild / Ghost of Tsushima grass.
      const nx = s * 0.35;
      const ny = 0.92;
      const nz = c * 0.35;

      if (i < segs) {
        positions.push(lx, y, lz, rx, y, rz);
        normals.push(nx, ny, nz, nx, ny, nz);
        uvs.push(0, t, 1, t);
      } else {
        // Pointed blade tip
        positions.push(cx, y, cz);
        normals.push(nx, ny, nz);
        uvs.push(0.5, 1);
      }
    }

    for (let i = 0; i < segs - 1; i++) {
      const a = vBase + i * 2;
      const bIdx = a + 1;
      const cIdx = a + 2;
      const d = a + 3;
      // Front + back winding with shared upward-biased normals so blades never flip dark under toon lighting
      indices.push(a, bIdx, cIdx, bIdx, d, cIdx);
      indices.push(a, cIdx, bIdx, bIdx, cIdx, d);
    }
    const topLeft = vBase + (segs - 1) * 2;
    const topRight = topLeft + 1;
    const tip = topLeft + 2;
    indices.push(topLeft, topRight, tip);
    indices.push(topLeft, tip, topRight);
    vBase += segs * 2 + 1;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * GPU-instanced compute-driven reactive grass field.
 *
 * Each tuft stores a spring-damped wake vector (bendX, bendZ, velX, velZ) in a
 * `StorageInstancedBufferAttribute`. A TSL compute kernel (`Fn().compute(count)`) updates
 * all tufts every frame on both WebGPU (WGSL compute) and WebGL2 (Transform Feedback emulation),
 * bending grass away from the fox's footsteps, dodge wakes, and sword swings.
 */
export function createGrassSystem(
  scene: THREE.Scene,
  spots: readonly GrassSpot[],
  atmo: AtmosphereUniforms,
): GrassSystem {
  const count = Math.max(1, spots.length);

  // Per-tuft static data: (worldX, worldZ, phase, hueShift)
  const baseData = new Float32Array(count * 4);
  for (let i = 0; i < spots.length; i++) {
    const s = spots[i];
    baseData[i * 4 + 0] = s.x;
    baseData[i * 4 + 1] = s.z;
    baseData[i * 4 + 2] = s.phase;
    baseData[i * 4 + 3] = s.hue;
  }

  const baseAttr = new THREE.StorageInstancedBufferAttribute(baseData, 4);
  const bendAttr = new THREE.StorageInstancedBufferAttribute(new Float32Array(count * 4), 4);

  const baseStorage = storage(baseAttr, 'vec4', count).toReadOnly();
  const bendStorage = storage(bendAttr, 'vec4', count);

  const uDt = uniform(0.016);
  const uPlayerPos = uniform(new THREE.Vector2(0, 12));
  const uPlayerVel = uniform(new THREE.Vector2(0, 0));
  const uSwingPos = uniform(new THREE.Vector2(0, 12));
  const uSwingStrength = uniform(0);

  // Compute kernel: spring-damped wake around the fox & sword swings
  const computeGrass = Fn(() => {
    const info = baseStorage.element(instanceIndex);
    const state = bendStorage.element(instanceIndex);

    const posXZ = vec2(info.x, info.y);
    const bend = vec2(state.x, state.y);
    const vel = vec2(state.z, state.w);

    // Radial push away from the fox
    const toTuft = posXZ.sub(uPlayerPos);
    const dist = toTuft.length().max(float(0.001));
    const pushDir = toTuft.div(dist);
    const foxMask = smoothstep(float(1.55), float(0.18), dist);
    const speedBoost = uPlayerVel.length().mul(0.24).add(1.0);
    const foxForce = pushDir.mul(foxMask.mul(16.0).mul(speedBoost)).add(uPlayerVel.mul(foxMask.mul(0.85)));

    // Sword swing shockwave ripple through nearby tufts
    const toSwing = posXZ.sub(uSwingPos);
    const sDist = toSwing.length().max(float(0.001));
    const swingMask = smoothstep(float(2.45), float(0.25), sDist).mul(uSwingStrength);
    const swingForce = toSwing.div(sDist).mul(swingMask.mul(28.0));

    // Spring-damper ODE: bends cleanly and leaves a soft settling wake
    const totalForce = foxForce.add(swingForce);
    const accel = totalForce.sub(bend.mul(18.0)).sub(vel.mul(6.2));
    const nextVel = vel.add(accel.mul(uDt)).clamp(vec2(-6.0, -6.0), vec2(6.0, 6.0));
    const nextBend = bend.add(nextVel.mul(uDt)).clamp(vec2(-0.88, -0.88), vec2(0.88, 0.88));

    state.assign(vec4(nextBend.x, nextBend.y, nextVel.x, nextVel.y));
  })().compute(count);

  const geo = createTuftGeometry();
  const mat = new THREE.MeshToonNodeMaterial({
    gradientMap: toonRamp,
  });

  const tuftInfo = instancedBufferAttribute<'vec4'>(baseAttr, 'vec4');
  const tuftBend = instancedBufferAttribute<'vec4'>(bendAttr, 'vec4');

  const hMask = clamp(positionGeometry.y.div(float(0.64)), float(0), float(1));
  const arch = hMask.mul(hMask);

  // Rolling world-space wind waves driven by pre-baked tuftInfo.xy (never positionWorld inside positionNode!)
  const gust = sin(time.mul(1.55).add(tuftInfo.x.mul(0.38)).add(tuftInfo.y.mul(0.29)).add(tuftInfo.z.mul(0.45)));
  const flutter = cos(time.mul(3.4).add(tuftInfo.z.mul(2.1)).add(tuftInfo.y.mul(0.9))).mul(0.24);
  const windX = gust.add(flutter).mul(0.18);
  const windZ = gust.mul(0.1).sub(flutter.mul(0.06));

  // Combine wind + compute-driven fox wake bend
  const totalBendX = windX.add(tuftBend.x.mul(0.75));
  const totalBendZ = windZ.add(tuftBend.y.mul(0.75));
  const bendMag = clamp(totalBendX.mul(totalBendX).add(totalBendZ.mul(totalBendZ)).sqrt(), float(0), float(0.95));
  // Preserve approximate blade length when flattened by stepping fox
  const droopY = bendMag.mul(bendMag).mul(0.36).mul(arch);

  mat.positionNode = positionLocal.add(vec3(totalBendX.mul(arch), droopY.negate(), totalBendZ.mul(arch)));

  // Root-to-tip gradient + clump hue shift + backlit sunlit tip glow
  const clumpTint = mix(atmo.grassTip, atmo.grassSunlit, tuftInfo.w.mul(0.65));
  const baseToTip = mix(atmo.grassBase, clumpTint, smoothstep(float(0.05), float(0.92), hMask));
  // Slight sunlit highlight when gusts lean blades toward the light
  const gustHighlight = max(float(0), gust).mul(hMask).mul(0.18);
  mat.colorNode = mix(baseToTip, atmo.grassSunlit, gustHighlight);
  mat.emissiveNode = atmo.grassSunlit.mul(hMask.mul(hMask).mul(atmo.rimStrength.mul(0.14)));

  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < spots.length; i++) {
    const s = spots[i];
    dummy.position.set(s.x, 0, s.z);
    // Keep instance rotation identity so world-space compute bendXZ aligns cleanly with local XZ!
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(s.scale, s.scale * (0.88 + s.hue * 0.3), s.scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  scene.add(mesh);

  let computeOk = true;

  return {
    mesh,
    maxCount: count,
    update(renderer, dt, playerX, playerZ, playerVx, playerVz, swingX, swingZ, swingStrength) {
      uDt.value = Math.min(0.04, Math.max(0.001, dt));
      uPlayerPos.value.set(playerX, playerZ);
      uPlayerVel.value.set(playerVx, playerVz);
      uSwingPos.value.set(swingX, swingZ);
      uSwingStrength.value = swingStrength;
      if (computeOk) {
        try {
          renderer.compute(computeGrass);
        } catch (err) {
          console.warn('Grass compute disabled on this device:', err);
          computeOk = false;
        }
      }
    },
    setDensityRatio(ratio: number) {
      mesh.count = Math.max(1, Math.floor(count * Math.max(0.15, Math.min(1, ratio))));
    },
  };
}
