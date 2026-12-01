import {
  AdditiveBlending,
  Color,
  CylinderGeometry,
  DoubleSide,
  Mesh,
  MeshBasicNodeMaterial,
  MeshStandardNodeMaterial,
  RepeatWrapping,
} from 'three/webgpu';
import {
  abs,
  cos,
  float,
  floor,
  mix,
  normalMap,
  normalView,
  positionViewDirection,
  pow,
  sin,
  smoothstep,
  texture,
  time,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import type { LitTex } from './assets';

/**
 * Normal-mapped tiled PBR node material (`MeshStandardNodeMaterial`) for dungeon floors,
 * walls, pillars, and wooden crates. UV scale is applied in TSL because `Texture.repeat`
 * is not consistently honored across r187 node materials.
 */
export function tiledStandard(
  tex: LitTex,
  rx: number,
  ry: number,
  colorHex: number,
  roughness = 0.88,
  metalness = 0.04,
  normalStrength = 0.85,
): MeshStandardNodeMaterial {
  tex.map.wrapS = RepeatWrapping;
  tex.map.wrapT = RepeatWrapping;
  tex.normal.wrapS = RepeatWrapping;
  tex.normal.wrapT = RepeatWrapping;
  const tint = new Color(colorHex);
  const mat = new MeshStandardNodeMaterial({ roughness, metalness });
  const tiledUv = uv().mul(vec2(rx, ry));
  const sampled = texture(tex.map, tiledUv);
  mat.colorNode = sampled.rgb.mul(vec3(tint.r, tint.g, tint.b));
  mat.normalNode = normalMap(texture(tex.normal, tiledUv).rgb, vec2(normalStrength, normalStrength));
  return mat;
}

/**
 * Procedural HD-2D pixel-quantized animated water shader in TSL:
 * deep turquoise-sapphire bed, layered interference caustics, specular sparkle glints,
 * and pulsing stone-edge shoreline foam.
 */
export function createWaterMaterial(rx: number, ry: number): MeshStandardNodeMaterial {
  const res = vec2(Math.max(16, Math.round(rx * 18)), Math.max(16, Math.round(ry * 18)));
  const qUv = floor(uv().mul(res)).div(res);

  const w1 = sin(qUv.x.mul(24).add(qUv.y.mul(10)).add(time.mul(2.1)));
  const w2 = cos(qUv.y.mul(22).sub(qUv.x.mul(14)).sub(time.mul(1.7)));
  const w3 = sin(qUv.x.mul(38).sub(qUv.y.mul(30)).add(time.mul(3.1)));
  const ripple = w1.mul(0.5).add(w2.mul(0.5));
  const caustic = smoothstep(0.42, 0.92, ripple.mul(0.55).add(0.45));
  const glint = smoothstep(0.86, 0.98, w1.mul(w3).mul(0.5).add(0.5));

  // Shoreline foam around pool perimeter
  const edge = uv().x.min(float(1).sub(uv().x)).min(uv().y).min(float(1).sub(uv().y));
  const foamWave = sin(time.mul(2.8).add(qUv.x.mul(16)).add(qUv.y.mul(12))).mul(0.015);
  const foam = float(1).sub(smoothstep(0.02, 0.13, edge.add(foamWave)));

  const deep = vec3(0.06, 0.22, 0.36);
  const mid = vec3(0.12, 0.44, 0.58);
  const bright = vec3(0.55, 0.88, 0.96);

  const waterCol = mix(deep, mid, caustic).add(bright.mul(glint.mul(0.55)));
  const surface = mix(waterCol, vec3(0.82, 0.95, 1.0), foam.mul(0.65));

  const mat = new MeshStandardNodeMaterial({ roughness: 0.14, metalness: 0.2 });
  mat.colorNode = surface;
  mat.emissiveNode = vec3(0.12, 0.48, 0.68).mul(caustic.mul(0.45).add(0.14))
    .add(vec3(0.8, 1.15, 1.3).mul(glint.mul(0.65)))
    .add(vec3(0.32, 0.62, 0.78).mul(foam.mul(0.35)));
  return mat;
}

/**
 * Procedural HD-2D pixel-quantized molten magma/lava shader in TSL:
 * dark basalt crust plates separated by domain-warped glowing molten veins with
 * HDR emissive output (> 1.4) so BloomNode gives the Forge & Boss arena a fiery aura.
 */
export function createLavaMaterial(rx: number, ry: number): MeshStandardNodeMaterial {
  const res = vec2(Math.max(16, Math.round(rx * 16)), Math.max(16, Math.round(ry * 16)));
  const qUv = floor(uv().mul(res)).div(res);

  const warpX = sin(qUv.y.mul(15).add(time.mul(0.85))).mul(0.08);
  const warpY = cos(qUv.x.mul(13).sub(time.mul(0.7))).mul(0.08);
  const p = qUv.add(vec2(warpX, warpY));

  const f1 = sin(p.x.mul(18).add(time.mul(1.05)));
  const f2 = cos(p.y.mul(16).sub(time.mul(0.9)));
  const f3 = sin(p.x.mul(28).add(p.y.mul(22)).add(time.mul(1.5)));
  const ridge = abs(f1.add(f2));
  const vein = float(1).sub(smoothstep(0.18, 0.95, ridge));
  const hotCore = smoothstep(0.55, 0.95, vein.add(f3.mul(0.2)));
  const pulse = float(0.88).add(sin(time.mul(2.6).add(qUv.x.mul(9))).mul(0.16));

  const crust = vec3(0.14, 0.06, 0.05);
  const orange = vec3(1.15, 0.34, 0.06);
  const baseCol = mix(crust, orange, vein);

  const mat = new MeshStandardNodeMaterial({ roughness: 0.68, metalness: 0.08 });
  mat.colorNode = baseCol;
  mat.emissiveNode = vec3(1.85, 0.56, 0.1).mul(vein.mul(0.95).add(0.15)).mul(pulse)
    .add(vec3(2.4, 1.55, 0.38).mul(hotCore));
  return mat;
}

/**
 * Volumetric god-ray light shaft mesh using TSL Fresnel edge softening, animated
 * drifting dust bands, vertical attenuation, and additive HDR output for bloom.
 */
export function createGodRayShaft(
  radiusTop: number,
  radiusBottom: number,
  height: number,
  colorHex = 0xffe4a8,
  opacity = 0.18,
): Mesh {
  const geo = new CylinderGeometry(radiusTop, radiusBottom, height, 20, 1, true);
  const tint = new Color(colorHex);

  // Soft vertical taper so neither top nor floor intersection shows a hard edge
  const vFade = smoothstep(0.0, 0.26, uv().y).mul(float(1).sub(smoothstep(0.68, 1.0, uv().y)));
  // Fresnel softness so cylinder silhouette edges dissolve organically
  const ndotv = abs(normalView.dot(positionViewDirection));
  const fresnel = pow(ndotv, float(2.1));
  // Gentle scrolling light-beam bands
  const streakA = sin(uv().x.mul(18.85).add(time.mul(0.22))).mul(0.5).add(0.5);
  const streakB = sin(uv().x.mul(31.4).sub(uv().y.mul(5.0)).add(time.mul(0.45))).mul(0.5).add(0.5);
  const dust = float(0.62).add(streakA.mul(0.22)).add(streakB.mul(0.16));

  const alpha = vFade.mul(fresnel).mul(dust).mul(opacity);
  const hdrColor = vec3(tint.r, tint.g, tint.b).mul(1.25);

  const mat = new MeshBasicNodeMaterial();
  mat.colorNode = vec4(hdrColor, alpha);
  mat.transparent = true;
  mat.depthWrite = false;
  mat.blending = AdditiveBlending;
  mat.side = DoubleSide;
  mat.fog = false;

  const mesh = new Mesh(geo, mat);
  mesh.renderOrder = 4;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}
