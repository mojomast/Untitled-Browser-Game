import * as THREE from 'three/webgpu';
import {
  builtinAOContext,
  color,
  float,
  mrt,
  normalView,
  orthographicDepthToViewZ,
  pass,
  renderOutput,
  screenUV,
  uniform,
  vec4,
} from 'three/tsl';
import { outline } from 'three/addons/tsl/display/OutlineNode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';

export interface FramePipeline {
  render: () => void;
  /** Positive distance from the camera to the focus point, in world units. */
  setFocus: (distance: number) => void;
}

/**
 * Orthographic diorama post: GTAO on a normal pre-pass, thick outline, tilt-shift DOF, FXAA.
 *
 * `PassNode.getViewZNode()` always runs a perspective depth conversion. This camera is
 * orthographic, so view Z is rebuilt with `orthographicDepthToViewZ` and our own near/far
 * uniforms (the post quad must not supply those).
 */
export function createPipeline(
  renderer: THREE.WebGPURenderer,
  scene: THREE.Scene,
  camera: THREE.OrthographicCamera,
  selected: THREE.Object3D[],
): FramePipeline {
  const prePass = pass(scene, camera);
  prePass.name = 'Normal pre-pass';
  prePass.transparent = false;
  prePass.setMRT(mrt({ output: normalView }));
  const preNormal = prePass.getTextureNode();
  const preDepth = prePass.getTextureNode('depth');

  const scenePass = pass(scene, camera);
  const aoPass = ao(preDepth, preNormal, camera);
  aoPass.samples.value = 10;
  aoPass.radius.value = 0.62;
  aoPass.thickness.value = 1.6;
  aoPass.scale.value = 0.62;
  aoPass.resolutionScale = 0.5;
  aoPass.useTemporalFiltering = false;
  scenePass.contextNode = builtinAOContext(aoPass.getTextureNode().sample(screenUV).r);

  const edges = outline(scene, camera, {
    selectedObjects: selected,
    edgeThickness: float(2.4),
    edgeGlow: float(0.08),
    downSampleRatio: 2,
  });
  const ink = color('#2c2636');
  const outlineColor = edges.visibleEdge.mul(ink).add(edges.hiddenEdge.mul(ink).mul(0.45)).mul(1.35);

  const nearU = uniform(camera.near);
  const farU = uniform(camera.far);
  const viewZ = orthographicDepthToViewZ(scenePass.getTextureNode('depth'), nearU, farU);
  const focus = uniform(20);
  const focal = uniform(5.5);
  const bokeh = uniform(6.5);
  const composed = scenePass.add(vec4(outlineColor, 0));
  const blurred = dof(composed, viewZ, focus, focal, bokeh);

  const pipeline = new THREE.RenderPipeline(renderer);
  pipeline.outputColorTransform = false;
  pipeline.outputNode = fxaa(renderOutput(blurred));

  return {
    render: () => {
      nearU.value = camera.near;
      farU.value = camera.far;
      pipeline.render();
    },
    setFocus: (distance: number) => {
      focus.value = distance;
    },
  };
}
