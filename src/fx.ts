import * as THREE from 'three/webgpu';
import { createDecal, createEmissive, type DecalMaterial } from './materials';

export type BurstKind = 'hit' | 'block' | 'fire' | 'hurt' | 'dust';

const BURST_HEX: Record<BurstKind, string> = {
  hit: '#ffd2a4',
  block: '#d5e4ff',
  fire: '#ff9a3c',
  hurt: '#ff5a3a',
  dust: '#d9d0c4',
};

interface Mote {
  mesh: THREE.Mesh;
  life: number;
  max: number;
  vx: number;
  vy: number;
  vz: number;
  mats: Record<BurstKind, THREE.MeshBasicNodeMaterial>;
}

interface Decal {
  root: THREE.Group;
  opacity: { value: number };
  tint: { value: THREE.Color };
}

export interface Telegraph {
  x: number;
  z: number;
  yaw: number;
  progress: number;
  range: number;
}

/**
 * Cosmetic sparks and ground telegraphs. Gameplay does not read these.
 * Sparks step with sim time so they hang during hitstop.
 */
export class Fx {
  private readonly motes: Mote[] = [];
  private readonly narrow: Decal;
  private readonly wide: Decal;
  private readonly circle: Decal;
  private readonly lineA: Decal;
  private readonly lineB: Decal;

  constructor(scene: THREE.Scene) {
    const geo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
    const mats = {
      hit: createEmissive(BURST_HEX.hit, 3.4),
      block: createEmissive(BURST_HEX.block, 2.6),
      fire: createEmissive(BURST_HEX.fire, 3.6),
      hurt: createEmissive(BURST_HEX.hurt, 3.2),
      dust: createEmissive(BURST_HEX.dust, 1.4),
    };
    for (const mat of Object.values(mats)) {
      mat.transparent = true;
      mat.depthWrite = false;
      mat.blending = THREE.AdditiveBlending;
    }
    for (let i = 0; i < 48; i++) {
      const mat = mats.hit;
      mat.transparent = true;
      mat.depthWrite = false;
      mat.blending = THREE.AdditiveBlending;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      scene.add(mesh);
      this.motes.push({ mesh, life: 0, max: 1, vx: 0, vy: 0, vz: 0, mats });
    }
    this.narrow = makeArc(scene, 0.9, '#ffb15a');
    this.wide = makeArc(scene, 1.15, '#ff6a3c');
    this.circle = makeCircle(scene);
    this.lineA = makeLine(scene, '#ffb15a');
    this.lineB = makeLine(scene, '#ff6a3c');
  }

  burst(x: number, z: number, kind: BurstKind, count = 8): void {
    let left = count;
    for (const mote of this.motes) {
      if (left <= 0) break;
      if (mote.life > 0) continue;
      left--;
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.5 + Math.random() * (kind === 'dust' ? 2 : 4.5);
      mote.life = 0.28 + Math.random() * 0.22;
      mote.max = mote.life;
      mote.vx = Math.cos(angle) * speed;
      mote.vz = Math.sin(angle) * speed;
      mote.vy = kind === 'dust' ? 0.4 + Math.random() : 1.6 + Math.random() * 2.4;
      mote.mesh.material = mote.mats[kind];
      mote.mesh.visible = true;
      mote.mesh.position.set(x, kind === 'dust' ? 0.15 : 0.45, z);
      mote.mesh.scale.setScalar(kind === 'dust' ? 0.65 : kind === 'block' ? 0.8 : 1);
    }
  }

  step(dt: number): void {
    for (const mote of this.motes) {
      if (mote.life <= 0) continue;
      mote.life -= dt;
      mote.vy -= 9 * dt;
      mote.mesh.position.x += mote.vx * dt;
      mote.mesh.position.z += mote.vz * dt;
      mote.mesh.position.y = Math.max(0.05, mote.mesh.position.y + mote.vy * dt);
      if (mote.mesh.position.y <= 0.05) mote.vy *= -0.25;
      if (mote.life <= 0) mote.mesh.visible = false;
    }
  }

  knightSlash(info: Telegraph | null): void {
    showArc(this.narrow, info);
  }

  knightBash(info: Telegraph | null): void {
    showLine(this.lineA, info, 0.7);
  }

  bossSweep(info: Telegraph | null): void {
    showArc(this.wide, info);
  }

  bossDash(info: Telegraph | null): void {
    showLine(this.lineB, info, 0.55);
  }

  bossSlam(info: Telegraph | null): void {
    if (!info) {
      this.circle.root.visible = false;
      return;
    }
    this.circle.root.visible = true;
    this.circle.root.position.set(info.x, 0.07, info.z);
    this.circle.root.scale.setScalar(Math.max(0.2, info.range * info.progress));
    paint(this.circle, info.progress, '#ffb15a', '#ff4a2a');
  }
}

function makeArc(scene: THREE.Scene, half: number, hex: string): Decal {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  // Opens toward -Y so a -90° X rotation lays it toward +Z, the actor's forward.
  shape.absarc(0, 0, 1, -Math.PI / 2 - half, -Math.PI / 2 + half, false);
  shape.lineTo(0, 0);
  const geo = new THREE.ShapeGeometry(shape, 14);
  return placeDecal(scene, geo, hex, true);
}

function makeCircle(scene: THREE.Scene): Decal {
  const geo = new THREE.CircleGeometry(1, 28);
  return placeDecal(scene, geo, '#ff6a3c', true);
}

function makeLine(scene: THREE.Scene, hex: string): Decal {
  const geo = new THREE.BoxGeometry(1, 0.05, 1);
  const decal = placeDecal(scene, geo, hex, false);
  decal.root.children[0].position.z = 0.5;
  return decal;
}

function placeDecal(scene: THREE.Scene, geo: THREE.BufferGeometry, hex: string, layFlat: boolean): Decal {
  const made: DecalMaterial = createDecal(hex);
  const mesh = new THREE.Mesh(geo, made.material);
  mesh.renderOrder = 2;
  const root = new THREE.Group();
  if (layFlat) {
    const tilt = new THREE.Group();
    tilt.rotation.x = -Math.PI / 2;
    tilt.add(mesh);
    root.add(tilt);
  } else {
    root.add(mesh);
  }
  root.visible = false;
  scene.add(root);
  return { root, opacity: made.opacity, tint: made.tint };
}

function showArc(decal: Decal, info: Telegraph | null): void {
  if (!info) {
    decal.root.visible = false;
    return;
  }
  decal.root.visible = true;
  decal.root.position.set(info.x, 0.06, info.z);
  decal.root.rotation.y = info.yaw;
  const grow = 0.72 + 0.28 * info.progress;
  decal.root.scale.setScalar(info.range * grow);
  paint(decal, info.progress, '#e7c27a', '#ff4d32');
}

function showLine(decal: Decal, info: Telegraph | null, width: number): void {
  if (!info) {
    decal.root.visible = false;
    return;
  }
  decal.root.visible = true;
  decal.root.position.set(info.x, 0.06, info.z);
  decal.root.rotation.y = info.yaw;
  decal.root.scale.set(width, 1, Math.max(0.3, info.range * info.progress));
  paint(decal, info.progress, '#e7c27a', '#ff4d32');
}

function paint(decal: Decal, progress: number, from: string, to: string): void {
  const hot = progress > 0.82;
  decal.tint.value.set(hot ? '#fff6ea' : progress > 0.55 ? to : from);
  decal.opacity.value = 0.16 + progress * 0.55;
}
