import { RenderPipeline, Vector3, type Scene, type Camera, type WebGPURenderer } from 'three/webgpu';
import { float, mix, pass, screenUV, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { pixelationPass } from 'three/addons/tsl/display/PixelationPassNode.js';
import { barrelMask, barrelUV, scanlines, vignette } from 'three/addons/tsl/display/CRT.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';

export type Grade = 'crt' | 'pixel' | 'clean';

export const GRADE_LABEL: Record<Grade, string> = {
  crt: 'Pixel + CRT',
  pixel: 'Pixel',
  clean: 'Clean',
};

/**
 * Pixelation, then a CRT grade, with bloom added on the bright pixels
 * (magic, loot, hit flashes). Biome tint is a multiply so the palette
 * shifts without repainting the sprites. `retroPass` is still avoided:
 * it would replace the sprite alpha-test graph.
 */
export function createPost(renderer: WebGPURenderer, scene: Scene, camera: Camera) {
  const tint = uniform(new Vector3(1, 1, 1));
  const bloomAmt = uniform(1);
  const clean = pass(scene, camera);
  const pixel = pixelationPass(scene, camera, 3, 0.035, 0.045);

  const gradeOf = (source: ReturnType<typeof pass>) => {
    const tex = source.getTextureNode('output');
    const coord = barrelUV(float(0.045), screenUV);
    const mask = barrelMask(coord);
    const center = tex.sample(coord).rgb;
    const bleed = tex.sample(coord.sub(vec2(0.0032, 0))).rgb;
    const glow = bloom(tex, 0.4, 0.22, 0.88).rgb.mul(bloomAmt);
    const bled = vec3(
      center.r.add(bleed.r.mul(0.22)),
      center.g,
      center.b.mul(0.94).add(bleed.b.mul(0.08)),
    ).add(glow);
    const tinted = bled.mul(tint);
    const lined = scanlines(tinted, float(0.14), float(240), float(0.012), coord);
    const graded = vignette(lined, float(0.28), float(0.72), coord);
    return vec4(mix(vec3(0.02, 0.015, 0.04), graded, mask), float(1));
  };

  const crt = gradeOf(pixel);
  const pixelOnly = (() => {
    const tex = pixel.getTextureNode('output');
    const glow = bloom(tex, 0.4, 0.22, 0.88).rgb.mul(bloomAmt);
    return vec4(tex.rgb.add(glow).mul(tint), float(1));
  })();
  const cleanOut = (() => {
    const tex = clean.getTextureNode('output');
    const glow = bloom(tex, 0.35, 0.2, 0.9).rgb.mul(bloomAmt);
    return vec4(tex.rgb.add(glow).mul(tint), float(1));
  })();

  const pipeline = new RenderPipeline(renderer);
  pipeline.outputColorTransform = true;

  let grade: Grade = 'crt';
  const apply = (next: Grade) => {
    grade = next;
    pipeline.outputNode = grade === 'clean' ? cleanOut : grade === 'pixel' ? pixelOnly : crt;
    pipeline.needsUpdate = true;
  };

  apply('crt');
  return {
    pipeline,
    apply,
    grade: () => grade,
    setBloom(on: boolean) {
      bloomAmt.value = on ? 1 : 0;
    },
    setTint(r: number, g: number, b: number) {
      tint.value.set(r, g, b);
    },
  };
}
