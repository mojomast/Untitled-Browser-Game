import * as THREE from 'three/webgpu';
import { color, dot, float, mix, normalView, positionViewDirection, positionWorld, sin, smoothstep, uniform } from 'three/tsl';

export interface ActorMaterial {
  material: THREE.MeshToonNodeMaterial;
  flash: { value: number };
}

let ramp: THREE.DataTexture | null = null;

/** Shared 4-band toon ramp. Placeholder until a real gradient is painted. */
export function toonRamp(): THREE.DataTexture {
  if (ramp) return ramp;
  const tex = new THREE.DataTexture(new Uint8Array([48, 110, 176, 255]), 4, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  ramp = tex;
  return tex;
}

function rimNode(rimHex: string, strength: number) {
  const fresnel = float(1).sub(dot(normalView, positionViewDirection).saturate()).pow(3);
  return color(rimHex).mul(smoothstep(0.42, 0.78, fresnel).mul(strength));
}

/** Stone with big world-space blocks of shade, plus a cool rim so silhouettes survive the fog. */
export function createStone(hex: number): THREE.MeshToonNodeMaterial {
  const mat = new THREE.MeshToonNodeMaterial({ gradientMap: toonRamp(), color: hex });
  const cell = positionWorld.xz.mul(0.28).floor();
  const n = sin(cell.x.mul(12.9898).add(cell.y.mul(78.233))).mul(43758.5453).fract();
  const shade = mix(float(0.72), float(1), n);
  mat.colorNode = color(hex).mul(shade);
  mat.emissiveNode = rimNode('#9eb4d4', 0.22);
  return mat;
}

export function createToon(hex: number, rimHex = '#b7c6e6', rimStrength = 0.28): THREE.MeshToonNodeMaterial {
  const mat = new THREE.MeshToonNodeMaterial({ gradientMap: toonRamp(), color: hex });
  mat.colorNode = color(hex);
  mat.emissiveNode = rimNode(rimHex, rimStrength);
  return mat;
}

/** Per-actor material so a hit can flash just that body. */
export function createActor(hex: number, rimHex = '#c5d4ee'): ActorMaterial {
  const flash = uniform(0);
  const mat = new THREE.MeshToonNodeMaterial({ gradientMap: toonRamp(), color: hex });
  mat.colorNode = mix(color(hex), color('#fff4e4'), flash);
  mat.emissiveNode = rimNode(rimHex, 0.34).add(color('#fffaf2').mul(flash.mul(0.85)));
  return { material: mat, flash };
}

export function createEmissive(hex: string, intensity: number): THREE.MeshBasicNodeMaterial {
  const mat = new THREE.MeshBasicNodeMaterial();
  mat.colorNode = color('#000000');
  // Basic materials still run NodeMaterial's emissive output, which is what selective bloom reads.
  (mat as unknown as { emissiveNode: unknown }).emissiveNode = color(hex).mul(intensity);
  mat.fog = true;
  return mat;
}

/** Emissive that can be driven after the material is built (the ashen door's crack). */
export function createGlow(hex: string): { material: THREE.MeshBasicNodeMaterial; glow: { value: number } } {
  const glow = uniform(0.15);
  const mat = new THREE.MeshBasicNodeMaterial();
  mat.colorNode = color('#000000');
  (mat as unknown as { emissiveNode: unknown }).emissiveNode = color(hex).mul(glow);
  mat.fog = true;
  return { material: mat, glow };
}

export interface DecalMaterial {
  material: THREE.MeshBasicNodeMaterial;
  opacity: { value: number };
  tint: { value: THREE.Color };
}

export function createDecal(hex: string): DecalMaterial {
  const opacity = uniform(0.45);
  const tint = uniform(new THREE.Color(hex));
  const mat = new THREE.MeshBasicNodeMaterial();
  mat.colorNode = tint;
  mat.opacityNode = opacity;
  mat.transparent = true;
  mat.depthWrite = false;
  mat.fog = true;
  mat.polygonOffset = true;
  mat.polygonOffsetFactor = -2;
  mat.polygonOffsetUnits = -2;
  return { material: mat, opacity, tint };
}
