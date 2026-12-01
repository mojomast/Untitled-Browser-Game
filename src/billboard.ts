import {
  DoubleSide,
  FrontSide,
  Mesh,
  MeshStandardNodeMaterial,
  PlaneGeometry,
  Vector3,
} from 'three/webgpu';
import {
  cos,
  float,
  floor,
  mix,
  mod,
  normalize,
  positionLocal,
  sin,
  texture,
  time,
  transformNormalToView,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import type { LitTex } from './assets';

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
  emissive: VecU;
  cols: number;
};

export type BillboardOptions = {
  roughness?: number;
  metalness?: number;
  sway?: number;
  emissive?: [number, number, number];
  receiveShadow?: boolean;
};

/**
 * HD-2D Lit Billboard Sprite in TSL (`MeshStandardNodeMaterial`):
 *
 * - Samples both the pixel-art diffuse atlas and its derived tangent-space normal map.
 * - Rotates the quad AND its tangent-space normal by the gameplay camera `yaw` (not
 *   `cameraPosition`) so shadow maps keep the upright sprite silhouette while directional
 *   moonlight, flickering torches, and lava physically shade the character's bevels.
 * - Supports horizontal sprite mirroring (`flip`) with matching normal X-inversion,
 *   wind-sway deformation for foliage (`sway`), and HDR `emissiveNode` for hit-flash,
 *   telegraph alert glow, and status auras (picked up by BloomNode).
 */
export function createBillboard(
  tex: LitTex,
  cols: number,
  rows: number,
  width: number,
  height: number,
  opts: BillboardOptions = {},
): SpriteRig {
  const yaw = uniform(0);
  const col = uniform(0);
  const flipU = uniform(0);
  const walking = uniform(0);
  const flash = uniform(0);
  const alert = uniform(0);
  const scaleX = uniform(1);
  const scaleY = uniform(1);
  const phase = uniform(Math.random() * 6.28);
  const tint = uniform(new Vector3(1, 1, 1));
  const [er, eg, eb] = opts.emissive ?? [0, 0, 0];
  const emissiveU = uniform(new Vector3(er, eg, eb));

  const colsN = float(cols);
  const rowsN = float(rows);
  const uSrc = mix(uv().x, float(1).sub(uv().x), flipU);
  const cycle = mod(time.mul(walking).mul(8.5).add(phase), rowsN);
  const row = floor(cycle);
  const atlasUv = vec2(
    uSrc.add(col).div(colsN),
    uv().y.add(rowsN.sub(row).sub(1)).div(rowsN),
  );

  const sampled = texture(tex.map, atlasUv);
  const baseRgb = sampled.rgb.mul(tint);

  // Tangent-space normal from derived normal atlas, flipped when mirrored horizontally,
  // then rotated around Y by billboard `yaw` and transformed into view space.
  const nRaw = texture(tex.normal, atlasUv).rgb.mul(2).sub(1);
  const nxFlipped = mix(nRaw.x, nRaw.x.negate(), flipU);
  const c = cos(yaw);
  const s = sin(yaw);
  const rnx = nxFlipped.mul(c).add(nRaw.z.mul(s));
  const rnz = nxFlipped.mul(s).negate().add(nRaw.z.mul(c));
  const viewNormal = normalize(transformNormalToView(vec3(rnx, nRaw.y, rnz)));

  // Wind sway for foliage billboards anchored at ground (uv.y == 0)
  const swayAmt = float(opts.sway ?? 0);
  const wind = sin(time.mul(2.3).add(phase).add(uv().y.mul(1.8)))
    .mul(uv().y.mul(uv().y))
    .mul(swayAmt);

  const breathe = float(1).add(sin(time.mul(2.2).add(phase)).mul(0.012));
  const hop = sin(time.mul(9.5).add(phase)).max(0).mul(walking).mul(0.05);
  const p = positionLocal;
  const x = p.x.mul(scaleX).add(sin(time.mul(38).add(phase)).mul(alert).mul(0.045)).add(wind);
  const y = p.y.mul(scaleY).mul(breathe).add(hop);
  const rx = x.mul(c).add(p.z.mul(s));
  const rz = x.mul(s).negate().add(p.z.mul(c));

  // HDR emissive glow: base tint lift (so sprites stay legible in deep shadow) +
  // status/aura glow + bright HDR hit flash + pulsing alert crimson/amber telegraph
  const alertPulse = alert.mul(float(0.55).add(sin(time.mul(24).add(phase)).mul(0.35)));
  const hitGlow = vec3(1.6, 1.35, 1.05).mul(flash);
  const alertGlow = vec3(1.35, 0.32, 0.16).mul(alertPulse);
  const ambientLift = baseRgb.mul(0.14);
  const finalEmissive = ambientLift.add(emissiveU.mul(sampled.rgb.add(0.25))).add(hitGlow).add(alertGlow);

  const mat = new MeshStandardNodeMaterial({
    roughness: opts.roughness ?? 0.74,
    metalness: opts.metalness ?? 0.12,
  });
  mat.colorNode = vec4(baseRgb, sampled.a);
  mat.normalNode = viewNormal;
  mat.emissiveNode = finalEmissive;
  mat.alphaTest = 0.45;
  mat.transparent = false;
  mat.side = FrontSide;
  mat.shadowSide = DoubleSide;
  mat.fog = true;
  mat.positionNode = vec3(rx, y, rz);

  const geo = new PlaneGeometry(width, height, 1, opts.sway ? 4 : 1);
  geo.translate(0, height / 2, 0);
  const mesh = new Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = opts.receiveShadow ?? true;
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
    emissive: emissiveU,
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
  threeColEnemy: boolean,
): { col: number; flip: number } {
  const toCam = Math.atan2(camX - x, camZ - z);
  const rel = Math.atan2(Math.sin(yaw - toCam), Math.cos(yaw - toCam));
  const a = Math.abs(rel);
  const flip = rel > 0 ? 1 : 0;
  if (threeColEnemy) {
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
  rig.flash.value = Math.max(0, rig.flash.value - dt * 3.8);
}
