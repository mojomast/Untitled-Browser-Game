import * as THREE from 'three/webgpu';
import { color, mix, positionWorld, sin, smoothstep, uniform, vec3 } from 'three/tsl';
import { WORLD } from './config';
import { distPointToSegment } from './math';
import type { GateFlags } from './collision';
import type { Player } from './player';

interface Brazier {
  x: number;
  z: number;
  lit: boolean;
  flame: THREE.Mesh;
  glow: ReturnType<typeof uniform>;
}

interface Boon {
  id: 'edge' | 'quick';
  x: number;
  z: number;
  mesh: THREE.Mesh;
}

function angDist(a: number, b: number): number {
  let d = Math.abs(a - b) % (Math.PI * 2);
  if (d > Math.PI) d = Math.PI * 2 - d;
  return d;
}

/**
 * One connected area: vestibule, arena, boss circle. Gate flags are a proposal
 * placeholder for "a gate or a puzzle" — light three braziers, then clear the pit.
 */
export class World {
  gate1 = 0;
  gate2 = 0;
  gate2Target = 0;
  offer = false;
  taken: 'edge' | 'quick' | null = null;

  readonly sun: THREE.DirectionalLight;
  readonly reticle: THREE.Mesh;
  readonly braziers: Brazier[] = [];
  readonly boons: Boon[] = [];

  private readonly gate1Group: THREE.Group;
  private readonly gate2Group: THREE.Group;
  private readonly time0 = performance.now();

