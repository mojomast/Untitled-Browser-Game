import * as THREE from 'three/webgpu';
import {
  Fn,
  If,
  float,
  hash,
  instanceIndex,
  instancedArray,
  time,
  uniform,
  vec3,
  vec4,
} from 'three/tsl';

const AMBIENT_SHARE = 0.7;

/**
 * GPU compute sparks and ambient embers. Bursts are latched with an id so a
 * hit doesn't replay every frame. Counts drop on the WebGL2 fallback.
 */
export class Particles {
  readonly count: number;
  private readonly ambient: number;
  private cursor: number;
  private serial = 0;

  private readonly pos;
  private readonly vel;
  private readonly life;
  private readonly dtU = uniform(1 / 60);
  private readonly burstId = uniform(0);
  private readonly burstStart = uniform(0);
  private readonly burstEnd = uniform(0);
  private readonly burstSpeed = uniform(8);
  private readonly burstOrigin = uniform(new THREE.Vector3());
  private readonly updateKernel;
  readonly initKernel;

  constructor(scene: THREE.Scene, isWebGPU: boolean) {
    this.count = isWebGPU ? 6144 : 2048;
    this.ambient = Math.floor(this.count * AMBIENT_SHARE);
    this.cursor = this.ambient;

    this.pos = instancedArray(this.count, 'vec3').setPBO(true);
    this.vel = instancedArray(this.count, 'vec3').setPBO(true);
    this.life = instancedArray(this.count, 'vec4').setPBO(true);

    const ambientCount = float(this.ambient);
    const dt = this.dtU;
    const burstId = this.burstId;
    const burstStart = this.burstStart;
    const burstEnd = this.burstEnd;
    const burstSpeed = this.burstSpeed;
    const origin = this.burstOrigin;

    this.initKernel = Fn(() => {
      const i = float(instanceIndex);
      const h1 = hash(i);
      const h2 = hash(i.add(2));
      const h3 = hash(i.add(5));
      If(i.lessThan(ambientCount), () => {
        this.pos.element(instanceIndex).assign(vec3(h1.sub(0.5).mul(30), h2.mul(3.2), h3.mul(72).sub(38)));
        this.vel.element(instanceIndex).assign(vec3(h1.sub(0.5).mul(0.45), h2.mul(0.45).add(0.25), h3.sub(0.5).mul(0.45)));
        const dur = h1.mul(2.2).add(0.8);
        this.life.element(instanceIndex).assign(vec4(dur, dur, 0, 0.1));
      }).Else(() => {
        this.pos.element(instanceIndex).assign(vec3(0, -8, 0));
        this.vel.element(instanceIndex).assign(vec3(0, 0, 0));
        this.life.element(instanceIndex).assign(vec4(0, 1, 0, 0));
      });
    })().compute(this.count);

    this.updateKernel = Fn(() => {
      const i = float(instanceIndex);
      const p = this.pos.element(instanceIndex);
      const v = this.vel.element(instanceIndex);
      const life = this.life.element(instanceIndex);

      const px = p.x.toVar();
      const py = p.y.toVar();
      const pz = p.z.toVar();
      const vx = v.x.toVar();
      const vy = v.y.toVar();
      const vz = v.z.toVar();
      const lf = life.x.toVar();
      const mx = life.y.toVar();
      const seen = life.z.toVar();
      const sz = life.w.toVar();

      If(
        burstId.greaterThan(0).and(i.greaterThanEqual(burstStart)).and(i.lessThan(burstEnd)).and(seen.lessThan(burstId)),
        () => {
          const h1 = hash(i.add(burstId));
          const h2 = hash(i.add(burstId).add(3));
          const h3 = hash(i.add(burstId).add(8));
          const h4 = hash(i.add(burstId).add(1));
          px.assign(origin.x.add(h1.sub(0.5).mul(0.7)));
          py.assign(origin.y.add(h2.mul(0.35)));
          pz.assign(origin.z.add(h3.sub(0.5).mul(0.7)));
          vx.assign(h1.sub(0.5).mul(burstSpeed));
          vy.assign(h2.mul(0.65).add(0.25).mul(burstSpeed).mul(0.45));
          vz.assign(h3.sub(0.5).mul(burstSpeed));
          const dur = h4.mul(0.22).add(0.26);
          lf.assign(dur);
          mx.assign(dur);
          seen.assign(burstId);
          sz.assign(h4.mul(0.07).add(0.05));
        },
      );

      lf.subAssign(dt);
      px.addAssign(vx.mul(dt));
      py.addAssign(vy.mul(dt));
      pz.addAssign(vz.mul(dt));

      If(i.lessThan(ambientCount), () => {
        vy.addAssign(dt.mul(0.15));
        If(lf.lessThan(0), () => {
          const h1 = hash(i.add(time));
          const h2 = hash(i.add(time).add(4));
          const h3 = hash(i.add(time).add(7));
          px.assign(h1.sub(0.5).mul(30));
          py.assign(h2.mul(0.4));
          pz.assign(h3.mul(74).sub(40));
          vx.assign(h1.sub(0.5).mul(0.5));
          vy.assign(h2.mul(0.4).add(0.2));
          vz.assign(h3.sub(0.5).mul(0.5));
          const dur = h1.mul(2.4).add(0.9);
          lf.assign(dur);
          mx.assign(dur);
          sz.assign(0.1);
        });
      }).Else(() => {
        vy.subAssign(dt.mul(6));
        If(lf.lessThan(0), () => {
          py.assign(-8);
          vy.assign(0);
          vx.assign(0);
          vz.assign(0);
          sz.assign(0);
        });
      });

      p.assign(vec3(px, py, pz));
      v.assign(vec3(vx, vy, vz));
      life.assign(vec4(lf, mx.max(0.001), seen, sz));
    })().compute(this.count);

    const mat = new THREE.SpriteNodeMaterial();
    mat.transparent = true;
    mat.depthWrite = false;
    mat.blending = THREE.AdditiveBlending;
    const lifeA = this.life.element(instanceIndex);
    mat.positionNode = this.pos.toAttribute();
    mat.scaleNode = lifeA.w.mul(lifeA.x.max(0).mul(0.9));
    mat.opacityNode = lifeA.x.div(lifeA.y.max(0.001)).saturate().mul(0.5);
    mat.colorNode = vec3(1, 0.5, 0.22).mul(1.15);

    const sprite = new THREE.Sprite(mat);
    sprite.count = this.count;
    sprite.frustumCulled = false;
    scene.add(sprite);
  }

  setDt(dt: number): void {
    this.dtU.value = dt;
  }

  burst(x: number, y: number, z: number, n = 40, speed = 8): void {
    this.serial += 1;
    if (this.cursor + n > this.count) this.cursor = this.ambient;
    this.burstId.value = this.serial;
    this.burstStart.value = this.cursor;
    this.burstEnd.value = this.cursor + n;
    this.burstOrigin.value.set(x, y, z);
    this.burstSpeed.value = speed;
    this.cursor += n;
  }

  compute(renderer: THREE.WebGPURenderer): void {
    renderer.compute(this.updateKernel);
  }
}
