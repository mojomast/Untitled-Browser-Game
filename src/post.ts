import { RenderPipeline, type Scene, type Camera, type WebGPURenderer } from 'three/webgpu';
import { float, mix, pass, screenUV, vec2, vec3, vec4 } from 'three/tsl';
import { pixelationPass } from 'three/addons/tsl/display/PixelationPassNode.js';
import { barrelMask, barrelUV, scanlines, vignette } from 'three/addons/tsl/display/CRT.js';

export type Grade = 'crt' | 'pixel' | 'clean';

export const GRADE_LABEL: Record<Grade, string> = {
  crt: 'Pixel + CRT',
  pixel: 'Pixel',
  clean: 'Clean',
};

/**
 * Pixelation pass (low-res nearest render with a light depth edge) then a CRT
 * grade: barrel distortion, a short horizontal bleed, scanlines and vignette.
 * `retroPass` is intentionally not used — it replaces every material, which
 * would throw away the sprite alpha-test graph.
 */
export function createPost(renderer: WebGPURenderer, scene: Scene, camera: Camera) {
  const clean = pass(scene, camera);
  const pixel = pixelationPass(scene, camera, 3, 0.07, 0.1);
  const tex = pixel.getTextureNode('output');
  const coord = barrelUV(float(0.05), screenUV);
  const mask = barrelMask(coord);
  const center = tex.sample(coord).rgb;
  const bleed = tex.sample(coord.sub(vec2(0.0028, 0))).rgb;
  const bled = vec3(
    center.r.add(bleed.r.mul(0.2)),
    center.g,
    center.b.mul(0.95).add(bleed.b.mul(0.06)),
  );
  const lined = scanlines(bled, float(0.09), float(220), float(0), coord);
  const graded = vignette(lined, float(0.22), float(0.78), coord);
  const crt = vec4(mix(vec3(0.03, 0.02, 0.045), graded, mask), float(1));

  const pipeline = new RenderPipeline(renderer);
  pipeline.outputColorTransform = true;

  const apply = (grade: Grade) => {
    pipeline.outputNode = grade === 'clean' ? clean : grade === 'pixel' ? pixel : crt;
    pipeline.needsUpdate = true;
  };

  apply('crt');
  return { pipeline, apply };
}
