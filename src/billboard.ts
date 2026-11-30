import {
  DoubleSide,
  FrontSide,
  Mesh,
  MeshBasicNodeMaterial,
  PlaneGeometry,
  Texture,
  Vector3,
} from 'three/webgpu';
import {
  cameraPosition,
  cos,
  dot,
  float,
  floor,
  length,
  max,
  min,
  mix,
  mod,
  normalize,
  positionLocal,
  positionWorld,
  pow,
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

/** Four lamps, written each frame from the room's torches. Unused slots stay black. */
export const SPRITE_LIGHTS = {
  pos: [0, 1, 2, 3].map(() => uniform(new Vector3(0, 2, 0))),
  col: [0, 1, 2, 3].map(() => uniform(new Vector3(0, 0, 0))),
};

export type SpriteRig = {
  mesh: Mesh;
  yaw: NumU;
  col: NumU;
  flip: NumU;
  walking: NumU;
  flash: NumU;
  alert: NumU;
  scaleX: NumU;
  scaleY: NumU;
  phase: NumU;
  tint: VecU;
  dissolve: NumU;
  glow: NumU;
  cols: number;
};

/**
 * Upright textured quad.
 *
 * The yaw is a uniform written from the gameplay camera, not from cameraPosition.
 * The shadow pass would otherwise billboard toward the light and the caster
 * would collapse to a sliver. Alpha test discards the transparent texels so the
 * shadow is the sprite's silhouette. THREE.Sprite cannot cast shadows at all.
 *
 * The sheet is sampled in TSL: column is the facing, row is a walk cycle driven
 * by time while `walking` is 1. Row 0 of the sheet is the top row.
 */
export function createBillboard(
  map: Texture,
  cols: number,
  rows: number,
  width: number,
  height: number,
): SpriteRig {
  const yaw = uniform(0);
  const col = uniform(0);
  const flipU = uniform(0);
  const walking = uniform(0);
  const flash = uniform(0);
  const alert = uniform(0);
  const scaleX = uniform(1);
  const scaleY = uniform(1);
  const phase = uniform(Math.random() * 6);
  const tint = uniform(new Vector3(1, 1, 1));
  const dissolve = uniform(0);
  const glow = uniform(0);

  const colsN = float(cols);
  const rowsN = float(rows);
  const uSrc = mix(uv().x, float(1).sub(uv().x), flipU);
  const cycle = mod(time.mul(walking).mul(8).add(phase), rowsN);
  const row = floor(cycle);
  // Top row of the canvas is v near 1 when flipY is true. See assets.packSheet.
  const atlasUv = vec2(
    uSrc.add(col).div(colsN),
    uv().y.add(rowsN.sub(row).sub(1)).div(rowsN),
  );
  const sampled = texture(map, atlasUv);
  const bump = uv().mul(2).sub(1);
  const nx = bump.x.mul(0.55);
  const ny = bump.y.mul(0.4);
  const nz = float(0.84);
  const cN = cos(yaw);
  const sN = sin(yaw);
  const worldN = normalize(vec3(nx.mul(cN).add(nz.mul(sN)), ny, nx.mul(sN).negate().add(nz.mul(cN))));
  const px = positionWorld;
  const lamp = (index: number) => {
    const delta = SPRITE_LIGHTS.pos[index]!.sub(px);
    const dist = length(delta);
    const ndotl = max(dot(worldN, normalize(delta)), float(0));
    const att = float(1).div(float(1).add(dist.mul(dist).mul(0.11)));
    return SPRITE_LIGHTS.col[index]!.mul(ndotl.add(0.35)).mul(att);
  };
  const lamps = lamp(0).add(lamp(1)).add(lamp(2)).add(lamp(3));
  const viewDir = normalize(cameraPosition.sub(px));
  const rim = pow(max(float(1).sub(max(dot(worldN, viewDir), float(0))), float(0)), float(2)).mul(0.22);
  const lit = sampled.rgb.mul(tint).mul(min(float(0.62).add(lamps).add(rim), float(1.45)));
  const flashed = mix(lit, vec3(1, 0.96, 0.88), flash);
  const glowed = flashed.add(vec3(1, 0.78, 0.35).mul(glow));
  const neighbor = (ox: number, oy: number) => texture(map, atlasUv.add(vec2(ox, oy))).a;
  const ring = max(
    max(neighbor(0.006, 0), neighbor(-0.006, 0)),
    max(neighbor(0, 0.006), neighbor(0, -0.006)),
  );
  const edge = ring.smoothstep(0.2, 0.55).mul(float(1).sub(sampled.a.smoothstep(0.15, 0.5)));
  const outlined = mix(vec3(0.04, 0.02, 0.05), glowed, float(1).sub(edge));
  const noise = sin(uv().x.mul(57).add(uv().y.mul(31)).add(time.mul(2.4))).mul(0.5).add(0.5);
  const keep = float(1).sub(smoothstep(noise.sub(0.02), noise.add(0.05), dissolve));
  const burn = smoothstep(noise.sub(0.08), noise.add(0.02), dissolve).mul(smoothstep(float(0.02), float(0.2), dissolve));
  const rgb = outlined.add(vec3(1, 0.42, 0.1).mul(burn));
  const alpha = max(sampled.a, edge.mul(0.95)).mul(keep);

  const breathe = float(1).add(sin(time.mul(2.2).add(phase)).mul(0.012));
  const hop = sin(time.mul(9).add(phase)).max(0).mul(walking).mul(0.045);
  const p = positionLocal;
  const x = p.x.mul(scaleX).add(sin(time.mul(36).add(phase)).mul(alert).mul(0.045));
  const y = p.y.mul(scaleY).mul(breathe).add(hop);
  const c = cos(yaw);
  const s = sin(yaw);
  const rx = x.mul(c).add(p.z.mul(s));
  const rz = x.mul(s).negate().add(p.z.mul(c));

  const mat = new MeshBasicNodeMaterial();
  mat.colorNode = vec4(rgb, alpha);
  mat.alphaTest = 0.28;
  mat.transparent = false;
  mat.side = FrontSide;
  mat.shadowSide = DoubleSide;
  mat.fog = true;
  mat.positionNode = vec3(rx, y, rz);

  const geo = new PlaneGeometry(width, height);
  geo.translate(0, height / 2, 0);
  const mesh = new Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;

  return {
    mesh,
    yaw,
    col,
    flip: flipU,
    walking,
    flash,
    alert,
    scaleX,
    scaleY,
    phase,
    tint,
    dissolve,
    glow,
    cols,
  };
}

/** Facing yaw is atan2(dirX, dirZ). Camera-relative pose picks the sheet column. */
export function facingPose(
  yaw: number,
  camX: number,
  camZ: number,
  x: number,
  z: number,
  beetle: boolean,
): { col: number; flip: number } {
  const toCam = Math.atan2(camX - x, camZ - z);
  const rel = Math.atan2(Math.sin(yaw - toCam), Math.cos(yaw - toCam));
  const a = Math.abs(rel);
  const flip = rel > 0 ? 1 : 0;
  if (beetle) {
    if (a < 1.05 || a > Math.PI - 1.05) return { col: 0, flip: 0 };
    return { col: 1, flip };
  }
  if (a < 0.55) return { col: 0, flip: 0 };
  if (a > Math.PI - 0.55) return { col: 3, flip: 0 };
  if (a > 1.15 && a < Math.PI - 1.15) return { col: 2, flip };
  return { col: 1, flip };
}

export function lookYaw(fromX: number, fromZ: number, camX: number, camZ: number): number {
  return Math.atan2(camX - fromX, camZ - fromZ);
}

export function decayFlash(rig: SpriteRig, dt: number): void {
  rig.flash.value = Math.max(0, rig.flash.value - dt * 3.4);
}
