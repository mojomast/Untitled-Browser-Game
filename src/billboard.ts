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
  cos,
  float,
  floor,
  mix,
  mod,
  positionLocal,
  sin,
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
  const rgb = mix(sampled.rgb.mul(tint), vec3(1, 0.95, 0.88), flash);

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
  mat.colorNode = vec4(rgb, sampled.a);
  mat.alphaTest = 0.45;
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
