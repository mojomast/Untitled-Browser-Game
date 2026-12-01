import {
  AdditiveBlending,
  DoubleSide,
  Mesh,
  MeshBasicNodeMaterial,
  PlaneGeometry,
  Texture,
  Vector3,
} from 'three/webgpu';
import {
  cos,
  float,
  floor,
  min,
  mix,
  positionLocal,
  sin,
  smoothstep,
  texture,
  time,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';

type NumU = { value: number };
type VecU = { value: Vector3 };

export type Flipbook = {
  mesh: Mesh;
  yaw: NumU;
  flip: NumU;
  life: NumU;
  tint: VecU;
  active: boolean;
  dur: number;
  loop: boolean;
};

/**
 * TSL flipbook on an upright quad with HDR glow multiplier so fire, lightning,
 * slashes, and ice bursts bloom in RenderPipeline.
 */
export function createFlipbook(
  map: Texture,
  frames: number,
  width: number,
  height: number,
  loop: boolean,
  anchor: 'feet' | 'center',
  hdrBoost = 1.45,
): Flipbook {
  const yaw = uniform(0);
  const flipU = uniform(0);
  const life = uniform(0);
  const tint = uniform(new Vector3(1, 1, 1));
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
  mat.colorNode = vec4(sampled.rgb.mul(tint).mul(hdrBoost), sampled.a);
  mat.transparent = true;
  mat.depthWrite = false;
  mat.alphaTest = 0.06;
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
  return { mesh, yaw, flip: flipU, life, tint, active: loop, dur: 0.28, loop };
}

export function createPool(
  map: Texture,
  frames: number,
  width: number,
  height: number,
  count: number,
  anchor: 'feet' | 'center',
  hdrBoost = 1.45,
): Flipbook[] {
  return Array.from({ length: count }, () => createFlipbook(map, frames, width, height, false, anchor, hdrBoost));
}

export function spawn(
  pool: Flipbook[],
  x: number,
  y: number,
  z: number,
  dur: number,
  flip = 0,
  tintHex?: number,
  scale = 1,
): void {
  const slot = pool.find((b) => !b.active) ?? pool[0];
  slot.active = true;
  slot.dur = dur;
  slot.life.value = 0;
  slot.flip.value = flip;
  if (tintHex !== undefined) {
    slot.tint.value.set(
      ((tintHex >> 16) & 255) / 255,
      ((tintHex >> 8) & 255) / 255,
      (tintHex & 255) / 255,
    );
  } else {
    slot.tint.value.set(1, 1, 1);
  }
  slot.mesh.scale.setScalar(scale);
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

export type TelegraphRing = {
  mesh: Mesh;
  color: VecU;
  progress: NumU;
};

/** Boss annulus ring: outer band is danger, center hole is safe. */
export function createRing(): TelegraphRing {
  const color = uniform(new Vector3(1.5, 0.92, 0.25));
  const progress = uniform(0);
  const geo = new PlaneGeometry(2, 2);
  geo.rotateX(-Math.PI / 2);
  const r = uv().sub(0.5).length().mul(2);
  const band = smoothstep(0.28, 0.35, r).mul(float(1).sub(smoothstep(0.88, 1, r)));
  const rim = smoothstep(0.82, 0.94, r).mul(float(1).sub(smoothstep(0.95, 1.0, r)));
  const pulse = float(0.65).add(sin(time.mul(18)).mul(0.22));
  const mat = new MeshBasicNodeMaterial();
  mat.transparent = true;
  mat.depthWrite = false;
  mat.side = DoubleSide;
  mat.colorNode = vec4(color.mul(pulse.add(rim.mul(0.8))), band.mul(float(0.55).add(progress.mul(0.35))));
  const mesh = new Mesh(geo, mat);
  mesh.position.y = 0.08;
  mesh.visible = false;
  mesh.renderOrder = 2;
  mesh.frustumCulled = false;
  return { mesh, color, progress };
}

/** Solid expanding danger disc (used by Stone Golem slam & Fire Wisp cast telegraph). */
export function createDangerDisc(): TelegraphRing {
  const color = uniform(new Vector3(1.45, 0.26, 0.22));
  const progress = uniform(0);
  const geo = new PlaneGeometry(2, 2);
  geo.rotateX(-Math.PI / 2);
  const r = uv().sub(0.5).length().mul(2);
  const outer = float(1).sub(smoothstep(0.9, 1.0, r));
  const fill = float(1).sub(smoothstep(progress.sub(0.06), progress.add(0.02), r));
  const rim = smoothstep(0.82, 0.92, r).mul(outer);
  const alpha = outer.mul(0.22).add(fill.mul(0.32)).add(rim.mul(0.75));
  const mat = new MeshBasicNodeMaterial();
  mat.transparent = true;
  mat.depthWrite = false;
  mat.side = DoubleSide;
  mat.colorNode = vec4(color, alpha);
  const mesh = new Mesh(geo, mat);
  mesh.position.y = 0.07;
  mesh.visible = false;
  mesh.renderOrder = 2;
  mesh.frustumCulled = false;
  return { mesh, color, progress };
}

export type TelegraphLane = {
  mesh: Mesh;
  color: VecU;
  fill: NumU;
};

/** Directional charge/slash lane with animated warning chevron pulse. */
export function createLane(width = 0.8, length = 5.4): TelegraphLane {
  const color = uniform(new Vector3(1.5, 0.24, 0.24));
  const fill = uniform(0.5);
  const geo = new PlaneGeometry(width, length);
  geo.rotateX(-Math.PI / 2);
  const edge = smoothstep(0.0, 0.14, uv().x).mul(smoothstep(0.0, 0.14, float(1).sub(uv().x)));
  const border = float(1).sub(edge);
  const sweep = float(1).sub(smoothstep(fill.sub(0.08), fill.add(0.04), uv().y));
  const pulse = float(0.65).add(sin(time.mul(20)).mul(0.25));
  const alpha = float(0.18).add(sweep.mul(0.32)).add(border.mul(0.45)).mul(pulse);

  const mat = new MeshBasicNodeMaterial();
  mat.transparent = true;
  mat.depthWrite = false;
  mat.side = DoubleSide;
  mat.colorNode = vec4(color, alpha);
  const mesh = new Mesh(geo, mat);
  mesh.position.y = 0.06;
  mesh.visible = false;
  mesh.renderOrder = 2;
  mesh.frustumCulled = false;
  return { mesh, color, fill };
}

/** Glowing runic ground pad for unlocked room exit doors or sanctuary shrines. */
export function createPortalPad(colorHex: number, radius = 1.15): Mesh {
  const rCol = ((colorHex >> 16) & 255) / 255;
  const gCol = ((colorHex >> 8) & 255) / 255;
  const bCol = (colorHex & 255) / 255;
  const geo = new PlaneGeometry(radius * 2, radius * 2);
  geo.rotateX(-Math.PI / 2);
  const r = uv().sub(0.5).length().mul(2);
  const ring1 = smoothstep(0.62, 0.72, r).mul(float(1).sub(smoothstep(0.84, 0.96, r)));
  const core = float(1).sub(smoothstep(0.0, 0.72, r));
  const pulse = float(0.75).add(sin(time.mul(4.5)).mul(0.25));

  const mat = new MeshBasicNodeMaterial();
  mat.transparent = true;
  mat.depthWrite = false;
  mat.blending = AdditiveBlending;
  mat.side = DoubleSide;
  mat.colorNode = vec4(vec3(rCol, gCol, bCol).mul(1.8).mul(pulse), ring1.mul(0.85).add(core.mul(0.32)));
  const mesh = new Mesh(geo, mat);
  mesh.position.y = 0.07;
  mesh.renderOrder = 2;
  return mesh;
}
