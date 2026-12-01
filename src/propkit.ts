import {
  BoxGeometry,
  BufferAttribute,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshStandardNodeMaterial,
  PointLight,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
} from 'three/webgpu';
import { attribute } from 'three/tsl';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { KITS, type Placement } from './scatter';

export type PropLayer = {
  group: Group;
  solids: { minX: number; maxX: number; minZ: number; maxZ: number }[];
  lights: PointLight[];
  update(t: number): void;
  dispose(): void;
};

type Part = { geometry: BufferGeometry; color: number; glow: number };

const TAU = Math.PI * 2;
const STONE = 0x737987;
const PALE_STONE = 0xa3a7ad;
const DARK_STONE = 0x454b59;
const IRON = 0x4d5563;
const WOOD = 0x765036;
const GOLD = 0xc79b45;

function part(geometry: BufferGeometry, color: number, glow = 0): Part {
  return { geometry, color, glow };
}

function box(
  width: number,
  height: number,
  depth: number,
  x: number,
  y: number,
  z: number,
  color: number,
  rotationY = 0,
  glow = 0,
): Part {
  const geometry = new BoxGeometry(width, height, depth);
  if (rotationY !== 0) geometry.rotateY(rotationY);
  geometry.translate(x, y, z);
  return part(geometry, color, glow);
}

function cylinder(
  top: number,
  bottom: number,
  height: number,
  segments: number,
  x: number,
  y: number,
  z: number,
  color: number,
  glow = 0,
): Part {
  const geometry = new CylinderGeometry(top, bottom, height, segments);
  geometry.translate(x, y, z);
  return part(geometry, color, glow);
}

function cone(
  radius: number,
  height: number,
  segments: number,
  x: number,
  y: number,
  z: number,
  color: number,
  glow = 0,
): Part {
  const geometry = new ConeGeometry(radius, height, segments);
  geometry.translate(x, y, z);
  return part(geometry, color, glow);
}

function stone(
  radius: number,
  x: number,
  y: number,
  z: number,
  color: number,
  stretchY = 1,
  glow = 0,
): Part {
  const geometry = new IcosahedronGeometry(radius, 0);
  geometry.scale(1, stretchY, 1);
  geometry.translate(x, y, z);
  return part(geometry, color, glow);
}

function dome(radius: number, x: number, y: number, z: number, color: number): Part {
  const geometry = new SphereGeometry(radius, 8, 3, 0, TAU, 0, Math.PI / 2);
  geometry.translate(x, y, z);
  return part(geometry, color);
}

function disc(radius: number, segments: number, x: number, y: number, z: number, color: number): Part {
  const geometry = new CircleGeometry(radius, segments);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(x, y, z);
  return part(geometry, color);
}

function ring(
  radius: number,
  tube: number,
  arc: number,
  x: number,
  y: number,
  z: number,
  color: number,
  rotationY = 0,
): Part {
  const geometry = new TorusGeometry(radius, tube, 4, 12, arc);
  if (rotationY !== 0) geometry.rotateY(rotationY);
  geometry.translate(x, y, z);
  return part(geometry, color);
}

