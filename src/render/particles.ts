import * as THREE from 'three/webgpu';
import {
  clamp,
  cos,
  float,
  Fn,
  If,
  instancedBufferAttribute,
  instanceIndex,
  mix,
  positionGeometry,
  sin,
  smoothstep,
  storage,
  time,
  uniform,
  vec3,
  vec4,
} from 'three/tsl';
import type { MoodSpec, WeatherMode } from './moods';

export interface AmbientParticles {
  mesh: THREE.InstancedMesh;
  update: (renderer: THREE.WebGPURenderer, dt: number, playerX: number, playerZ: number, active: boolean) => void;
  setMood: (mood: MoodSpec) => void;
  setDensityRatio: (ratio: number) => void;
}

function weatherToModeNumber(mode: WeatherMode): number {
  if (mode === 'petals') return 0;
  if (mode === 'leaves') return 1;
  if (mode === 'fireflies') return 2;
  return 3; // rain
}

/**
 * GPU compute-driven atmospheric particles (fireflies, cherry petals, autumn leaves, or sunshower rain).
 * Runs natively in WGSL compute on WebGPU and via Transform Feedback emulation on WebGL2.
 */
export function createAmbientParticles(scene: THREE.Scene, initialMood: MoodSpec, count = 260): AmbientParticles {
  // Position + phase: (x, y, z, phase)
  const posData = new Float32Array(count * 4);
  // Seed/velocity metadata: (speedScale, driftAngle, sizeScale, colorMix)
  const metaData = new Float32Array(count * 4);

  let s = 918273;
  const rand = () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };

  for (let i = 0; i < count; i++) {
    posData[i * 4 + 0] = -16 + rand() * 32;
    posData[i * 4 + 1] = 0.3 + rand() * 5.2;
    posData[i * 4 + 2] = -28 + rand() * 56;
    posData[i * 4 + 3] = rand() * Math.PI * 2;

    metaData[i * 4 + 0] = 0.65 + rand() * 0.85;
    metaData[i * 4 + 1] = rand() * Math.PI * 2;
    metaData[i * 4 + 2] = 0.65 + rand() * 0.75;
    metaData[i * 4 + 3] = rand();
  }

  const posAttr = new THREE.StorageInstancedBufferAttribute(posData, 4);
  const metaAttr = new THREE.StorageInstancedBufferAttribute(metaData, 4);

  const posStorage = storage(posAttr, 'vec4', count);
  const metaStorage = storage(metaAttr, 'vec4', count).toReadOnly();

  const uDt = uniform(0.016);
  const uPlayerPos = uniform(new THREE.Vector2(0, 12));
  const uWeather = uniform(weatherToModeNumber(initialMood.weather));
  const uColorA = uniform(new THREE.Color(initialMood.particleColorA));
  const uColorB = uniform(new THREE.Color(initialMood.particleColorB));
  const uGlow = uniform(initialMood.weather === 'fireflies' ? 2.4 : initialMood.weather === 'rain' ? 0.45 : 0.75);
  const uStretchY = uniform(initialMood.weather === 'rain' ? 6.5 : 1.0);
  const uScaleMul = uniform(initialMood.weather === 'rain' ? 0.55 : 1.0);

  const computeParticles = Fn(() => {
    const p = posStorage.element(instanceIndex);
    const meta = metaStorage.element(instanceIndex);

    const x = p.x.toVar();
    const y = p.y.toVar();
    const z = p.z.toVar();
    const phase = p.w.toVar();

    const spd = meta.x;
    const ang = meta.y;
    const nextPhase = phase.add(uDt.mul(spd.mul(1.8)));

    // Weather mode 3 = Sunshower rain (fast slanting fall)
    If(uWeather.greaterThan(float(2.5)), () => {
      x.addAssign(uDt.mul(-1.6).mul(spd));
      y.subAssign(uDt.mul(10.5).mul(spd));
      z.addAssign(uDt.mul(0.8).mul(spd));
    }).ElseIf(uWeather.greaterThan(float(1.5)), () => {
      // Weather mode 2 = Moonlit Fireflies (gentle buoyant wandering + bobbing)
      x.addAssign(cos(nextPhase.mul(0.7).add(ang)).mul(uDt).mul(0.65).mul(spd));
      y.addAssign(sin(nextPhase.mul(1.3)).mul(uDt).mul(0.45));
      z.addAssign(sin(nextPhase.mul(0.6).add(ang)).mul(uDt).mul(0.65).mul(spd));
    }).Else(() => {
      // Weather modes 0 & 1 = Petals / Leaves (floating breeze swirl + slow drift down)
      x.addAssign(cos(nextPhase.mul(0.9).add(ang)).mul(0.85).add(0.45).mul(uDt).mul(spd));
      y.subAssign(uDt.mul(0.65).mul(spd));
      z.addAssign(sin(nextPhase.mul(0.8).add(ang)).mul(0.75).add(0.2).mul(uDt).mul(spd));
    });

    // Swirl gently away when the fox runs nearby
    const dx = x.sub(uPlayerPos.x);
    const dz = z.sub(uPlayerPos.y);
    const d = dx.mul(dx).add(dz.mul(dz)).sqrt().max(float(0.05));
    const swirl = smoothstep(float(2.1), float(0.25), d).mul(uDt).mul(2.8);
    x.addAssign(dx.div(d).mul(swirl));
    z.addAssign(dz.div(d).mul(swirl));
    y.addAssign(swirl.mul(0.35));

    // Wrap smoothly inside diorama bounds
    If(y.lessThan(float(0.18)), () => {
      y.assign(float(5.4));
    });
    If(y.greaterThan(float(5.6)), () => {
      y.assign(float(0.45));
    });
    If(x.greaterThan(float(19.5)), () => {
      x.assign(float(-17.5));
    });
    If(x.lessThan(float(-18.0)), () => {
      x.assign(float(19.0));
    });
    If(z.greaterThan(float(28.0)), () => {
      z.assign(float(-27.5));
    });
    If(z.lessThan(float(-28.5)), () => {
      z.assign(float(27.5));
    });

    p.assign(vec4(x, y, z, nextPhase));
  })().compute(count);

  const geo = new THREE.OctahedronGeometry(0.075, 0);
  const mat = new THREE.MeshStandardNodeMaterial({
    transparent: true,
    depthWrite: false,
    roughness: 1,
    metalness: 0,
  });

  const pNode = instancedBufferAttribute<'vec4'>(posAttr, 'vec4');
  const mNode = instancedBufferAttribute<'vec4'>(metaAttr, 'vec4');

  const pulse = sin(time.mul(3.2).add(pNode.w.mul(2.0))).mul(0.45).add(0.65);
  const sz = mNode.z.mul(uScaleMul).mul(mix(float(1.0), pulse, smoothstep(float(1.5), float(2.0), uWeather)));
  const scaledLocal = vec3(positionGeometry.x.mul(sz), positionGeometry.y.mul(sz).mul(uStretchY), positionGeometry.z.mul(sz));

  // Tilt rain streaks slightly in the breeze
  const rainTilt = smoothstep(float(2.5), float(3.0), uWeather);
  const tiltedX = scaledLocal.x.add(scaledLocal.y.mul(rainTilt.mul(0.18)));
  mat.positionNode = vec3(tiltedX, scaledLocal.y, scaledLocal.z).add(pNode.xyz);

  const col = mix(uColorA, uColorB, mNode.w);
  mat.colorNode = col.mul(0.25);
  mat.emissiveNode = col.mul(uGlow).mul(pulse);
  mat.opacityNode = clamp(smoothstep(float(0.15), float(0.65), pNode.y).mul(0.88), float(0.15), float(0.95));

  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const id = new THREE.Matrix4();
  for (let i = 0; i < count; i++) mesh.setMatrixAt(i, id);
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  scene.add(mesh);

  let computeOk = true;

  return {
    mesh,
    update(renderer, dt, playerX, playerZ, active) {
      if (!active || dt <= 0) return;
      uDt.value = Math.min(0.05, dt);
      uPlayerPos.value.set(playerX, playerZ);
      if (computeOk) {
        try {
          renderer.compute(computeParticles);
        } catch (err) {
          console.warn('Particle compute disabled on this device:', err);
          computeOk = false;
        }
      }
    },
    setMood(mood: MoodSpec) {
      uWeather.value = weatherToModeNumber(mood.weather);
      uColorA.value.set(mood.particleColorA);
      uColorB.value.set(mood.particleColorB);
      uGlow.value = mood.weather === 'fireflies' ? 2.6 : mood.weather === 'rain' ? 0.5 : 0.85;
      uStretchY.value = mood.weather === 'rain' ? 7.2 : mood.weather === 'fireflies' ? 1.0 : 0.55;
      uScaleMul.value = mood.weather === 'rain' ? 0.45 : mood.weather === 'fireflies' ? 0.9 : 1.15;
    },
    setDensityRatio(ratio: number) {
      mesh.count = Math.max(20, Math.floor(count * Math.max(0.2, Math.min(1, ratio))));
    },
  };
}
