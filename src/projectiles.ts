import {
  AdditiveBlending,
  Mesh,
  MeshBasicNodeMaterial,
  OctahedronGeometry,
  SphereGeometry,
  type Scene,
} from 'three/webgpu';
import { float, sin, time, vec3, vec4 } from 'three/tsl';
import type { AABB } from './collision';
import {
  deflectProjectile,
  makeProjectile,
  stepProjectile,
  type ProjectileState,
  type SpawnOpts,
} from './core/projectilesim.ts';

export type { ProjectileOwner, ProjectileKind } from './core/projectilesim.ts';

export type Projectile = ProjectileState & { mesh: Mesh };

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

  spawn(opts: SpawnOpts): Projectile {
    const geo = opts.kind === 'javelin' ? this.javelinGeo : this.boltGeo;
    const mat = opts.kind === 'javelin' ? this.javelinMat : opts.kind === 'ember' ? this.emberMat : this.boltMat;
    const mesh = new Mesh(geo, mat);
    mesh.position.set(opts.x, 0.85, opts.z);
    mesh.rotation.y = Math.atan2(opts.dirX, opts.dirZ);
    mesh.castShadow = false;
    this.scene.add(mesh);

    const proj: Projectile = { ...makeProjectile(nextProjId++, opts), mesh };
    this.list.push(proj);
    return proj;
  }

  deflect(p: Projectile, dirX: number, dirZ: number): void {
    deflectProjectile(p, dirX, dirZ);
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
      const result = stepProjectile(p, dt, solids);
      if (result === 'expired') {
        this.remove(p);
        continue;
      }
      p.mesh.position.set(p.x, p.y, p.z);
      p.mesh.rotation.y = Math.atan2(p.vx, p.vz);
      if (p.kind !== 'javelin') {
        p.mesh.rotation.x += dt * 7;
      }
      if (result === 'wall') {
        onWallHit?.(p);
        this.remove(p);
      }
    }
  }
}