function mergeParts(parts: Part[]): BufferGeometry {
  const prepared = parts.map((entry) => {
    const source = entry.geometry;
    const geometry = source.index === null ? source : source.toNonIndexed();
    if (geometry !== source) source.dispose();
    const count = geometry.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    const emissive = new Float32Array(count * 3);
    const color = new Color(entry.color);
    for (let index = 0; index < count; index += 1) {
      const offset = index * 3;
      colors[offset] = color.r;
      colors[offset + 1] = color.g;
      colors[offset + 2] = color.b;
      emissive[offset] = color.r * entry.glow;
      emissive[offset + 1] = color.g * entry.glow;
      emissive[offset + 2] = color.b * entry.glow;
    }
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
    geometry.setAttribute('propEmissive', new BufferAttribute(emissive, 3));
    return geometry;
  });
  const merged = mergeGeometries(prepared, false);
  for (const geometry of prepared) geometry.dispose();
  if (!merged) throw new Error('Could not merge prop geometry');
  merged.computeVertexNormals();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

const BUILDERS: Record<string, () => BufferGeometry> = {
  'pillar': () => mergeParts([
    cylinder(0.58, 0.64, 0.18, 8, 0, 0.09, 0, DARK_STONE),
    cylinder(0.36, 0.44, 1.85, 8, 0, 1.095, 0, STONE),
    cylinder(0.56, 0.44, 0.22, 8, 0, 2.1, 0, PALE_STONE),
    box(1, 0.14, 1, 0, 2.25, 0, STONE),
  ]),
  'broken_pillar': () => mergeParts([
    cylinder(0.58, 0.64, 0.18, 8, 0, 0.09, 0, DARK_STONE),
    cylinder(0.39, 0.45, 0.95, 7, 0, 0.65, 0, STONE),
    stone(0.39, 0.03, 1.16, 0, PALE_STONE, 0.45),
    stone(0.2, 0.5, 0.15, 0.18, STONE, 0.65),
  ]),
  'arch': () => mergeParts([
    box(0.52, 0.16, 0.62, -0.62, 0.08, 0, DARK_STONE),
    box(0.52, 0.16, 0.62, 0.62, 0.08, 0, DARK_STONE),
    box(0.32, 1.42, 0.42, -0.62, 0.79, 0, STONE),
    box(0.32, 1.42, 0.42, 0.62, 0.79, 0, STONE),
    ring(0.62, 0.18, Math.PI, 0, 1.48, 0, PALE_STONE),
    box(0.3, 0.28, 0.48, 0, 2.12, 0, DARK_STONE),
  ]),
  'banner': () => mergeParts([
    cylinder(0.1, 0.16, 0.12, 6, 0, 0.06, 0, DARK_STONE),
    cylinder(0.045, 0.065, 2.05, 6, 0, 1.08, 0, IRON),
    box(0.92, 0.06, 0.06, 0.37, 1.96, 0, GOLD),
    box(0.68, 0.88, 0.045, 0.39, 1.45, 0, 0x7f2942),
    box(0.18, 0.22, 0.055, 0.39, 1.48, 0.01, GOLD),
  ]),
  'brazier': () => mergeParts([
    cylinder(0.26, 0.34, 0.14, 8, 0, 0.07, 0, DARK_STONE),
    cylinder(0.09, 0.14, 0.62, 6, 0, 0.44, 0, IRON),
    cylinder(0.35, 0.2, 0.24, 8, 0, 0.86, 0, IRON),
    cone(0.23, 0.56, 6, 0, 1.21, 0, 0xff6b1f, 2.4),
    stone(0.12, 0, 1.08, 0, 0xffd56a, 1.5, 3),
  ]),
  'rubble': () => mergeParts([
    stone(0.27, -0.18, 0.17, 0.05, STONE, 0.65),
    stone(0.22, 0.18, 0.14, -0.12, DARK_STONE, 0.65),
    stone(0.17, 0.15, 0.11, 0.22, PALE_STONE, 0.65),
    stone(0.12, -0.3, 0.08, -0.24, STONE, 0.65),
  ]),
  'bones': () => mergeParts([
    box(0.66, 0.07, 0.09, 0, 0.07, 0, 0xd1c9ae, 0.55),
    box(0.58, 0.065, 0.08, 0.03, 0.1, 0, 0xb9b094, -0.75),
    stone(0.13, -0.24, 0.12, 0.16, 0xd8d0b8, 0.8),
    stone(0.08, 0.28, 0.08, -0.17, 0xc7bda1, 0.7),
  ]),
  'crate_stack': () => mergeParts([
    box(0.82, 0.7, 0.82, -0.27, 0.35, 0, WOOD, 0.05),
    box(0.76, 0.68, 0.76, 0.47, 0.34, 0.1, 0x68442f, -0.09),
    box(0.7, 0.64, 0.7, 0.04, 1, 0.02, 0x865d3b, 0.12),
    box(0.07, 0.72, 0.84, -0.27, 0.35, 0, 0x4f3427, 0.05),
    box(0.72, 0.07, 0.72, 0.04, 1, 0.02, 0x4f3427, 0.12),
  ]),
  'anvil': () => {
    const horn = part(new ConeGeometry(0.23, 0.55, 6), IRON);
    horn.geometry.rotateZ(-Math.PI / 2);
    horn.geometry.translate(0.66, 0.74, 0);
    return mergeParts([
      box(0.8, 0.18, 0.62, 0, 0.09, 0, DARK_STONE),
      box(0.42, 0.45, 0.4, 0, 0.4, 0, IRON),
      box(0.95, 0.22, 0.5, 0, 0.7, 0, 0x697382),
      horn,
      box(0.24, 0.035, 0.2, -0.2, 0.827, 0, 0x9aa4af),
    ]);
  },
  'chain_post': () => mergeParts([
    cylinder(0.18, 0.24, 0.12, 8, 0, 0.06, 0, DARK_STONE),
    cylinder(0.065, 0.09, 0.9, 6, 0, 0.55, 0, IRON),
    ring(0.11, 0.025, TAU, 0, 1.03, 0, 0x87909b),
    ring(0.1, 0.024, TAU, 0.16, 0.82, 0, IRON, Math.PI / 2),
    ring(0.1, 0.024, TAU, 0.29, 0.64, 0, 0x87909b),
  ]),
  'crystal_cluster': () => mergeParts([
    stone(0.34, 0, 0.13, 0, DARK_STONE, 0.45),
    cone(0.22, 1.05, 5, 0, 0.59, 0, 0x62d9ff, 1.65),
    cone(0.16, 0.72, 5, 0.25, 0.41, 0.08, 0x77aaff, 1.4),
    cone(0.13, 0.56, 5, -0.23, 0.33, 0.13, 0xa477ff, 1.5),
  ]),
  'statue': () => mergeParts([
    box(0.9, 0.22, 0.8, 0, 0.11, 0, DARK_STONE),
    box(0.18, 0.65, 0.2, -0.18, 0.53, 0, STONE),
    box(0.18, 0.65, 0.2, 0.18, 0.53, 0, STONE),
    cylinder(0.26, 0.38, 0.75, 6, 0, 1.02, 0, PALE_STONE),
    box(0.85, 0.16, 0.28, 0, 1.27, 0, STONE),
    stone(0.24, 0, 1.58, 0, PALE_STONE, 1.1),
    box(0.07, 1.15, 0.08, 0.47, 0.84, 0.1, IRON),
    box(0.3, 0.06, 0.09, 0.47, 1.2, 0.1, GOLD),
  ]),
  'gravestone': () => mergeParts([
    box(0.58, 0.12, 0.38, 0, 0.06, 0, DARK_STONE),
    box(0.45, 0.62, 0.18, 0, 0.4, 0, STONE),
    stone(0.23, 0, 0.72, 0, STONE, 0.65),
    box(0.055, 0.28, 0.025, 0, 0.48, 0.105, DARK_STONE),
    box(0.22, 0.055, 0.025, 0, 0.53, 0.105, DARK_STONE),
  ]),
  'mushroom': () => mergeParts([
    cylinder(0.07, 0.1, 0.32, 6, 0, 0.16, 0, 0xd8c9a8),
    dome(0.27, 0, 0.3, 0, 0x9a4f75),
    cylinder(0.05, 0.07, 0.23, 6, 0.25, 0.115, 0.08, 0xcdbd9e),
    dome(0.19, 0.25, 0.22, 0.08, 0x72508e),
    cylinder(0.04, 0.06, 0.18, 6, -0.22, 0.09, 0.13, 0xcdbd9e),
    dome(0.15, -0.22, 0.17, 0.13, 0xac6580),
  ]),
  'reed': () => mergeParts([
    cylinder(0.018, 0.028, 0.82, 5, 0, 0.41, 0, 0x557a46),
    cone(0.055, 0.2, 5, 0, 0.88, 0, 0x9b7443),
    cylinder(0.018, 0.026, 0.64, 5, 0.15, 0.32, 0.07, 0x66894e),
    cone(0.045, 0.17, 5, 0.15, 0.69, 0.07, 0xa17c49),
    cylinder(0.016, 0.025, 0.72, 5, -0.14, 0.36, 0.1, 0x4d7043),
    cone(0.05, 0.18, 5, -0.14, 0.77, 0.1, 0x8d693c),
  ]),
  'lily': () => mergeParts([
    disc(0.34, 10, 0, 0.025, 0, 0x477c57),
    disc(0.22, 9, 0.27, 0.03, 0.12, 0x5a9161),
    stone(0.1, 0, 0.1, 0, 0xe5a9ca, 0.55),
    stone(0.055, 0, 0.14, 0, 0xffd88a, 0.7),
  ]),
  'rune_stone': () => mergeParts([
    stone(0.38, 0, 0.25, 0, DARK_STONE, 0.7),
    box(0.48, 0.7, 0.22, 0, 0.43, 0, STONE),
    box(0.055, 0.38, 0.025, 0, 0.47, 0.125, 0x72ddff, 0, 1.5),
    box(0.24, 0.055, 0.025, 0, 0.53, 0.125, 0x72ddff, 0, 1.5),
    box(0.18, 0.045, 0.025, 0, 0.36, 0.125, 0x72ddff, 0, 1.5),
  ]),
  'candle_rack': () => mergeParts([
    cylinder(0.25, 0.32, 0.12, 8, 0, 0.06, 0, DARK_STONE),
    cylinder(0.055, 0.085, 0.84, 6, 0, 0.51, 0, IRON),
    box(0.86, 0.06, 0.07, 0, 0.9, 0, IRON),
    cylinder(0.055, 0.065, 0.3, 8, -0.3, 1.06, 0, 0xe5d6ae),
    cylinder(0.055, 0.065, 0.4, 8, 0, 1.11, 0, 0xf0e1ba),
    cylinder(0.055, 0.065, 0.25, 8, 0.3, 1.035, 0, 0xdacaa3),
    cone(0.055, 0.16, 6, -0.3, 1.29, 0, 0xffb33d, 2.8),
    cone(0.055, 0.16, 6, 0, 1.39, 0, 0xffc654, 2.8),
    cone(0.055, 0.16, 6, 0.3, 1.24, 0, 0xffa62e, 2.8),
  ]),
  'obelisk': () => mergeParts([
    box(0.9, 0.2, 0.9, 0, 0.1, 0, DARK_STONE),
    box(0.62, 0.25, 0.62, 0, 0.32, 0, STONE),
    cylinder(0.24, 0.4, 1.8, 4, 0, 1.3, 0, STONE, 0),
    cone(0.3, 0.5, 4, 0, 2.45, 0, PALE_STONE),
    box(0.07, 0.65, 0.025, 0, 1.35, 0.3, GOLD),
  ]),
};

const TALL_KINDS = new Set(['pillar', 'arch', 'statue', 'obelisk']);
const SOLID_KINDS = new Set(['pillar', 'broken_pillar', 'statue', 'crate_stack', 'anvil', 'obelisk']);
const LIGHT_SPECS: Record<string, { color: number; intensity: number; distance: number; y: number }> = {
  brazier: { color: 0xff8538, intensity: 6.5, distance: 8, y: 1.25 },
  crystal_cluster: { color: 0x66bfff, intensity: 4.5, distance: 7, y: 0.75 },
  candle_rack: { color: 0xffc46a, intensity: 3.5, distance: 6, y: 1.3 },
};
const PROP_RADII: Record<string, number> = {};
for (const kit of Object.values(KITS)) {
  for (const request of kit) {
    PROP_RADII[request.kind] = Math.max(PROP_RADII[request.kind] ?? 0, request.radius);
  }
}

function hash01(text: string, index: number): number {
  let hash = (2166136261 ^ Math.imul(index + 1, 0x9e3779b1)) >>> 0;
  for (let char = 0; char < text.length; char += 1) {
    hash ^= text.charCodeAt(char);
    hash = Math.imul(hash, 16777619);
  }
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x7feb352d);
  hash ^= hash >>> 15;
  return (hash >>> 0) / 4294967296;
}

