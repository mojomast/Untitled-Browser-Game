import * as THREE from 'three/webgpu';
import { emissiveCrystalMaterial } from '../render/materials';

export interface ScentTarget {
  x: number;
  z: number;
  active: boolean;
}

export interface ScentRibbon {
  motes: THREE.Mesh[];
  hush: THREE.Mesh;
  update(enabled: boolean, x: number, z: number, targets: readonly ScentTarget[], time: number): void;
}

/** A short ribbon of motes that points at the nearest still-hidden secret. */
export function createScentRibbon(scene: THREE.Scene): ScentRibbon {
  const geo = new THREE.SphereGeometry(0.07, 6, 5);
  const mat = emissiveCrystalMaterial('#ffe7a2', '#ffbf62', 1.8);
  const motes: THREE.Mesh[] = [];
  for (let i = 0; i < 8; i++) {
    const mote = new THREE.Mesh(geo, mat);
    mote.visible = false;
    mote.frustumCulled = false;
    scene.add(mote);
    motes.push(mote);
  }
  const hush = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.045, 6, 18), emissiveCrystalMaterial('#d8ffb0', '#9be07a', 1.4));
  hush.rotation.x = Math.PI / 2;
  hush.position.y = 0.08;
  hush.visible = false;
  scene.add(hush);
  return {
    motes,
    hush,
    update(enabled, x, z, targets, time): void {
      let best: ScentTarget | null = null;
      let bestD = 64;
      for (const target of targets) {
        if (!target.active) continue;
        const d = Math.hypot(target.x - x, target.z - z);
        if (d < bestD) {
          bestD = d;
          best = target;
        }
      }
      const show = enabled && best !== null && bestD < 28;
      for (let i = 0; i < motes.length; i++) {
        const mote = motes[i];
        mote.visible = show;
        if (!show || !best) continue;
        const u = (i + 1) / (motes.length + 1);
        mote.position.set(
          x + (best.x - x) * u + Math.sin(time * 2 + i) * 0.08,
          0.35 + Math.sin(time * 3 + i * 0.6) * 0.08,
          z + (best.z - z) * u + Math.cos(time * 2 + i) * 0.08,
        );
      }
    },
  };
}
