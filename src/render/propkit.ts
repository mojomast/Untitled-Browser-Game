// Procedural low-poly prop kit for Little Fox Neon.
//
// Every prop is a few primitives merged into one vertex-coloured, flat-shaded geometry.
// buildPropLayer() then draws one InstancedMesh per kind with a single shared
// MeshStandardNodeMaterial, so a whole zone of dressing costs a handful of draws.
// This module is not wired into world.ts / game.ts yet (the later dressing slice does that).

import * as THREE from 'three/webgpu';
import type { Node } from 'three/webgpu';
import { attribute } from 'three/tsl';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Placement } from '../game/scatter';

type Vec3 = [number, number, number];

interface Xform {
  pos?: Vec3;
  rot?: Vec3;
  scale?: Vec3 | number;
}

interface Part {
  geo: THREE.BufferGeometry;
  hex: string;
  xf: Xform;
  emit?: string;
}

function part(geo: THREE.BufferGeometry, hex: string, xf: Xform = {}, emit?: string): Part {
  return { geo, hex, xf, emit };
}

/**
 * Bake one primitive into vertex colours (and an optional emissive channel).
 * Everything is converted to non-indexed first so the merged prop gets crisp
 * per-face normals, i.e. flat shading without a special material flag.
 */
function paint(src: THREE.BufferGeometry, hex: string, xf: Xform, emit?: string): THREE.BufferGeometry {
  const geo = src.index ? src.toNonIndexed() : src;

  const s = xf.scale ?? 1;
  if (typeof s === 'number') geo.scale(s, s, s);
  else geo.scale(s[0], s[1], s[2]);

  if (xf.rot) {
    geo.rotateX(xf.rot[0]);
    geo.rotateY(xf.rot[1]);
    geo.rotateZ(xf.rot[2]);
  }
  if (xf.pos) geo.translate(xf.pos[0], xf.pos[1], xf.pos[2]);

  const count = geo.getAttribute('position').count;
  const base = new THREE.Color(hex);
  const glow = new THREE.Color(emit ?? '#000000');
  const colors = new Float32Array(count * 3);
  const emissive = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const j = i * 3;
    colors[j] = base.r;
    colors[j + 1] = base.g;
    colors[j + 2] = base.b;
    emissive[j] = glow.r;
    emissive[j + 1] = glow.g;
    emissive[j + 2] = glow.b;
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('emissive', new THREE.Float32BufferAttribute(emissive, 3));
  return geo;
}

/** Merge a prop's parts into one geometry; callers build each kind exactly once. */
function build(parts: Part[]): THREE.BufferGeometry {
  const painted = parts.map((p) => paint(p.geo, p.hex, p.xf, p.emit));
  const merged = mergeGeometries(painted, false);
  for (const g of painted) g.dispose();
  if (!merged) return new THREE.BufferGeometry();
  merged.computeVertexNormals();
  return merged;
}

function mushroomParts(cx: number, cz: number, s: number, capHex: string): Part[] {
  return [
    part(new THREE.CylinderGeometry(0.05 * s, 0.09 * s, 0.3 * s, 5), '#f0e4cb', {
      pos: [cx, 0.15 * s, cz],
    }),
    part(new THREE.SphereGeometry(0.22 * s, 7, 4, 0, Math.PI * 2, 0, Math.PI * 0.6), capHex, {
      pos: [cx, 0.28 * s, cz],
      scale: [1, 0.65, 1],
    }),
  ];
}

/**
 * String-keyed builder table. Every kind referenced by KITS in ../game/scatter must
 * appear here; each adds exactly one merged low-poly geometry.
 */
