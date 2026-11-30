import * as THREE from 'three/webgpu';
import { emissive, mrt, output, pass, uniform, uv, velocity } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';

/**
 * Selective emissive bloom plus a five-tap velocity motion blur.
 * The r187 motionBlur() helper's shader loop fell under 1 fps on the WebGL2
 * fallback, so the taps are unrolled here. M rebuilds the graph so blur is
 * actually off, not just a zero weight.
 */
export class Post {
  blurOn = true;
  private readonly blurAmount = uniform(0.75);
  private readonly scenePass: ReturnType<typeof pass>;
  private readonly pipeline: THREE.RenderPipeline;

  constructor(renderer: THREE.WebGPURenderer, scene: THREE.Scene, camera: THREE.Camera) {
    this.scenePass = pass(scene, camera);
    this.scenePass.setMRT(mrt({ output, velocity, emissive }));
    this.pipeline = new THREE.RenderPipeline(renderer);
    this.pipeline.outputColorTransform = false;
    this.rebuild();
  }

  setBlur(on: boolean): void {
    this.blurOn = on;
    this.rebuild();
  }

  toggleBlur(): void {
    this.setBlur(!this.blurOn);
  }

  resize(): void {
    this.pipeline.needsUpdate = true;
  }

  render(): void {
    this.pipeline.render();
  }

  private rebuild(): void {
    const beauty = this.scenePass.getTextureNode('output');
    const emis = this.scenePass.getTextureNode('emissive');
    const glow = bloom(emis, 0.42, 0.35, 0.22);
    const hot = bloom(beauty, 0.14, 0.22, 0.9);
    const vel = this.scenePass.getTextureNode('velocity').mul(this.blurAmount).mul(0.015);
    const u = uv();
    const tap = (scale: number) => beauty.sample(u.add(vel.mul(scale)));
    const base = this.blurOn ? tap(0).add(tap(0.5)).add(tap(-0.5)).add(tap(1)).add(tap(-1)).div(5) : beauty;
    const image = base.add(glow).add(hot);
    this.pipeline.outputNode = fxaa(image.renderOutput());
    this.pipeline.needsUpdate = true;
  }
}
