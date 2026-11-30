import {
  AdditiveBlending,
  InstancedMesh,
  MeshBasicNodeMaterial,
  Object3D,
  PlaneGeometry,
  type Scene,
  type WebGPURenderer,
} from 'three/webgpu';
import {
  float,
  Fn,
  instancedArray,
  instanceIndex,
  max,
  positionLocal,
  select,
  uniform,
  vec3,
  vec4,
} from 'three/tsl';

const COUNT = 192;

type Storage = { value: { array: Float32Array; needsUpdate: boolean } };

/**
 * Hit, death, and pickup sparks.
 * A TSL compute kernel integrates them (transform feedback on the WebGL2
 * fallback, a real compute pass on WebGPU). If that kernel throws, the same
 * buffers are stepped on the CPU and the toggle notes it.
 */
export function createParticles(scene: Scene) {
  const positionBuffer = instancedArray(COUNT, 'vec3');
  const velocityBuffer = instancedArray(COUNT, 'vec3');
  const lifeBuffer = instancedArray(COUNT, 'vec4');
  const colorBuffer = instancedArray(COUNT, 'vec3');
  const dtU = uniform(1 / 60);

  const pos = positionBuffer as unknown as Storage;
  const vel = velocityBuffer as unknown as Storage;
  const life = lifeBuffer as unknown as Storage;
  const color = colorBuffer as unknown as Storage;
  for (let i = 0; i < COUNT; i++) life.value.array[i * 4] = 5;

  const kernel = Fn(() => {
    const p = positionBuffer.element(instanceIndex);
    const v = velocityBuffer.element(instanceIndex);
    const L = lifeBuffer.element(instanceIndex);
    const alive = L.x.lessThan(L.y);
    const step = v.mul(dtU);
    p.assign(select(alive, p.add(step), p));
    const fall = vec3(v.x, v.y.sub(dtU.mul(2.2)), v.z);
    v.assign(select(alive, fall, v));
    L.assign(select(alive, vec4(L.x.add(dtU), L.y, L.z, L.w), L));
  })().compute(COUNT);

  const lifeAttr = lifeBuffer.toAttribute();
  const fade = max(float(0), float(1).sub(lifeAttr.x.div(max(lifeAttr.y, float(0.001)))));
  const origin = positionBuffer.toAttribute();
  const mat = new MeshBasicNodeMaterial();
  mat.transparent = true;
  mat.depthWrite = false;
  mat.blending = AdditiveBlending;
  mat.fog = false;
  mat.positionNode = origin.add(positionLocal.mul(lifeAttr.z).mul(float(0.35).add(fade)));
  mat.colorNode = vec4(colorBuffer.toAttribute(), fade);
  const mesh = new InstancedMesh(new PlaneGeometry(0.22, 0.22), mat, COUNT);
  const identity = new Object3D();
  for (let i = 0; i < COUNT; i++) mesh.setMatrixAt(i, identity.matrix);
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  scene.add(mesh);

  let cursor = 0;
  let useCompute = true;
  let warned = false;

  const touch = () => {
    pos.value.needsUpdate = true;
    vel.value.needsUpdate = true;
    life.value.needsUpdate = true;
    color.value.needsUpdate = true;
  };

  const cpuStep = (dt: number) => {
    const p = pos.value.array;
    const v = vel.value.array;
    const L = life.value.array;
    for (let i = 0; i < COUNT; i++) {
      if (L[i * 4]! >= L[i * 4 + 1]!) continue;
      p[i * 3]! += v[i * 3]! * dt;
      p[i * 3 + 1]! += v[i * 3 + 1]! * dt;
      p[i * 3 + 2]! += v[i * 3 + 2]! * dt;
      v[i * 3 + 1]! -= 2.2 * dt;
      L[i * 4]! += dt;
    }
    touch();
  };

  return {
    usingCompute: () => useCompute,
    setCompute(on: boolean) {
      useCompute = on;
    },
    burst(x: number, y: number, z: number, r: number, g: number, b: number, n: number, speed = 3.2, size = 1) {
      const p = pos.value.array;
      const v = vel.value.array;
      const L = life.value.array;
      const c = color.value.array;
      for (let k = 0; k < n; k++) {
        const i = cursor++ % COUNT;
        const ang = Math.random() * Math.PI * 2;
        const up = 0.6 + Math.random() * 2.4;
        const sp = speed * (0.4 + Math.random());
        p[i * 3] = x;
        p[i * 3 + 1] = y + Math.random() * 0.4;
        p[i * 3 + 2] = z;
        v[i * 3] = Math.cos(ang) * sp;
        v[i * 3 + 1] = up;
        v[i * 3 + 2] = Math.sin(ang) * sp;
        L[i * 4] = 0;
        L[i * 4 + 1] = 0.28 + Math.random() * 0.35;
        L[i * 4 + 2] = size * (0.7 + Math.random() * 0.8);
        L[i * 4 + 3] = Math.random();
        c[i * 3] = r;
        c[i * 3 + 1] = g;
        c[i * 3 + 2] = b;
      }
      touch();
    },
    update(renderer: WebGPURenderer, dt: number) {
      dtU.value = Math.min(0.05, dt);
      if (!useCompute) {
        cpuStep(dt);
        return;
      }
      try {
        renderer.compute(kernel);
      } catch (err) {
        useCompute = false;
        if (!warned) {
          warned = true;
          console.warn('[pixel-knight] compute particles fell back to CPU', err);
        }
        cpuStep(dt);
      }
    },
  };
}

export type Particles = ReturnType<typeof createParticles>;