const BUILDERS: Record<string, () => THREE.BufferGeometry> = {
  'mushroom': () => build(mushroomParts(0, 0, 1, '#d35450')),

  'toadstool_ring': () => {
    const parts: Part[] = [];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      parts.push(
        ...mushroomParts(
          Math.cos(a) * 0.58,
          Math.sin(a) * 0.58,
          i % 2 === 0 ? 0.62 : 0.5,
          i % 2 === 0 ? '#d35450' : '#e08a4c',
        ),
      );
    }
    return build(parts);
  },

  'fern': () => {
    const parts: Part[] = [];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      parts.push(
        part(new THREE.ConeGeometry(0.07, 0.72, 4), i % 2 === 0 ? '#4f9a5c' : '#68b46f', {
          pos: [Math.cos(a) * 0.16, 0.34, Math.sin(a) * 0.16],
          rot: [Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55],
          scale: [0.6, 1, 0.3],
        }),
      );
    }
    return build(parts);
  },

  'flower_patch': () => {
    const parts: Part[] = [];
    const petals = ['#f6a8c8', '#ffd46e', '#c8a6ff', '#ff9a76'];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const x = Math.cos(a) * (0.22 + (i % 3) * 0.08);
      const z = Math.sin(a) * (0.22 + (i % 3) * 0.08);
      const h = 0.3 + (i % 3) * 0.08;
      parts.push(part(new THREE.CylinderGeometry(0.015, 0.02, h, 4), '#4f9a5c', { pos: [x, h / 2, z] }));
      parts.push(
        part(new THREE.SphereGeometry(0.08, 6, 4), petals[i % petals.length], {
          pos: [x, h + 0.02, z],
          scale: [1, 0.6, 1],
        }),
      );
    }
    return build(parts);
  },

  'berry_bush': () => {
    const parts: Part[] = [
      part(new THREE.IcosahedronGeometry(0.46, 0), '#4d8a4f', { pos: [0, 0.42, 0], scale: [1.1, 0.9, 1] }),
      part(new THREE.IcosahedronGeometry(0.32, 0), '#5e9f58', { pos: [0.28, 0.5, -0.12], scale: [1, 0.85, 1] }),
      part(new THREE.IcosahedronGeometry(0.28, 0), '#417a45', { pos: [-0.26, 0.36, 0.16] }),
    ];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2.3;
      parts.push(
        part(new THREE.SphereGeometry(0.06, 5, 4), '#d8455a', {
          pos: [Math.cos(a) * 0.4, 0.35 + (i % 4) * 0.09, Math.sin(a) * 0.4],
        }),
      );
    }
    return build(parts);
  },

  'stump': () => {
    const parts: Part[] = [
      part(new THREE.CylinderGeometry(0.36, 0.46, 0.5, 8), '#8a5a3c', { pos: [0, 0.25, 0] }),
      part(new THREE.CylinderGeometry(0.31, 0.33, 0.05, 8), '#caa27a', { pos: [0, 0.52, 0] }),
    ];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      parts.push(
        part(new THREE.ConeGeometry(0.1, 0.32, 4), '#7a4e34', {
          pos: [Math.cos(a) * 0.38, 0.12, Math.sin(a) * 0.38],
          rot: [Math.PI * 0.5 * Math.sin(a), -a, Math.PI * 0.5 * Math.cos(a)],
        }),
      );
    }
    return build(parts);
  },

  'log': () =>
    build([
      part(new THREE.CylinderGeometry(0.22, 0.24, 1.2, 7), '#8a5a3c', {
        pos: [0, 0.24, 0],
        rot: [0, 0, Math.PI * 0.5],
      }),
      part(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 7), '#c9a075', {
        pos: [0.6, 0.24, 0],
        rot: [0, 0, Math.PI * 0.5],
      }),
      part(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 7), '#c9a075', {
        pos: [-0.6, 0.24, 0],
        rot: [0, 0, Math.PI * 0.5],
      }),
      part(new THREE.IcosahedronGeometry(0.22, 0), '#5c9a54', { pos: [0.1, 0.42, 0.05], scale: [1.4, 0.5, 1] }),
    ]),

  'mossy_rock': () =>
    build([
      part(new THREE.IcosahedronGeometry(0.5, 0), '#9aa0a6', { pos: [0, 0.34, 0], scale: [1.15, 0.8, 1] }),
      part(new THREE.IcosahedronGeometry(0.3, 0), '#6fae63', { pos: [-0.12, 0.56, 0.06], scale: [1.1, 0.45, 1.1] }),
      part(new THREE.IcosahedronGeometry(0.18, 0), '#7cbb6e', { pos: [0.34, 0.3, -0.22], scale: [1, 0.5, 1] }),
    ]),

  'reed': () => {
    const parts: Part[] = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const x = Math.cos(a) * 0.18;
      const z = Math.sin(a) * 0.18;
      const h = 0.9 + (i % 3) * 0.16;
      parts.push(
        part(new THREE.CylinderGeometry(0.015, 0.03, h, 4), i % 2 === 0 ? '#4f8f57' : '#6aa565', {
          pos: [x, h / 2, z],
          rot: [Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12],
        }),
      );
      parts.push(part(new THREE.ConeGeometry(0.05, 0.2, 4), '#8a6d3a', { pos: [x, h + 0.02, z] }));
    }
    return build(parts);
  },

  'lily_pad': () =>
    build([
      part(new THREE.CylinderGeometry(0.42, 0.42, 0.035, 10), '#5fa85f', {
        pos: [0, 0.02, 0],
        scale: [1, 1, 0.9],
      }),
      part(new THREE.CylinderGeometry(0.24, 0.24, 0.03, 10), '#78bf6e', { pos: [0.14, 0.035, -0.08] }),
      part(new THREE.SphereGeometry(0.09, 6, 4), '#ffd7ea', { pos: [-0.1, 0.09, 0.1], scale: [1, 0.6, 1] }),
      part(new THREE.SphereGeometry(0.045, 5, 3), '#ffe38a', { pos: [-0.1, 0.13, 0.1] }),
    ]),

  'cattail': () => {
    const parts: Part[] = [];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const x = Math.cos(a) * 0.16;
      const z = Math.sin(a) * 0.16;
      const h = 1.0 + (i % 2) * 0.2;
      parts.push(part(new THREE.CylinderGeometry(0.012, 0.022, h, 4), '#4c8552', { pos: [x, h / 2, z] }));
      parts.push(part(new THREE.CylinderGeometry(0.05, 0.05, 0.22, 6), '#6b4a2e', { pos: [x, h - 0.05, z] }));
    }
    return build(parts);
  },

  'root_arch': () =>
    build([
      part(new THREE.CylinderGeometry(0.13, 0.19, 1.2, 6), '#7a5238', {
        pos: [-0.58, 0.5, 0],
        rot: [0, 0, 0.45],
      }),
      part(new THREE.CylinderGeometry(0.13, 0.19, 1.2, 6), '#7a5238', {
        pos: [0.58, 0.5, 0],
        rot: [0, 0, -0.45],
      }),
      part(new THREE.CylinderGeometry(0.11, 0.13, 1.7, 6), '#8a6042', {
        pos: [0, 1.02, 0],
        rot: [0, 0, Math.PI * 0.5],
      }),
      part(new THREE.IcosahedronGeometry(0.18, 0), '#5c9a54', { pos: [-0.58, 1.02, 0.04], scale: [1.3, 0.5, 1] }),
      part(new THREE.IcosahedronGeometry(0.16, 0), '#69a85c', { pos: [0.5, 0.98, -0.03], scale: [1.2, 0.45, 1] }),
      part(new THREE.ConeGeometry(0.1, 0.3, 5), '#6b4a32', { pos: [-0.75, 0.12, 0], rot: [0, 0, 0.9] }),
    ]),

  'lantern_post': () =>
    build([
      part(new THREE.CylinderGeometry(0.05, 0.07, 1.5, 6), '#5b4636', { pos: [0, 0.75, 0] }),
      part(new THREE.CylinderGeometry(0.16, 0.2, 0.08, 6), '#6b5440', { pos: [0, 0.04, 0] }),
      part(new THREE.BoxGeometry(0.24, 0.3, 0.24), '#ffd27a', { pos: [0, 1.62, 0] }, '#ffc050'),
      part(new THREE.ConeGeometry(0.22, 0.18, 4), '#5b4636', { pos: [0, 1.86, 0], rot: [0, Math.PI * 0.25, 0] }),
      part(new THREE.ConeGeometry(0.05, 0.12, 4), '#5b4636', { pos: [0, 1.98, 0] }),
    ]),

  'wind_chime': () => {
    const parts: Part[] = [
      part(new THREE.CylinderGeometry(0.03, 0.04, 1.3, 5), '#6f5a45', { pos: [0, 0.65, 0] }),
      part(new THREE.BoxGeometry(0.5, 0.04, 0.04), '#8a6f52', { pos: [0, 1.28, 0] }),
      part(new THREE.BoxGeometry(0.04, 0.04, 0.4), '#8a6f52', { pos: [0, 1.28, 0] }),
    ];
    const cols = ['#d9c08a', '#b7d3d8', '#e0a9a0', '#b7d3a0'];
    for (let i = 0; i < 4; i++) {
      const x = -0.18 + i * 0.12;
      const h = 0.34 + (i % 2) * 0.12;
      parts.push(
        part(new THREE.CylinderGeometry(0.018, 0.018, h, 4), cols[i % cols.length], { pos: [x, 1.2 - h / 2, 0] }),
      );
      parts.push(part(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 5), '#8a6f52', { pos: [x, 1.22, 0] }));
    }
    return build(parts);
  },

  'pinwheel': () => {
    const parts: Part[] = [
      part(new THREE.CylinderGeometry(0.025, 0.035, 1.1, 5), '#8a6a4a', { pos: [0, 0.55, 0] }),
    ];
    const cols = ['#ef7f6e', '#f6c85f', '#6fc3c9', '#9b8ad8'];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      parts.push(
        part(new THREE.BoxGeometry(0.3, 0.09, 0.02), cols[i % cols.length], {
          pos: [Math.cos(a) * 0.16, 1.0 + Math.sin(a) * 0.16, 0.05],
          rot: [0, 0, a],
        }),
      );
    }
    parts.push(part(new THREE.SphereGeometry(0.05, 6, 4), '#f7e6b0', { pos: [0, 1.0, 0.08] }));
    return build(parts);
  },

  'kite_pole': () =>
    build([
      part(new THREE.CylinderGeometry(0.025, 0.04, 1.8, 5), '#8a6a4a', { pos: [0, 0.9, 0] }),
      part(new THREE.BoxGeometry(0.06, 0.06, 0.5), '#8a6a4a', { pos: [0, 1.7, 0] }),
      part(new THREE.OctahedronGeometry(0.3, 0), '#e07a5f', { pos: [0, 1.95, 0], scale: [0.7, 1.2, 0.15] }),
      part(new THREE.ConeGeometry(0.05, 0.5, 4), '#f2c14e', { pos: [0, 1.55, 0], rot: [Math.PI, 0, 0] }),
    ]),

  'ghost_lantern': () =>
    build([
      part(new THREE.TorusGeometry(0.22, 0.03, 5, 8), '#6f7c8c', {
        pos: [0, 1.25, 0],
        rot: [Math.PI * 0.5, 0, 0],
      }),
      part(new THREE.SphereGeometry(0.2, 8, 6), '#cfe6ff', {
        pos: [0, 1.05, 0],
        scale: [0.9, 1.15, 0.9],
      }, '#bfe3ff'),
      part(new THREE.ConeGeometry(0.07, 0.18, 4), '#8fa3b8', { pos: [0, 0.82, 0], rot: [Math.PI, 0, 0] }),
      part(new THREE.CylinderGeometry(0.01, 0.01, 0.14, 4), '#8fa3b8', { pos: [0, 0.72, 0] }),
    ]),

  'crystal': () => {
    const parts: Part[] = [];
    const cols = ['#7fe0e8', '#a78bfa', '#8fe8c0'];
    const defs = [
      { x: 0, z: 0, h: 0.7, r: 0.17, tilt: 0 },
      { x: 0.2, z: 0.1, h: 0.5, r: 0.12, tilt: 0.3 },
      { x: -0.18, z: 0.12, h: 0.45, r: 0.11, tilt: -0.35 },
      { x: 0.05, z: -0.2, h: 0.4, r: 0.1, tilt: 0.25 },
    ];
    for (let i = 0; i < defs.length; i++) {
      const d = defs[i];
      parts.push(
        part(
          new THREE.ConeGeometry(d.r, d.h, 5),
          cols[i % cols.length],
          { pos: [d.x, d.h / 2, d.z], rot: [d.tilt * 0.4, 0, d.tilt] },
          '#7fe0e8',
        ),
      );
    }
    parts.push(
      part(new THREE.IcosahedronGeometry(0.22, 0), '#6b7a86', { pos: [0, 0.1, 0], scale: [1.3, 0.45, 1.3] }),
    );
    return build(parts);
  },

  'bone_tree': () => {
    const parts: Part[] = [
      part(new THREE.CylinderGeometry(0.12, 0.22, 1.4, 6), '#6e665c', { pos: [0, 0.7, 0] }),
    ];
    const branches = [
      { x: 0.3, y: 1.3, rz: -0.8, h: 0.7, r: 0.06 },
      { x: -0.32, y: 1.5, rz: 0.9, h: 0.8, r: 0.055 },
      { x: 0.15, y: 1.7, rz: -0.45, h: 0.6, r: 0.05 },
      { x: -0.18, y: 1.9, rz: 0.5, h: 0.55, r: 0.045 },
    ];
    for (const b of branches) {
      parts.push(
        part(new THREE.CylinderGeometry(b.r * 0.4, b.r, b.h, 5), '#ded3bb', {
          pos: [b.x, b.y, 0],
          rot: [0, 0, b.rz],
        }),
      );
    }
    parts.push(
      part(new THREE.IcosahedronGeometry(0.4, 0), '#4a4550', { pos: [0.1, 2.15, 0], scale: [1.2, 0.7, 1] }),
    );
    return build(parts);
  },

  'stone_fox_statue': () =>
    build([
      part(new THREE.CylinderGeometry(0.42, 0.5, 0.24, 8), '#8d877c', { pos: [0, 0.12, 0] }),
      part(new THREE.BoxGeometry(0.5, 0.34, 0.28), '#b9b2a4', { pos: [0, 0.42, 0] }),
      part(new THREE.SphereGeometry(0.2, 7, 5), '#c4bdae', { pos: [0.02, 0.62, 0.02] }),
      part(new THREE.ConeGeometry(0.08, 0.18, 4), '#b9b2a4', { pos: [-0.08, 0.82, 0], rot: [0, 0, 0.15] }),
      part(new THREE.ConeGeometry(0.08, 0.18, 4), '#b9b2a4', { pos: [0.12, 0.82, 0], rot: [0, 0, -0.15] }),
      part(new THREE.ConeGeometry(0.12, 0.5, 5), '#a7a091', { pos: [-0.34, 0.4, 0], rot: [0, 0, 1.0] }),
      part(new THREE.CylinderGeometry(0.06, 0.08, 0.3, 5), '#a7a091', { pos: [0.14, 0.28, 0.1] }),
    ]),
};

