import * as THREE from 'three/webgpu';
import {
  bloom,
} from 'three/addons/tsl/display/BloomNode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { godrays } from 'three/addons/tsl/display/GodraysNode.js';
import { bilateralBlur } from 'three/addons/tsl/display/BilateralBlurNode.js';
import { depthAwareBlend } from 'three/addons/tsl/display/depthAwareBlend.js';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';
import {
  builtinAOContext,
  color,
  emissive,
  exponentialHeightFogFactor,
  float,
  fog,
  mrt,
  normalView,
  output,
  pass,
  screenUV,
} from 'three/tsl';

export type RendererPath = 'webgpu' | 'webgl2';

export interface Boot {
  renderer: THREE.WebGPURenderer;
  path: RendererPath;
}

/**
 * WebGPURenderer, falling back to WebGL2 inside three itself.
 * `?webgl` forces the fallback so that path can be checked on purpose.
 */
export async function bootRenderer(): Promise<Boot> {
  const forceWebGL = new URLSearchParams(window.location.search).has('webgl');
  const renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.9;
  document.body.appendChild(renderer.domElement);
  await renderer.init();
  const backend = renderer.backend as { isWebGPUBackend?: boolean };
  const path: RendererPath = backend.isWebGPUBackend === true ? 'webgpu' : 'webgl2';
  return { renderer, path };
}

/** Cool height fog. Density is a placeholder; it is meant to pool near the floor. */
export function applyFog(scene: THREE.Scene): void {
  const fogColor = color('#121820');
  scene.background = new THREE.Color('#121820');
  scene.fogNode = fog(fogColor, exponentialHeightFogFactor(float(0.0065), float(3.4)));
}

/**
 * Look stack for the proposal:
 * - pre-pass normals feed GTAO, applied to lighting (not smeared over the fire)
 * - the beauty pass also writes emissive, which is the only thing bloom sees
 * - godrays march the moon shadow map, then a bilateral blur and a depth-aware composite
 * - FXAA last
 *
 * The sun must already have a shadow map (render the scene once before calling this).
 */
export function createPipeline(
  renderer: THREE.WebGPURenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  sun: THREE.DirectionalLight,
): THREE.RenderPipeline {
  const prePass = pass(scene, camera);
  prePass.setMRT(mrt({ output: normalView }));
  const aoPass = ao(prePass.getTextureNode('depth'), prePass.getTextureNode(), camera);
  aoPass.resolutionScale = 0.75;
  aoPass.samples.value = 10;
  aoPass.radius.value = 0.72;
  aoPass.thickness.value = 1.1;
  aoPass.scale.value = 1.15;

  const scenePass = pass(scene, camera);
  scenePass.setMRT(mrt({ output, emissive }));
  scenePass.contextNode = builtinAOContext(aoPass.getTextureNode().sample(screenUV).r);

  const sceneColor = scenePass.getTextureNode('output');
  const sceneDepth = scenePass.getTextureNode('depth');
  const sceneEmissive = scenePass.getTextureNode('emissive');

  const glow = bloom(sceneEmissive, 0.62, 0.42, 0.55);
  glow.setResolutionScale(0.5);

  const rays = godrays(sceneDepth, camera, sun);
  rays.resolutionScale = 0.5;
  rays.density.value = 0.7;
  rays.maxDensity.value = 0.42;
  rays.distanceAttenuation.value = 1.45;
  rays.raymarchSteps.value = 32;
  const raysBlur = bilateralBlur(rays.getTextureNode(), undefined, 3, 0.2);

  const withRays = depthAwareBlend(sceneColor, raysBlur.getTextureNode(), sceneDepth, camera, {
    blendColor: color('#d5e3ff'),
    edgeRadius: 2,
    edgeStrength: 1.6,
  });

  const pipeline = new THREE.RenderPipeline(renderer);
  pipeline.outputNode = fxaa(withRays.add(glow));
  return pipeline;
}
