import * as THREE from 'three/webgpu';
import type { UniformNode } from 'three/webgpu';
import { uniform, vec3 } from 'three/tsl';

interface SparkBit {
  mesh: THREE.Mesh;
  colorU: UniformNode<'color', THREE.Color>;
  life: number;
  maxLife: number;
  vx: number;
  vy: number;
  vz: number;
}

interface ShockRing {
  mesh: THREE.Mesh;
  colorU: UniformNode<'color', THREE.Color>;
  opacityU: UniformNode<'float', number>;
  life: number;
  maxLife: number;
  maxRadius: number;
}

interface BoltArc {
  mesh: THREE.Mesh;
  colorU: UniformNode<'color', THREE.Color>;
  life: number;
  maxLife: number;
}

/**
 * Emissive combat & magic VFX pool (contributes to selective MRT bloom).
 * Includes colored spark bursts, expanding spell/parry shockwaves, and lightning arcs.
 */
export class Sparks {
  private bits: SparkBit[] = [];
  private rings: ShockRing[] = [];
  private bolts: BoltArc[] = [];
  private bitCursor = 0;
  private ringCursor = 0;
  private boltCursor = 0;
  reducedFlash = false;

  constructor(scene: THREE.Scene, count = 48) {
    const geo = new THREE.OctahedronGeometry(0.08, 0);
    for (let i = 0; i < count; i++) {
      const colorU = uniform(new THREE.Color('#fff3cf'));
      const mat = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0 });
      mat.colorNode = vec3(0, 0, 0);
      mat.emissiveNode = colorU.mul(1.9);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      scene.add(mesh);
      this.bits.push({ mesh, colorU, life: 0, maxLife: 0.35, vx: 0, vy: 0, vz: 0 });
    }

    const ringGeo = new THREE.RingGeometry(0.76, 1.0, 28);
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 10; i++) {
      const colorU = uniform(new THREE.Color('#aef0ff'));
      const opacityU = uniform(0);
      const mat = new THREE.MeshStandardNodeMaterial({
        transparent: true,
        depthWrite: false,
        roughness: 1,
        metalness: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
      mat.colorNode = vec3(0, 0, 0);
      mat.emissiveNode = colorU.mul(opacityU.mul(2.1));
      mat.opacityNode = opacityU;
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 3;
      scene.add(mesh);
      this.rings.push({ mesh, colorU, opacityU, life: 0, maxLife: 0.3, maxRadius: 2 });
    }

    const boltGeo = new THREE.BoxGeometry(0.09, 0.09, 1);
    for (let i = 0; i < 8; i++) {
      const colorU = uniform(new THREE.Color('#d8b0ff'));
      const mat = new THREE.MeshStandardNodeMaterial({
        transparent: true,
        depthWrite: false,
        roughness: 1,
        metalness: 0,
        blending: THREE.AdditiveBlending,
      });
      mat.colorNode = vec3(0, 0, 0);
      mat.emissiveNode = colorU.mul(2.5);
      const mesh = new THREE.Mesh(boltGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 4;
      scene.add(mesh);
      this.bolts.push({ mesh, colorU, life: 0, maxLife: 0.16 });
    }
  }

  burst(x: number, y: number, z: number, n = 6, hex = '#fff3cf'): void {
    const count = this.reducedFlash ? Math.max(2, Math.ceil(n * 0.6)) : n;
    for (let i = 0; i < count; i++) {
      const bit = this.bits[this.bitCursor];
      this.bitCursor = (this.bitCursor + 1) % this.bits.length;
      bit.maxLife = 0.28 + Math.random() * 0.2;
      bit.life = bit.maxLife;
      bit.colorU.value.set(hex);
      bit.mesh.visible = true;
      bit.mesh.position.set(x, y, z);
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.6 + Math.random() * 3.4;
      bit.vx = Math.cos(ang) * spd;
      bit.vy = 1.7 + Math.random() * 2.8;
      bit.vz = Math.sin(ang) * spd;
    }
  }

  ring(x: number, z: number, maxRadius: number, hex = '#aef0ff', duration = 0.34): void {
    const r = this.rings[this.ringCursor];
    this.ringCursor = (this.ringCursor + 1) % this.rings.length;
    r.life = duration;
    r.maxLife = duration;
    r.maxRadius = maxRadius;
    r.colorU.value.set(hex);
    r.opacityU.value = this.reducedFlash ? 0.48 : 0.85;
    r.mesh.position.set(x, 0.08, z);
    r.mesh.scale.setScalar(0.25);
    r.mesh.visible = true;
  }

  bolt(x0: number, z0: number, x1: number, z1: number, hex = '#d8b0ff'): void {
    const b = this.bolts[this.boltCursor];
    this.boltCursor = (this.boltCursor + 1) % this.bolts.length;
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.max(0.2, Math.hypot(dx, dz));
    b.life = 0.17;
    b.maxLife = 0.17;
    b.colorU.value.set(hex);
    b.mesh.position.set((x0 + x1) * 0.5, 0.72, (z0 + z1) * 0.5);
    b.mesh.rotation.set(0, Math.atan2(dx, dz), 0);
    b.mesh.scale.set(1, 1, len);
    b.mesh.visible = true;
  }

  update(dt: number): void {
    if (dt <= 0) return;
    for (const bit of this.bits) {
      if (bit.life <= 0) continue;
      bit.life -= dt;
      bit.vy -= 9.5 * dt;
      bit.mesh.position.x += bit.vx * dt;
      bit.mesh.position.y = Math.max(0.05, bit.mesh.position.y + bit.vy * dt);
      bit.mesh.position.z += bit.vz * dt;
      bit.mesh.rotation.x += dt * 7;
      bit.mesh.rotation.y += dt * 5;
      const ratio = Math.max(0, bit.life / bit.maxLife);
      bit.mesh.scale.setScalar(0.25 + ratio * 1.05);
      if (bit.life <= 0) bit.mesh.visible = false;
    }

    for (const r of this.rings) {
      if (r.life <= 0) continue;
      r.life -= dt;
      const u = 1 - Math.max(0, r.life / r.maxLife);
      const ease = 1 - (1 - u) * (1 - u);
      r.mesh.scale.setScalar(0.25 + ease * r.maxRadius);
      r.opacityU.value = (1 - u) * (this.reducedFlash ? 0.45 : 0.88);
      if (r.life <= 0) r.mesh.visible = false;
    }

    for (const b of this.bolts) {
      if (b.life <= 0) continue;
      b.life -= dt;
      const ratio = Math.max(0, b.life / b.maxLife);
      b.mesh.scale.x = 0.3 + ratio * 1.1;
      b.mesh.scale.y = 0.3 + ratio * 1.1;
      if (b.life <= 0) b.mesh.visible = false;
    }
  }
}
