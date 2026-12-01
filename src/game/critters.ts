import * as THREE from 'three/webgpu';
import { CRITTER_FLOCKS } from './content';
import { toonMaterial } from '../render/materials';
import type { AtmosphereUniforms } from '../render/moods';

export interface CritterFlock {
  update(time: number): void;
}

/**
 * A few instanced ambient critters. No compute kernel: they bob on the CPU.
 */
export function createCritters(scene: THREE.Scene, atmo: AtmosphereUniforms): CritterFlock {
  const meshes: { mesh: THREE.InstancedMesh; base: { x: number; z: number; y: number; phase: number }[]; kind: string }[] = [];
  const dummy = new THREE.Object3D();
  for (const flock of CRITTER_FLOCKS) {
    const geo = flock.kind === 'shrimp'
      ? new THREE.CapsuleGeometry(0.06, 0.16, 2, 5)
      : flock.kind === 'gnat'
        ? new THREE.OctahedronGeometry(0.07, 0)
        : new THREE.CircleGeometry(0.11, 6);
    const material = toonMaterial(flock.tint, {
      rim: 0.35,
      emissiveHex: flock.tint,
      emissiveStrength: flock.kind === 'moth' ? 0.35 : 0.8,
      atmo,
    });
    const mesh = new THREE.InstancedMesh(geo, material, flock.count);
    const base: { x: number; z: number; y: number; phase: number }[] = [];
    for (let i = 0; i < flock.count; i++) {
      const angle = (i / flock.count) * Math.PI * 2;
      base.push({
        x: flock.x + Math.cos(angle) * flock.radius * (0.45 + (i % 3) * 0.18),
        z: flock.z + Math.sin(angle) * flock.radius * (0.45 + (i % 2) * 0.2),
        y: flock.kind === 'shrimp' ? 0.12 : 0.55 + (i % 4) * 0.18,
        phase: angle,
      });
    }
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    scene.add(mesh);
    meshes.push({ mesh, base, kind: flock.kind });
  }
  return {
    update(time: number): void {
      for (const flock of meshes) {
        for (let i = 0; i < flock.base.length; i++) {
          const spot = flock.base[i];
          const bob = Math.sin(time * (flock.kind === 'shrimp' ? 3.2 : 2.2) + spot.phase);
          dummy.position.set(
            spot.x + Math.sin(time * 0.7 + spot.phase) * 0.35,
            spot.y + bob * (flock.kind === 'shrimp' ? 0.04 : 0.16),
            spot.z + Math.cos(time * 0.6 + spot.phase) * 0.35,
          );
          dummy.rotation.set(flock.kind === 'moth' ? bob * 0.6 : 0, time * 0.8 + spot.phase, 0);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          flock.mesh.setMatrixAt(i, dummy.matrix);
        }
        flock.mesh.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
