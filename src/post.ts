import {
  ClampToEdgeWrapping,
  Data3DTexture,
  LinearFilter,
  RGBAFormat,
  RenderPipeline,
  UnsignedByteType,
  type Camera,
  type Node,
  type Scene,
  type UniformNode,
  type WebGPURenderer,
} from 'three/webgpu';
import {
  Fn,
  abs,
  clamp,
  float,
  mix,
  pass,
  renderOutput,
  screenUV,
  smoothstep,
  texture3D,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { lut3D } from 'three/addons/tsl/display/Lut3DNode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { pixelationPass } from 'three/addons/tsl/display/PixelationPassNode.js';
import { barrelMask, barrelUV, scanlines, vignette } from 'three/addons/tsl/display/CRT.js';
import type { Grade, QualityTier } from './core/types.ts';

export type { Grade } from './core/types.ts';

export const GRADE_LABEL: Record<Grade, string> = {
  hd2d: 'HD-2D',
  pixel: 'HD-2D Pixel',
  crt: 'Retro CRT',
  clean: 'Clean',
};

export const QUALITY_LABEL: Record<QualityTier, string> = {
  low: 'Low',
  medium: 'Med',
  high: 'High',
  ultra: 'Ultra',
};

/**
 * Procedurally builds a 16x16x16 cinematic 3D color-grading LUT (`Data3DTexture`):
 * warm amber torchlight highlights, deep teal-indigo shadows, gentle filmic S-curve
 * contrast, and vibrant midtones — the signature HD-2D palette grade.
 */
function buildHd2dLut(size = 16): Data3DTexture {
  const data = new Uint8Array(size * size * size * 4);
  let ptr = 0;
  for (let b = 0; b < size; b++) {
    for (let g = 0; g < size; g++) {
      for (let r = 0; r < size; r++) {
        let rr = r / (size - 1);
        let gg = g / (size - 1);
        let bb = b / (size - 1);

        // Filmic gentle S-curve
        const scurve = (x: number) => x * x * (3 - 2 * x);
        rr = rr * 0.72 + scurve(rr) * 0.28;
        gg = gg * 0.74 + scurve(gg) * 0.26;
        bb = bb * 0.74 + scurve(bb) * 0.26;

        // Split-tone: cool teal-blue shadows, warm golden-amber highlights
        const lum = 0.299 * rr + 0.587 * gg + 0.114 * bb;
        const shadow = Math.pow(Math.max(0, 1 - lum * 1.65), 1.6);
        const hi = Math.pow(Math.max(0, (lum - 0.35) / 0.65), 1.35);

        rr = rr - shadow * 0.035 + hi * 0.075;
        gg = gg + shadow * 0.01 + hi * 0.032;
        bb = bb + shadow * 0.07 - hi * 0.045;

        // Subtle saturation lift (+10%)
        const m = 0.299 * rr + 0.587 * gg + 0.114 * bb;
        rr = m + (rr - m) * 1.1;
        gg = m + (gg - m) * 1.1;
        bb = m + (bb - m) * 1.1;

        data[ptr++] = Math.round(Math.max(0, Math.min(1, rr)) * 255);
        data[ptr++] = Math.round(Math.max(0, Math.min(1, gg)) * 255);
        data[ptr++] = Math.round(Math.max(0, Math.min(1, bb)) * 255);
        data[ptr++] = 255;
      }
    }
  }
  const tex = new Data3DTexture(data, size, size, size);
  tex.format = RGBAFormat;
  tex.type = UnsignedByteType;
  tex.minFilter = LinearFilter;
  tex.magFilter = LinearFilter;
  tex.wrapS = ClampToEdgeWrapping;
  tex.wrapT = ClampToEdgeWrapping;
  tex.wrapR = ClampToEdgeWrapping;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Fast HD-2D Tilt-Shift Depth-of-Field node in TSL:
 * Keeps a razor-sharp horizontal band centered on the hero (`focusY ~ 0.50`) and
 * smoothly blurs the top & bottom edges using an 8-tap golden-angle bokeh kernel
 * modulated by scene depth — recreating Octopath Traveler's miniature diorama feel
 * at a fraction of the cost of a multi-pass full-res gather.
 */
function createTiltShiftDof(
  colorTex: ReturnType<ReturnType<typeof pass>['getTextureNode']>,
  blurAmountU: UniformNode<'float'>,
  focusYU: UniformNode<'float'>,
) {
  const taps: [number, number][] = [
    [1.0, 0.0],
    [-0.737, 0.675],
    [0.087, -0.996],
    [0.609, 0.793],
    [-0.985, -0.174],
    [0.848, -0.53],
    [-0.259, 0.966],
    [-0.454, -0.891],
  ];

  return Fn(() => {
    const uvCoord = screenUV;
    const base = colorTex.sample(uvCoord);
    const distY = abs(uvCoord.y.sub(focusYU));
    // Sharp central focus band (0.14 half-height), feathered smoothly to screen edges
    const coc = smoothstep(0.14, 0.48, distY).mul(blurAmountU);

    const acc = vec3(base.rgb.mul(0.24)).toVar();
    const weight = float(0.24).toVar();
    for (let i = 0; i < taps.length; i++) {
      const [tx, ty] = taps[i];
      const ring = i < 4 ? 0.55 : 1.0;
      const offset = vec2(tx * ring, ty * ring * 1.45).mul(coc);
      const sampleUv = clamp(uvCoord.add(offset), vec2(0.001, 0.001), vec2(0.999, 0.999));
      acc.addAssign(colorTex.sample(sampleUv).rgb.mul(0.095));
      weight.addAssign(0.095);
    }
    return vec4(acc.div(weight), base.a);
  })();
}

export type PostController = {
  pipeline: RenderPipeline;
  apply: (grade: Grade, quality: QualityTier) => void;
  setFocusY: (y: number) => void;
};

export function createPost(
  renderer: WebGPURenderer,
  scene: Scene,
  camera: Camera,
): PostController {
  const scenePass = pass(scene, camera);
  const sceneColor = scenePass.getTextureNode('output');
  const sceneDepth = scenePass.getTextureNode('depth');

  // Uniforms updated cleanly per quality preset without rebuilding graphs unnecessarily
  const tiltBlurU = uniform(0.0058);
  const focusYU = uniform(0.5);
  const lutIntensityU = uniform(0.88);
  const bloomStrengthU = uniform(0.42);
  const aoStrengthU = uniform(0.0);

  // 1. Optional Screen-Space GTAO (active on Ultra quality; half-res for 60fps target)
  const gtaoPass = ao(sceneDepth, null as unknown as ReturnType<typeof pass>, camera);
  gtaoPass.resolutionScale = 0.5;
  gtaoPass.radius.value = 0.34;
  gtaoPass.scale.value = 1.15;
  gtaoPass.samples.value = 8;
  const aoTex = gtaoPass.getTextureNode();

  // 2. HDR Threshold Bloom (only bright flames, lava, god-rays, crits, spells glow)
  const bloomPass = bloom(sceneColor, bloomStrengthU, 0.48, 0.82);

  // 3. Tilt-Shift Depth-of-Field (HD-2D diorama focus band)
  const dofColor = createTiltShiftDof(sceneColor, tiltBlurU, focusYU);

  // 4. 3D Color Grading LUT (applied after tone mapping & sRGB via renderOutput)
  const lutTex = buildHd2dLut(16);
  const lutNode = texture3D(lutTex);

  const gradeLut = (src: Node, amount: Node<'float'>) =>
    lut3D(src, lutNode, 16, amount) as unknown as Node<'vec4'>;

  // Compose HD-2D path (without GTAO for Low/Med/High, and with GTAO for Ultra)
  const hd2dLinear = dofColor.add(bloomPass);
  const hd2dSrgb = renderOutput(hd2dLinear);
  const hd2dGraded = gradeLut(hd2dSrgb, lutIntensityU);
  const hd2dOut = vec4(vignette(hd2dGraded.rgb, float(0.24), float(0.84), screenUV), float(1));

  // Ultra HD-2D path: mixes half-res GTAO into the scene pass before bloom + LUT
  const aoFactor = mix(float(1), aoTex.sample(screenUV).r.clamp(0.42, 1.0), aoStrengthU);
  const hd2dUltraLinear = vec4(dofColor.rgb.mul(aoFactor), dofColor.a).add(bloomPass);
  const hd2dUltraSrgb = renderOutput(hd2dUltraLinear);
  const hd2dUltraGraded = gradeLut(hd2dUltraSrgb, lutIntensityU);
  const hd2dUltraOut = vec4(vignette(hd2dUltraGraded.rgb, float(0.24), float(0.84), screenUV), float(1));

  // Fast Low-quality HD-2D path (skips Bloom & DoF render targets, keeps LUT + vignette)
  const hd2dLowSrgb = renderOutput(sceneColor);
  const hd2dLowGraded = gradeLut(hd2dLowSrgb, lutIntensityU);
  const hd2dLowOut = vec4(vignette(hd2dLowGraded.rgb, float(0.2), float(0.84), screenUV), float(1));

  // Pixelated HD-2D & Retro CRT paths (preserving & upgrading Pilot E's toggle!)
  const pixelPass = pixelationPass(scene, camera, 3, 0.06, 0.1);
  const pixelTex = pixelPass.getTextureNode('output');
  const pixelSrgb = renderOutput(pixelPass);
  const pixelGraded = gradeLut(pixelSrgb, float(0.65));
  const pixelOut = vec4(vignette(pixelGraded.rgb, float(0.18), float(0.84), screenUV), float(1));

  const coord = barrelUV(float(0.045), screenUV);
  const mask = barrelMask(coord);
  const center = pixelTex.sample(coord).rgb;
  const bleed = pixelTex.sample(coord.sub(vec2(0.0024, 0))).rgb;
  const bled = vec3(
    center.r.add(bleed.r.mul(0.18)),
    center.g,
    center.b.mul(0.95).add(bleed.b.mul(0.06)),
  );
  const crtSrgb = renderOutput(vec4(bled, float(1)));
  const crtGraded = gradeLut(crtSrgb, float(0.75));
  const lined = scanlines(crtGraded.rgb, float(0.09), float(220), float(0), coord);
  const vignetted = vignette(lined, float(0.22), float(0.8), coord);
  const crtOut = vec4(mix(vec3(0.025, 0.018, 0.04), vignetted, mask), float(1));

  // Clean raw render (tone-mapped, no FX)
  const cleanOut = renderOutput(sceneColor);

  const pipeline = new RenderPipeline(renderer);
  // We invoke `renderOutput()` explicitly before Lut3DNode (per r187 RenderPipeline guide)
  pipeline.outputColorTransform = false;

  const apply = (grade: Grade, quality: QualityTier) => {
    if (grade === 'clean') {
      pipeline.outputNode = cleanOut;
    } else if (grade === 'pixel') {
      pipeline.outputNode = pixelOut;
    } else if (grade === 'crt') {
      pipeline.outputNode = crtOut;
    } else {
      // HD-2D default grade scaled by quality tier
      if (quality === 'low') {
        lutIntensityU.value = 0.72;
        pipeline.outputNode = hd2dLowOut;
      } else if (quality === 'medium') {
        tiltBlurU.value = 0.0038;
        bloomStrengthU.value = 0.34;
        lutIntensityU.value = 0.85;
        pipeline.outputNode = hd2dOut;
      } else if (quality === 'high') {
        tiltBlurU.value = 0.0056;
        bloomStrengthU.value = 0.44;
        lutIntensityU.value = 0.9;
        pipeline.outputNode = hd2dOut;
      } else {
        tiltBlurU.value = 0.0062;
        bloomStrengthU.value = 0.48;
        lutIntensityU.value = 0.92;
        aoStrengthU.value = 0.72;
        pipeline.outputNode = hd2dUltraOut;
      }
    }
    pipeline.needsUpdate = true;
  };

  apply('hd2d', 'high');
  return {
    pipeline,
    apply,
    setFocusY: (y: number) => {
      focusYU.value = Math.max(0.28, Math.min(0.72, y));
    },
  };
}