  constructor(scene: THREE.Scene) {
    scene.add(new THREE.HemisphereLight(0x241434, 0x140806, 0.34));
    this.sun = new THREE.DirectionalLight(0xffe0c2, 0.62);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const cam = this.sun.shadow.camera;
    cam.near = 1;
    cam.far = 48;
    cam.left = -18;
    cam.right = 18;
    cam.top = 18;
    cam.bottom = -18;
    this.sun.shadow.bias = -0.00035;
    this.sun.shadow.normalBias = 0.04;
    scene.add(this.sun, this.sun.target);

    const floorMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.46, metalness: 0.18 });
    const n = sin(positionWorld.x.mul(0.7)).mul(sin(positionWorld.z.mul(0.55)));
    const crack = smoothstep(0.45, 0.82, n);
    const vein = smoothstep(0.55, 0.9, sin(positionWorld.x.mul(0.22).add(positionWorld.z.mul(0.18))));
    floorMat.colorNode = mix(color('#1c1016'), color('#4a2430'), crack);
    floorMat.emissiveNode = color('#ff4a18').mul(crack.mul(0.7)).add(color('#7a3dff').mul(vein.mul(0.45)));

    const base = new THREE.Mesh(
      new THREE.PlaneGeometry(90, 110),
      new THREE.MeshStandardNodeMaterial({ color: 0x0c060a, roughness: 1, metalness: 0 }),
    );
    base.rotation.x = -Math.PI / 2;
    base.position.set(0, -0.04, -2);
    base.receiveShadow = true;
    scene.add(base);

    this.addFloor(scene, floorMat, new THREE.PlaneGeometry(WORLD.vestibule.maxX - WORLD.vestibule.minX, WORLD.vestibule.maxZ - WORLD.vestibule.minZ), (WORLD.vestibule.minX + WORLD.vestibule.maxX) / 2, (WORLD.vestibule.minZ + WORLD.vestibule.maxZ) / 2);
    this.addFloor(scene, floorMat, new THREE.PlaneGeometry(6.2, WORLD.hall1.maxZ - WORLD.hall1.minZ), 0, (WORLD.hall1.minZ + WORLD.hall1.maxZ) / 2);
    this.addFloor(scene, floorMat, new THREE.CircleGeometry(WORLD.arena.r, 56), WORLD.arena.x, WORLD.arena.z);
    this.addFloor(scene, floorMat, new THREE.PlaneGeometry(6.2, WORLD.hall2.maxZ - WORLD.hall2.minZ), 0, (WORLD.hall2.minZ + WORLD.hall2.maxZ) / 2);
    this.addFloor(scene, floorMat, new THREE.CircleGeometry(WORLD.boss.r, 48), WORLD.boss.x, WORLD.boss.z);

    const wallMat = new THREE.MeshStandardNodeMaterial({ color: 0x1a1016, roughness: 0.82, metalness: 0.04 });
    wallMat.emissiveNode = color('#ff6a38').mul(smoothstep(2.5, 3.45, positionWorld.y).mul(0.85));

    this.boxWalls(scene, wallMat);
    this.ringWalls(scene, wallMat, WORLD.arena.x, WORLD.arena.z, WORLD.arena.r + 0.5, [0, Math.PI]);
    this.ringWalls(scene, wallMat, WORLD.boss.x, WORLD.boss.z, WORLD.boss.r + 0.5, [0]);

    for (const p of WORLD.pillars) {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(p.r, p.r * 1.08, 3.4, 8), wallMat);
      pillar.position.set(p.x, 1.7, p.z);
      pillar.castShadow = pillar.receiveShadow = true;
      scene.add(pillar);
    }

    const runeMat = new THREE.MeshBasicNodeMaterial();
    runeMat.colorNode = vec3(1, 0.35, 0.12).mul(1.6);
    runeMat.transparent = true;
    runeMat.opacity = 0.75;
    runeMat.depthWrite = false;
    for (const spot of [WORLD.arena, WORLD.boss]) {
      const rune = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.45, 40), runeMat);
      rune.rotation.x = -Math.PI / 2;
      rune.position.set(spot.x, 0.04, spot.z);
      scene.add(rune);
    }

    this.gate1Group = this.makeGate(scene);
    this.gate1Group.position.set(0, 0, WORLD.gate1Z);
    this.gate2Group = this.makeGate(scene);
    this.gate2Group.position.set(0, 0, WORLD.gate2Z);

    for (const b of WORLD.braziers) this.braziers.push(this.makeBrazier(scene, b.x, b.z));
    for (const b of WORLD.boons) this.boons.push(this.makeBoon(scene, b.id, b.x, b.z));

    const reticleGeo = new THREE.RingGeometry(0.26, 0.36, 20);
    reticleGeo.rotateX(-Math.PI / 2);
    const reticleMat = new THREE.MeshBasicNodeMaterial();
    reticleMat.colorNode = vec3(1, 0.82, 0.5);
    reticleMat.transparent = true;
    reticleMat.opacity = 0.75;
    reticleMat.depthWrite = false;
    this.reticle = new THREE.Mesh(reticleGeo, reticleMat);
    this.reticle.position.y = 0.06;
    scene.add(this.reticle);
  }

  private addFloor(scene: THREE.Scene, mat: THREE.Material, geo: THREE.BufferGeometry, x: number, z: number): void {
    if (geo instanceof THREE.PlaneGeometry) geo.rotateX(-Math.PI / 2);
    else geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0.02, z);
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  private boxWalls(scene: THREE.Scene, mat: THREE.Material): void {
    const v = WORLD.vestibule;
    const h = 3.5;
    const t = 0.8;
    const add = (x: number, z: number, w: number, d: number) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.set(x, h / 2, z);
      mesh.castShadow = mesh.receiveShadow = true;
      scene.add(mesh);
    };
    const cx = (v.minX + v.maxX) / 2;
    const width = v.maxX - v.minX;
    add(cx, v.maxZ + t / 2, width + t, t);
    add(v.minX - t / 2, (v.minZ + v.maxZ) / 2, t, v.maxZ - v.minZ);
    add(v.maxX + t / 2, (v.minZ + v.maxZ) / 2, t, v.maxZ - v.minZ);
    const gap = 2.5;
    const side = (width / 2 - gap) / 2;
    const sideCenter = gap + side / 2 + 0.1;
    add(-sideCenter, v.minZ - t / 2, side, t);
    add(sideCenter, v.minZ - t / 2, side, t);

    const hall = (z0: number, z1: number) => {
      const len = Math.abs(z1 - z0);
      const zc = (z0 + z1) / 2;
      add(2.85, zc, t, len);
      add(-2.85, zc, t, len);
    };
    hall(13.4, 19.2);
    hall(-19.4, -13.4);
  }

  private ringWalls(scene: THREE.Scene, mat: THREE.Material, cx: number, cz: number, r: number, gaps: number[]): void {
    const count = 36;
    const height = 3.5;
    const thick = 0.9;
    const arc = (Math.PI * 2 * r) / count;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      if (gaps.some((g) => angDist(a, g) < 0.36)) continue;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(arc * 1.16, height, thick), mat);
      mesh.position.set(cx + Math.sin(a) * r, height / 2, cz + Math.cos(a) * r);
      mesh.lookAt(cx, height / 2, cz);
      mesh.castShadow = mesh.receiveShadow = true;
      scene.add(mesh);
    }
  }

  private makeGate(scene: THREE.Scene): THREE.Group {
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardNodeMaterial({ color: 0x2a1418, roughness: 0.4, metalness: 0.45, emissive: new THREE.Color('#ff5a2a'), emissiveIntensity: 0.8 });
    for (let i = 0; i < 6; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.15, 0.12), mat);
      bar.position.set((i - 2.5) * 0.72, 1.55, 0);
      bar.castShadow = true;
      group.add(bar);
    }
    const top = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.16, 0.16), mat);
    top.position.set(0, 3.15, 0);
    group.add(top);
    scene.add(group);
    return group;
  }

  private makeBrazier(scene: THREE.Scene, x: number, z: number): Brazier {
    const bowl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.7, 0.7, 8),
      new THREE.MeshStandardNodeMaterial({ color: 0x3a2a32, roughness: 0.7, metalness: 0.2 }),
    );
    bowl.position.set(x, 0.35, z);
    bowl.castShadow = true;
    scene.add(bowl);
    const glow = uniform(0.25);
    const flameMat = new THREE.MeshBasicNodeMaterial();
    flameMat.colorNode = vec3(1, 0.5, 0.12).mul(glow);
    flameMat.transparent = true;
    flameMat.depthWrite = false;
    flameMat.blending = THREE.AdditiveBlending;
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.7, 6), flameMat);
    flame.position.set(x, 1.05, z);
    scene.add(flame);
    return { x, z, lit: false, flame, glow };
  }

  private makeBoon(scene: THREE.Scene, id: 'edge' | 'quick', x: number, z: number): Boon {
    const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.25, metalness: 0.4 });
    mat.emissiveNode = id === 'edge' ? color('#ff7a2a').mul(2.2) : color('#b06bff').mul(2.2);
    mat.colorNode = id === 'edge' ? color('#ffb080') : color('#d2b0ff');
    const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), mat);
    mesh.position.set(x, 0.9, z);
    mesh.visible = false;
    scene.add(mesh);
    return { id, x, z, mesh };
  }

  flags(): GateFlags {
    return { gate1: this.gate1 > 0.82, gate2: this.gate2 > 0.82 };
  }

  get gate1Open(): boolean {
    return this.gate1 > 0.82;
  }

  get gate2Open(): boolean {
    return this.gate2 > 0.82;
  }

  allLit(): boolean {
    return this.braziers.every((b) => b.lit);
  }

  offerBoons(): void {
    this.offer = true;
    for (const boon of this.boons) boon.mesh.visible = true;
  }

  openGate2(): void {
    this.gate2Target = 1;
  }

  /** Returns how many braziers just caught, and a boon id if one was taken. */
  update(dt: number, player: Player): { lit: number; boon: 'edge' | 'quick' | null } {
    const time = (performance.now() - this.time0) / 1000;
    const target1 = this.allLit() ? 1 : 0;
    this.gate1 = approach(this.gate1, target1, dt / 0.55);
    this.gate2 = approach(this.gate2, this.gate2Target, dt / 0.55);
    this.gate1Group.position.y = -3.6 * this.gate1;
    this.gate2Group.position.y = -3.6 * this.gate2;

    let lit = 0;
    for (const b of this.braziers) {
      b.glow.value = b.lit ? 3.1 + Math.sin(time * 7 + b.x) * 0.25 : 0.22;
      b.flame.scale.setScalar(b.lit ? 1 + Math.sin(time * 6 + b.z) * 0.08 : 0.35);
      if (b.lit || !player.strike.active) continue;
      const body = Math.hypot(player.x - b.x, player.z - b.z);
      const swing = distPointToSegment(b.x, b.z, player.strike.ax, player.strike.az, player.strike.bx, player.strike.bz);
      if (Math.min(body, swing) < 1.7) {
        b.lit = true;
        lit += 1;
      }
    }

    let boon: 'edge' | 'quick' | null = null;
    if (this.offer && !this.taken) {
      for (const b of this.boons) {
        b.mesh.rotation.y += dt * 1.6;
        b.mesh.position.y = 0.85 + Math.sin(time * 2 + b.x) * 0.12;
        if (Math.hypot(player.x - b.x, player.z - b.z) < 1.15) {
          this.taken = b.id;
          this.offer = false;
          boon = b.id;
          for (const other of this.boons) other.mesh.visible = false;
          break;
        }
      }
    }
    return { lit, boon };
  }

  updateSun(x: number, z: number): void {
    this.sun.position.set(x + 8, 18, z + 6);
    this.sun.target.position.set(x, 0, z);
    this.sun.shadow.camera.updateProjectionMatrix();
  }

  reset(): void {
    this.gate1 = 0;
    this.gate2 = 0;
    this.gate2Target = 0;
    this.offer = false;
    this.taken = null;
    for (const b of this.braziers) b.lit = false;
    for (const b of this.boons) b.mesh.visible = false;
  }
}

function approach(current: number, target: number, amount: number): number {
  if (current < target) return Math.min(target, current + amount);
  if (current > target) return Math.max(target, current - amount);
  return current;
}