/** Tall landmarks that are allowed to cast shadows (cheap props do not). */
const TALL = new Set(['stump', 'root_arch', 'lantern_post', 'bone_tree', 'stone_fox_statue', 'kite_pole']);

/** Kinds that drift gently; update() nudges a bounded number of their instances. */
const SWAY = new Set(['reed', 'fern', 'wind_chime', 'pinwheel']);

/** Blocking radius (before instance scale) for props the fox should not walk through. */
const BLOCK_RADIUS: Record<string, number> = {
  stump: 0.45,
  log: 0.55,
  mossy_rock: 0.52,
  berry_bush: 0.42,
  root_arch: 0.72,
  lantern_post: 0.16,
  bone_tree: 0.42,
  stone_fox_statue: 0.5,
  kite_pole: 0.14,
  crystal: 0.38,
};

interface EmissiveSpec {
  color: string;
  y: number;
  intensity: number;
  distance: number;
}

const EMISSIVE: Record<string, EmissiveSpec> = {
  lantern_post: { color: '#ffd27a', y: 1.62, intensity: 7, distance: 8 },
  crystal: { color: '#78e6ff', y: 0.45, intensity: 4, distance: 5 },
  ghost_lantern: { color: '#bcdcff', y: 1.05, intensity: 3.5, distance: 5 },
};

