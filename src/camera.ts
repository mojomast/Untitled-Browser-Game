import * as THREE from 'three/webgpu';

/**
 * Fixed-yaw overhead camera. Pitch and distance are placeholders for the
 * proposal, not a locked camera decision. Shake is trauma-squared.
 */
export class FollowCamera {
  readonly camera: THREE.PerspectiveCamera;
  trauma = 0;
  reduced = false;
  private x = 0;
  private z = 0;
  private lookX = 0;
  private lookZ = 0;
  private ready = false;

  constructor() {
    this.camera = new THREE.PerspectiveCamera(33, window.innerWidth / Math.max(1, window.innerHeight), 0.2, 90);
  }

  snap(x: number, z: number): void {
    this.x = x;
    this.z = z;
    this.lookX = x;
    this.lookZ = z - 1.2;
    this.ready = true;
    this.place(0);
  }

  addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  /**
   * `followDt` is zero during hitstop so the frame holds.
   * Shake keeps decaying on real time so the hit still punches.
   */
  update(targetX: number, targetZ: number, yaw: number, followDt: number, shakeDt: number): void {
    if (!this.ready) this.snap(targetX, targetZ);
    const aimX = targetX + Math.sin(yaw) * 1.15;
    const aimZ = targetZ + Math.cos(yaw) * 1.15;
    const follow = 1 - Math.exp(-8 * followDt);
    const look = 1 - Math.exp(-5 * followDt);
    this.x += (targetX - this.x) * follow;
    this.z += (targetZ - this.z) * follow;
    this.lookX += (aimX - this.lookX) * look;
    this.lookZ += (aimZ - this.lookZ) * look;
    this.place(shakeDt);
    this.trauma = Math.max(0, this.trauma - 1.65 * shakeDt);
  }

  resize(): void {
    this.camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
    this.camera.updateProjectionMatrix();
  }

  private place(shakeDt: number): void {
    const scale = this.reduced ? 0.18 : 1;
    const mag = scale * this.trauma * this.trauma;
    const t = performance.now() * 0.001;
    // shakeDt is unused for the noise itself; decay happens in update.
    void shakeDt;
    const sx = Math.sin(t * 71.3) * mag * 0.32;
    const sy = Math.cos(t * 57.1) * mag * 0.2;
    // Stay north of the south wall so the rig doesn't look through that slab.
    const cz = Math.min(this.z + 8.4, 34.2);
    this.camera.position.set(this.x + sx, 12.6 + sy, cz);
    this.camera.lookAt(this.lookX, 1.05, this.lookZ);
  }
}
