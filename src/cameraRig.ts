import * as THREE from 'three/webgpu';
import { noise, smoothDamp } from './math';

/** Fixed angled camera. Critically damped follow, a little aim lead, trauma shake. */
export class CameraRig {
  private look = new THREE.Vector3();
  private vx = 0;
  private vz = 0;

  constructor(private readonly camera: THREE.PerspectiveCamera) {}

  snap(x: number, z: number): void {
    this.look.set(x, 0, z);
    this.vx = 0;
    this.vz = 0;
    this.place(0);
  }

  get x(): number {
    return this.look.x;
  }

  get z(): number {
    return this.look.z;
  }

  update(dt: number, x: number, z: number, aimX: number, aimZ: number, shake: number): void {
    const dx = aimX - x;
    const dz = aimZ - z;
    const len = Math.hypot(dx, dz);
    const lead = len > 0.4 ? 1.45 : 0;
    const tx = x + (len > 0.001 ? (dx / len) * lead : 0);
    const tz = z + (len > 0.001 ? (dz / len) * lead : 0);
    const sx = smoothDamp(this.look.x, tx, this.vx, 0.18, dt);
    const sz = smoothDamp(this.look.z, tz, this.vz, 0.18, dt);
    this.look.x = sx.value;
    this.vx = sx.vel;
    this.look.z = sz.value;
    this.vz = sz.vel;
    this.place(shake);
  }

  private place(shake: number): void {
    const t = performance.now() * 0.001;
    const ox = (noise(t * 13.1) * 2 - 1) * shake;
    const oy = (noise(t * 17.3 + 4) * 2 - 1) * shake * 0.55;
    const oz = (noise(t * 11.7 + 8) * 2 - 1) * shake;
    this.camera.position.set(this.look.x + ox, 19.2 + oy, this.look.z + 13.6 + oz);
    this.camera.lookAt(this.look.x + ox * 0.25, 0.4, this.look.z + oz * 0.25);
  }
}