export function buildPropLayer(
  placements: Placement[],
  opts: { tint?: number; quality?: string; lightBudget?: number },
): PropLayer {
  const group = new Group();
  group.name = 'prop-layer';
  const solids: PropLayer['solids'] = [];
  const lights: PointLight[] = [];
  const flickers: { light: PointLight; base: number; phase: number }[] = [];
  const geometries: BufferGeometry[] = [];
  const meshes: InstancedMesh[] = [];
  const byKind = new Map<string, Placement[]>();
  for (const placement of placements) {
    const existing = byKind.get(placement.kind);
    if (existing) existing.push(placement);
    else byKind.set(placement.kind, [placement]);
  }

  const material = new MeshStandardNodeMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.84,
    metalness: 0.08,
  });
  material.emissiveNode = attribute('propEmissive', 'vec3');

  const matrix = new Matrix4();
  const position = new Vector3();
  const rotation = new Quaternion();
  const scale = new Vector3();
  const up = new Vector3(0, 1, 0);
  const baseTint = new Color(opts.tint ?? 0xffffff);
  const instanceTint = new Color();
  const lowQuality = opts.quality === 'low';

  for (const [kind, items] of byKind) {
    const builder = BUILDERS[kind];
    if (!builder) continue;
    const geometry = builder();
    geometries.push(geometry);
    const mesh = new InstancedMesh(geometry, material, items.length);
    mesh.name = `prop:${kind}`;
    mesh.castShadow = !lowQuality && TALL_KINDS.has(kind);
    mesh.receiveShadow = !lowQuality;

    for (let index = 0; index < items.length; index += 1) {
      const placement = items[index];
      position.set(placement.x, 0, placement.z);
      rotation.setFromAxisAngle(up, placement.rot);
      scale.setScalar(placement.scale);
      matrix.compose(position, rotation, scale);
      mesh.setMatrixAt(index, matrix);
      instanceTint.copy(baseTint).multiplyScalar(0.84 + hash01(kind, index) * 0.22);
      mesh.setColorAt(index, instanceTint);

      const radius = PROP_RADII[kind];
      if (SOLID_KINDS.has(kind) && radius !== undefined) {
        const half = radius * placement.scale;
        solids.push({
          minX: placement.x - half,
          maxX: placement.x + half,
          minZ: placement.z - half,
          maxZ: placement.z + half,
        });
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
    meshes.push(mesh);
  }

  const requestedBudget = opts.lightBudget ?? 3;
  const lightBudget = Number.isFinite(requestedBudget) ? Math.max(0, Math.floor(requestedBudget)) : 3;
  const emitters = Object.keys(LIGHT_SPECS)
    .map((kind) => ({ kind, items: byKind.get(kind) ?? [], cursor: 0 }))
    .filter((entry) => entry.items.length > 0);
  while (lights.length < lightBudget && emitters.length > 0) {
    let added = false;
    for (const emitter of emitters) {
      if (lights.length >= lightBudget) break;
      const placement = emitter.items[emitter.cursor];
      if (!placement) continue;
      emitter.cursor += 1;
      const spec = LIGHT_SPECS[emitter.kind];
      const intensity = spec.intensity * placement.scale * (lowQuality ? 0.7 : 1);
      const light = new PointLight(spec.color, intensity, spec.distance, 1.8);
      light.position.set(placement.x, spec.y * placement.scale, placement.z);
      light.castShadow = false;
      group.add(light);
      lights.push(light);
      flickers.push({ light, base: intensity, phase: hash01(emitter.kind, emitter.cursor) * TAU });
      added = true;
    }
    if (!added) break;
  }

  let disposed = false;
  return {
    group,
    solids,
    lights,
    update(t: number): void {
      if (disposed) return;
      for (const flicker of flickers) {
        const wave = Math.sin(t * 7.3 + flicker.phase) * 0.06
          + Math.sin(t * 11.7 + flicker.phase * 1.7) * 0.04;
        flicker.light.intensity = flicker.base * (0.94 + wave);
      }
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      for (const mesh of meshes) mesh.dispose();
      for (const geometry of geometries) geometry.dispose();
      material.dispose();
      group.clear();
      lights.length = 0;
      solids.length = 0;
      flickers.length = 0;
    },
  };
}
