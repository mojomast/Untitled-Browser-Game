import * as THREE from 'three/webgpu';
import { TUNE } from './tune';

export interface FocusPull {
  x: number;
  z: number;
  timeLeft: number;
  duration: number;
  bokehBoost: number;
}

export interface Rig {
  camera: THREE.OrthographicCamera;
  look: THREE.Vector3;
  snapped: boolean;
  pull: FocusPull | null;
}

export function createRig(aspect: number): Rig {
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.15, 95);
  fitRig(camera, aspect);
  return { camera, look: new THREE.Vector3(), snapped: false, pull: null };
}

export function fitRig(camera: THREE.OrthographicCamera, aspect: number): void {
  const h = TUNE.frustumH * 0.5;
  camera.top = h;
  camera.bottom = -h;
  camera.left = -h * aspect;
  camera.right = h * aspect;
  camera.updateProjectionMatrix();
}

export function triggerFocusPull(rig: Rig, x: number, z: number, duration = 1.15, bokehBoost = 0.65): void {
  rig.pull = { x, z, timeLeft: duration, duration, bokehBoost };
}

const desired = new THREE.Vector3();

/**
 * Fixed-pitch orthographic diorama camera with smooth look-ahead and cinematic DOF focus pulls.
 * Returns both focus distance and artistic bokeh boost for the DepthOfFieldNode.
 */
export function updateRig(
  rig: Rig,
  x: number,
  z: number,
  yaw: number,
  cameraDt: number,
  shakeX: number,
  shakeY: number,
  snap: boolean,
): { focus: number; bokehBoost: number } {
  let targetX = x + Math.sin(yaw) * TUNE.lookAhead;
  let targetZ = z + Math.cos(yaw) * TUNE.lookAhead;
  let bokehBoost = 0;

  if (rig.pull) {
    rig.pull.timeLeft -= Math.max(0, cameraDt);
    if (rig.pull.timeLeft <= 0) {
      rig.pull = null;
    } else {
      const u = 1 - rig.pull.timeLeft / rig.pull.duration;
      // Smooth bell-curve blend into landmark and back to the fox
      const weight = Math.sin(Math.min(1, u) * Math.PI);
      targetX = THREE.MathUtils.lerp(targetX, rig.pull.x, weight * 0.72);
      targetZ = THREE.MathUtils.lerp(targetZ, rig.pull.z, weight * 0.72);
      bokehBoost = weight * rig.pull.bokehBoost;
    }
  }

  desired.set(targetX, 0.72, targetZ);
  if (snap || !rig.snapped) {
    rig.look.copy(desired);
    rig.snapped = true;
  } else if (cameraDt > 0) {
    const k = 1 - Math.exp(-TUNE.follow * cameraDt);
    rig.look.lerp(desired, k);
  }

  rig.camera.position.set(
    rig.look.x + shakeX,
    rig.look.y + TUNE.camHeight + shakeY,
    rig.look.z + TUNE.camBack,
  );
  rig.camera.lookAt(rig.look.x, rig.look.y, rig.look.z);
  rig.camera.updateMatrixWorld();
  return {
    focus: rig.camera.position.distanceTo(rig.look),
    bokehBoost,
  };
}
