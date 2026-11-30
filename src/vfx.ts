import {
  DoubleSide,
  Mesh,
  MeshBasicNodeMaterial,
  PlaneGeometry,
  Texture,
} from 'three/webgpu';
import { float, floor, min, mix, positionLocal, sin, texture, time, uniform, uv, vec2, vec3, vec4, cos } from 'three/tsl';

type NumU = { value: number };

export type Flipbook = {
  mesh: Mesh;
  yaw: NumU;
  flip: NumU;
  life: NumU;
  active: boolean;
  dur: number;
  loop: boolean;
};

/**
 * TSL flipbook on an upright quad. Looping sheets (flames) advance with `time`.
 * One-shots advance a `life` uniform from 0 to 1.
 */
export function createFlipbook(map: Texture, frames: number, width: number, height: number, loop: boolean, anchor: 'feet' | 'center'): Flipbook {
  const yaw = uniform(0);
  const flipU = uniform(0);
  const life = uniform(0);
  const count = float(frames);
  const frame = loop ? floor(time.mul(10).mod(count)) : floor(min(life.mul(count), count.sub(0.001)));
  const uSrc = mix(uv().x, float(1).sub(uv().x), flipU);
  const atlasUv = vec2(uSrc.add(frame).div(count), uv().y);
  const sampled = texture(map, atlasUv);
  const c = cos(yaw);
  const s = sin(yaw);
  const p = positionLocal;
  const rx = p.x.mul(c).add(p.z.mul(s));
  const rz = p.x.mul(s).negate().add(p.z.mul(c));

  const mat = new MeshBasicNodeMaterial();
  mat.colorNode = vec4(sampled.rgb, sampled.a);
  mat.transparent = true;
  mat.depthWrite = false;
  mat.alphaTest = 0.08;
  mat.side = DoubleSide;
  mat.fog = false;
  mat.positionNode = vec3(rx, p.y, rz);

  const geo = new PlaneGeometry(width, height);
  if (anchor === 'feet') geo.translate(0, height / 2, 0);
  const mesh = new Mesh(geo, mat);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  mesh.visible = loop;
  mesh.renderOrder = 3;
  return { mesh, yaw, flip: flipU, life, active: loop, dur: 0.28, loop };
}

export function createPool(map: Texture, frames: number, width: number, height: number, count: number, anchor: 'feet' | 'center'): Flipbook[] {
  return Array.from({ length: count }, () => createFlipbook(map, frames, width, height, false, anchor));
}

export function spawn(pool: Flipbook[], x: number, y: number, z: number, dur: number, flip = 0): void {
  const slot = pool.find((b) => !b.active) ?? pool[0];
  slot.active = true;
  slot.dur = dur;
  slot.life.value = 0;
  slot.flip.value = flip;
  slot.mesh.visible = true;
  slot.mesh.position.set(x, y, z);
}

export function updateFlipbooks(books: readonly Flipbook[], dt: number, camX: number, camZ: number): void {
  for (const b of books) {
    if (!b.loop && b.active) {
      b.life.value += dt / b.dur;
      if (b.life.value >= 1) {
        b.active = false;
        b.mesh.visible = false;
        continue;
      }
    }
    if (!b.mesh.visible) continue;
    b.yaw.value = Math.atan2(camX - b.mesh.position.x, camZ - b.mesh.position.z);
  }
}

/** Ground warning. The band is the damage annulus; the hole in the middle is safe. */
export function createRing(): Mesh {
  const geo = new PlaneGeometry(2, 2);
  geo.rotateX(-Math.PI / 2);
  const r = uv().sub(0.5).length().mul(2);
  const band = r.smoothstep(0.28, 0.36).mul(float(1).sub(r.smoothstep(0.88, 1)));
  const pulse = float(0.55).add(sin(time.mul(16)).mul(0.2));
  const mat = new MeshBasicNodeMaterial();
  mat.transparent = true;
  mat.depthWrite = false;
  mat.side = DoubleSide;
  mat.colorNode = vec4(vec3(1, 0.72, 0.25).mul(pulse), band.mul(0.85));
  const mesh = new Mesh(geo, mat);
  mesh.position.y = 0.08;
  mesh.visible = false;
  mesh.renderOrder = 1;
  mesh.frustumCulled = false;
  return mesh;
}

export function createLane(): Mesh {
  const geo = new PlaneGeometry(0.72, 5.2);
  geo.rotateX(-Math.PI / 2);
  const mat = new MeshBasicNodeMaterial();
  mat.transparent = true;
  mat.depthWrite = false;
  mat.side = DoubleSide;
  mat.color.set(0xff3b3b);
  mat.opacity = 0.28;
  const mesh = new Mesh(geo, mat);
  mesh.position.y = 0.06;
  mesh.visible = false;
  mesh.renderOrder = 1;
  mesh.frustumCulled = false;
  return mesh;
}
