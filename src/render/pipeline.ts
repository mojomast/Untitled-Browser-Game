import * as THREE from 'three/webgpu';
import type { Node } from 'three/webgpu';
import {
  builtinAOContext,
  clamp,
  color,
  convertToTexture,
  emissive,
  float,
  luminance,
  mix,
  mrt,
  normalView,
  orthographicDepthToViewZ,
  output,
  pass,
  renderOutput,
  screenUV,
  smoothstep,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { outline } from 'three/addons/tsl/display/OutlineNode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { denoise } from 'three/addons/tsl/display/DenoiseNode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';
import type { AtmosphereUniforms, MoodSpec } from './moods';

export type QualityTier = 'low' | 'medium' | 'high' | 'ultra';

export interface FramePipeline {
  render: () => void;
  /** Positive distance from the camera to the focus point, in world units. */
  setFocus: (distance: number, bokehBoost?: number) => void;
  setQuality: (tier: QualityTier) => void;
  getQuality: () => QualityTier;
  applyMood: (mood: MoodSpec) => void;
  setDamageVignette: (amount: number) => void;
  setReducedFlash: (reduced: boolean) => void;
}

/**
 * Cutting-edge orthographic diorama RenderPipeline (three.js r187):
 * - Single-pass MRT (output + emissive) for selective bloom on magic, runes, fireflies & weapon arcs
 * - Denoised GTAO (ao + 16-tap depth/normal/luma DenoiseNode baked to half/0.75-res RTT) on High/Ultra
 * - Selective ink OutlineNode on creatures, puzzle objects, and secret landmarks
 * - Orthographic tilt-shift DepthOfFieldNode with live focus pulls
 * - Inline TSL split-tone color grading, vibrance, and low-HP crimson pulse vignette
 * - FXAA after renderOutput tone mapping
 * - Live quality switcher (low / medium / high / ultra) with automatic WebGL2-safe defaults
 */
export function createPipeline(
  renderer: THREE.WebGPURenderer,
  scene: THREE.Scene,
  camera: THREE.OrthographicCamera,
  selected: THREE.Object3D[],
  atmo: AtmosphereUniforms,
  initialQuality: QualityTier,
  initialMood: MoodSpec,
): FramePipeline {
  const nearU = uniform(camera.near);
  const farU = uniform(camera.far);
  const focusU = uniform(20);
  const focalU = uniform(5.6);
  const bokehU = uniform(5.8);
  const bloomStrengthU = uniform(initialMood.bloomStrength);
  const damageVigU = uniform(0);
  let baseBloomStrength = initialMood.bloomStrength;
  let flashMul = 1;

  const pipeline = new THREE.RenderPipeline(renderer);
  pipeline.outputColorTransform = false;

  let currentQuality: QualityTier = initialQuality;

  function buildGraph(tier: QualityTier): void {
    currentQuality = tier;

    const pixelRatioCap = tier === 'ultra' ? 2.0 : tier === 'high' ? 1.65 : tier === 'medium' ? 1.35 : 1.0;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatioCap));

    const scenePass = pass(scene, camera);
    scenePass.setMRT(mrt({ output, emissive }));

    const sceneColor = scenePass.getTextureNode('output');
    const sceneEmissive = scenePass.getTextureNode('emissive');

    // Clean Denoised GTAO on Medium / High / Ultra (off on Low for maximum FPS)
    if (tier !== 'low') {
      const prePass = pass(scene, camera);
      prePass.name = 'Normal pre-pass';
      prePass.transparent = false;
      prePass.setMRT(mrt({ output: normalView }));
      const preNormal = prePass.getTextureNode();
      const preDepth = prePass.getTextureNode('depth');

      const aoPass = ao(preDepth, preNormal, camera);
      aoPass.samples.value = tier === 'ultra' ? 14 : tier === 'high' ? 10 : 6;
      aoPass.radius.value = 0.68;
      aoPass.thickness.value = 1.45;
      aoPass.scale.value = tier === 'medium' ? 0.52 : 0.64;
      const aoResScale = tier === 'ultra' ? 0.75 : 0.5;
      aoPass.resolutionScale = aoResScale;
      aoPass.useTemporalFiltering = false;

      if (tier === 'high' || tier === 'ultra') {
        // 16-tap depth/normal/luma edge-preserving denoise baked to RTT so builtinAOContext samples smooth AO!
        const denoised = denoise(aoPass.getTextureNode(), preDepth, preNormal, camera);
        denoised.radius.value = tier === 'ultra' ? 4.5 : 3.8;
        denoised.lumaPhi.value = 6.0;
        denoised.depthPhi.value = 4.0;
        denoised.normalPhi.value = 4.0;
        const denoisedTex = convertToTexture(denoised, null, null, { resolutionScale: aoResScale });
        scenePass.contextNode = builtinAOContext(denoisedTex.sample(screenUV).r);
      } else {
        scenePass.contextNode = builtinAOContext(aoPass.getTextureNode().sample(screenUV).r);
      }
    }

    // Selective ink outlines around hero, enemies, shrines, plates, gate, secrets
    const edges = outline(scene, camera, {
      selectedObjects: selected,
      edgeThickness: float(tier === 'low' ? 1.8 : 2.3),
      edgeGlow: float(0.06),
      downSampleRatio: tier === 'ultra' ? 1 : 2,
    });
    const ink = color('#261e30');
    const outlineVis = clamp(edges.visibleEdge.add(edges.hiddenEdge.mul(0.35)), float(0), float(1));

    // Blend dark ink edge rather than washing colors out with additive blending
    let composed: Node<'vec4'> = vec4(mix(sceneColor.rgb, ink, outlineVis.mul(0.78)), sceneColor.a);

    // Selective MRT bloom on emissive magic, fireflies, sun-stones, shrines, weapon arcs
    if (tier !== 'low') {
      const bloomNode = bloom(sceneEmissive, bloomStrengthU, 0.48, 0.08);
      bloomNode.setResolutionScale(tier === 'ultra' ? 0.5 : 0.35);
      composed = composed.add(vec4(bloomNode.rgb, float(0)));
    }

    // Orthographic tilt-shift Depth of Field with live focus pulls
    let postDof: Node<'vec4'> = composed;
    if (tier !== 'low') {
      const viewZ = orthographicDepthToViewZ(scenePass.getTextureNode('depth'), nearU, farU);
      postDof = dof(composed, viewZ, focusU, focalU, bokehU) as unknown as Node<'vec4'>;
    }

    // Inline TSL Filmic Color Grading (split-tone shadows/highlights + vibrance + soft edge & damage vignette)
    const rgbIn = postDof.rgb;
    const luma = luminance(rgbIn);
    // Split-tone tinting
    const shadowMask = smoothstep(float(0.55), float(0.05), luma);
    const highMask = smoothstep(float(0.45), float(0.95), luma);
    let graded = mix(rgbIn, rgbIn.mul(atmo.gradeShadow).mul(1.18), shadowMask.mul(0.24));
    graded = mix(graded, graded.mul(atmo.gradeHighlight), highMask.mul(0.18));
    // Saturation / vibrance
    graded = mix(vec3(luma, luma, luma), graded, atmo.gradeSaturation);
    // Gentle S-curve contrast around mid-grey
    graded = graded.sub(0.5).mul(atmo.gradeContrast).add(0.5).max(vec3(0, 0, 0));

    // Subtle diorama lens vignette + damage pulse
    const centered = screenUV.sub(vec2(0.5, 0.5));
    const vigDist = centered.length();
    const softVig = smoothstep(float(0.42), float(0.86), vigDist);
    graded = graded.mul(float(1).sub(softVig.mul(0.18)));
    graded = mix(graded, color('#8c1f2e'), softVig.mul(damageVigU).mul(0.62));

    const toneMapped = renderOutput(vec4(graded, postDof.a));
    pipeline.outputNode = tier === 'low' ? toneMapped : fxaa(toneMapped);
    pipeline.needsUpdate = true;
  }

  buildGraph(initialQuality);

  return {
    render() {
      nearU.value = camera.near;
      farU.value = camera.far;
      pipeline.render();
    },
    setFocus(distance: number, bokehBoost = 0) {
      focusU.value = distance;
      bokehU.value = 5.4 + bokehBoost * 3.8;
    },
    setQuality(tier: QualityTier) {
      if (tier === currentQuality) return;
      buildGraph(tier);
    },
    getQuality() {
      return currentQuality;
    },
    applyMood(mood: MoodSpec) {
      baseBloomStrength = mood.bloomStrength;
      bloomStrengthU.value = baseBloomStrength * flashMul;
      renderer.toneMappingExposure = mood.exposure;
    },
    setDamageVignette(amount: number) {
      damageVigU.value = Math.max(0, Math.min(1, amount));
    },
    setReducedFlash(reduced: boolean) {
      flashMul = reduced ? 0.45 : 1.0;
      bloomStrengthU.value = baseBloomStrength * flashMul;
    },
  };
}