export type PropLayer = {
  group: THREE.Group;
  solids: { x: number; z: number; r: number }[];
  lights: THREE.PointLight[];
  update(t: number): void;
  dispose(): void;
};

interface SwayBase {
  x: number;
  y: number;
  z: number;
  rot: number;
  scale: number;
  phase: number;
}

interface SwayBucket {
  mesh: THREE.InstancedMesh;
  bases: SwayBase[];
}

interface LightCandidate {
  kind: string;
  x: number;
  y: number;
  z: number;
}

/**
 * Build one instanced prop layer from a scatter result.
 *
 * - One InstancedMesh per kind, one shared vertex-coloured MeshStandardNodeMaterial.
 * - Per-instance colour jitter (and optional global `tint`) via instanceColor.
 * - Tall kinds cast shadows; blocking kinds report circle solids.
 * - Emissive kinds get up to `lightBudget` PointLights (default 3).
 * - reeds/ferns/wind chimes/pinwheels sway in `update`, at most 64 instances per frame.
 */
export function buildPropLayer(
  placements: Placement[],
  opts: { tint?: number; lightBudget?: number; groundY?: (x: number, z: number) => number },
): PropLayer {
  const group = new THREE.Group();
  const groundY: (x: number, z: number) => number = opts.groundY ?? (() => 0);
  const tint = new THREE.Color(opts.tint ?? 0xffffff);

  const material = new THREE.MeshStandardNodeMaterial({
    roughness: 0.88,
    metalness: 0.03,
  });
  material.vertexColors = true;
  // Per-vertex glow channel (black for ordinary parts) keeps a single shared material.
  material.emissiveNode = attribute('emissive', 'vec3') as unknown as Node<'vec3'>;

  const solids: { x: number; z: number; r: number }[] = [];
  const lights: THREE.PointLight[] = [];
  const swayBuckets: SwayBucket[] = [];
  const lightCandidates: LightCandidate[] = [];
  const geoCache = new Map<string, THREE.BufferGeometry>();

  const byKind = new Map<string, Placement[]>();
  for (const p of placements) {
    const list = byKind.get(p.kind);
    if (list) list.push(p);
    else byKind.set(p.kind, [p]);
  }

  const dummy = new THREE.Object3D();
  const instanceColor = new THREE.Color();

  for (const [kind, list] of byKind) {
    const builder: (() => THREE.BufferGeometry) | undefined = BUILDERS[kind];
    if (!builder) continue;
    let geo = geoCache.get(kind);
    if (!geo) {
      geo = builder();
      geoCache.set(kind, geo);
    }

    const mesh = new THREE.InstancedMesh(geo, material, list.length);
    mesh.castShadow = TALL.has(kind);
    mesh.receiveShadow = true;

    const blockR: number | undefined = BLOCK_RADIUS[kind];
    const emissive: EmissiveSpec | undefined = EMISSIVE[kind];
    const sway = SWAY.has(kind);
    const bases: SwayBase[] = [];

    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const y = groundY(p.x, p.z);
      dummy.position.set(p.x, y, p.z);
      dummy.rotation.set(0, p.rot, 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      const jitter = 0.85 + 0.25 * ((i * 0.61803398875) % 1);
      instanceColor.copy(tint).multiplyScalar(jitter);
      mesh.setColorAt(i, instanceColor);

      if (blockR !== undefined) solids.push({ x: p.x, z: p.z, r: blockR * p.scale });
      if (sway) bases.push({ x: p.x, y, z: p.z, rot: p.rot, scale: p.scale, phase: (i * 1.61803398875) % (Math.PI * 2) });
      if (emissive) lightCandidates.push({ kind, x: p.x, y: y + emissive.y, z: p.z });
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    group.add(mesh);

    if (bases.length > 0) swayBuckets.push({ mesh, bases });
  }

  const lightBudget = Math.max(0, Math.floor(opts.lightBudget ?? 3));
  for (let i = 0; i < lightCandidates.length && lights.length < lightBudget; i++) {
    const c = lightCandidates[i];
    const spec = EMISSIVE[c.kind];
    const light = new THREE.PointLight(spec.color, spec.intensity, spec.distance, 2);
    light.position.set(c.x, c.y, c.z);
    light.castShadow = false;
    group.add(light);
    lights.push(light);
  }

  function update(t: number): void {
    let budget = 64;
    for (const bucket of swayBuckets) {
      if (budget <= 0) break;
      const count = Math.min(bucket.bases.length, budget);
      for (let i = 0; i < count; i++) {
        const b = bucket.bases[i];
        const angle = b.rot + Math.sin(t * 1.6 + b.phase) * 0.14;
        dummy.position.set(b.x, b.y, b.z);
        dummy.rotation.set(0, angle, 0);
        dummy.scale.setScalar(b.scale);
        dummy.updateMatrix();
        bucket.mesh.setMatrixAt(i, dummy.matrix);
      }
      bucket.mesh.instanceMatrix.needsUpdate = true;
      budget -= count;
    }
  }

  function dispose(): void {
    group.traverse((obj) => {
      if (obj instanceof THREE.InstancedMesh) obj.dispose();
    });
    for (const geo of geoCache.values()) geo.dispose();
    geoCache.clear();
    material.dispose();
    for (const light of lights) group.remove(light);
    lights.length = 0;
    solids.length = 0;
    group.clear();
  }

  return { group, solids, lights, update, dispose };
}
