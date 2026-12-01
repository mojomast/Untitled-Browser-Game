import {
  AdditiveBlending,
  Mesh,
  MeshBasicNodeMaterial,
  OctahedronGeometry,
  SphereGeometry,
  type Scene,
} from 'three/webgpu';
import { float, sin, time, vec3, vec4 } from 'three/tsl';
import { hitsAny, type AABB } from './collision';

export type ProjectileOwner = 'player' | 'enemy';
export type ProjectileKind = 'javelin' | 'firebolt' | 'ember';

export type Projectile = {
  id: number;
  owner: ProjectileOwner;
  kind: ProjectileKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  r: number;
  damage: number;
  life: number;
  pierce: number;
  bounces: number;
  deflected: boolean;
  hitIds: Set<number>;
  mesh: Mesh;
};

let nextProjId = 1;

export class ProjectileManager {
  readonly list: Projectile[] = [];
  private scene: Scene;
  private javelinGeo = new OctahedronGeometry(0.24, 0);
  private boltGeo = new SphereGeometry(0.24, 10, 10);
  private javelinMat: MeshBasicNodeMaterial;
  private boltMat: MeshBasicNodeMaterial;
  private emberMat: MeshBasicNodeMaterial;
  private deflectedMat: MeshBasicNodeMaterial;

  constructor(scene: Scene) {
    this.scene = scene;
    this.javelinGeo.scale(0.55, 0.55, 2.2);

    const pulse = float(0.95).add(sin(time.mul(22)).mul(0.22));
    this.javelinMat = new MeshBasicNodeMaterial();
    this.javelinMat.colorNode = vec4(vec3(0.55, 1.8, 2.4).mul(pulse), float(1));
    this.javelinMat.blending = AdditiveBlending;

    this.boltMat = new MeshBasicNodeMaterial();
    this.boltMat.colorNode = vec4(vec3(2.3, 0.72, 0.18).mul(pulse), float(1));

    this.emberMat = new MeshBasicNodeMaterial();
    this.emberMat.colorNode = vec4(vec3(2.4, 1.15, 0.25).mul(pulse), float(1));

    this.deflectedMat = new MeshBasicNodeMaterial();
    this.deflectedMat.colorNode = vec4(vec3(0.65, 2.35, 1.45).mul(pulse), float(1));
  }

  spawn(opts: {
    owner: ProjectileOwner;
    kind: ProjectileKind;
    x: number;
    z: number;
    dirX: number;
    dirZ: number;
    speed: number;
    damage: number;
    life?: number;
    pierce?: number;
    bounces?: number;
  }): Projectile {
    const geo = opts.kind === 'javelin' ? this.javelinGeo : this.boltGeo;
    const mat = opts.kind === 'javelin' ? this.javelinMat : opts.kind === 'ember' ? this.emberMat : this.boltMat;
    const mesh = new Mesh(geo, mat);
    mesh.position.set(opts.x, 0.85, opts.z);
    mesh.rotation.y = Math.atan2(opts.dirX, opts.dirZ);
    mesh.castShadow = false;
    this.scene.add(mesh);

    const proj: Projectile = {
      id: nextProjId++,
      owner: opts.owner,
      kind: opts.kind,
      x: opts.x,
      y: 0.85,
      z: opts.z,
      vx: opts.dirX * opts.speed,
      vz: opts.dirZ * opts.speed,
      r: opts.kind === 'javelin' ? 0.34 : 0.28,
      damage: opts.damage,
      life: opts.life ?? 1.8,
      pierce: opts.pierce ?? 1,
      bounces: opts.bounces ?? 0,
      deflected: false,
      hitIds: new Set<number>(),
      mesh,
    };
    this.list.push(proj);
    return proj;
  }

  deflect(p: Projectile, dirX: number, dirZ: number): void {
    const spd = Math.max(13, Math.hypot(p.vx, p.vz) * 1.65);
    p.owner = 'player';
    p.deflected = true;
    p.vx = dirX * spd;
    p.vz = dirZ * spd;
    p.damage = Math.max(3, p.damage * 2);
    p.life = 1.6;
    p.hitIds.clear();
    p.mesh.material = this.deflectedMat;
  }

  remove(p: Projectile): void {
    const idx = this.list.indexOf(p);
    if (idx >= 0) this.list.splice(idx, 1);
    this.scene.remove(p.mesh);
  }

  clear(): void {
    for (const p of this.list) {
      this.scene.remove(p.mesh);
    }
    this.list.length = 0;
  }

  update(dt: number, solids: readonly AABB[], onWallHit?: (p: Projectile) => void): void {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.remove(p);
        continue;
      }
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, p.y, p.z);
      p.mesh.rotation.y = Math.atan2(p.vx, p.vz);
      if (p.kind !== 'javelin') {
        p.mesh.rotation.x += dt * 7;
      }
      if (hitsAny(p.x, p.z, p.r * 0.65, solids)) {
        onWallHit?.(p);
        this.remove(p);
      }
    }
  }
}
