import * as THREE from 'three/webgpu';
import { HOP_CRACKS, HOP_PADS, HUSH_GATE, UPGRADES } from './content';
import { createCritters, type CritterFlock } from './critters';
import { createScentRibbon, type ScentRibbon } from './scent';
import { emissiveCrystalMaterial, shade, toonMaterial } from '../render/materials';
import type { AtmosphereUniforms } from '../render/moods';
import type { Circle } from './collision';

export interface UpgradePickup {
  id: 'scent' | 'hop';
  name: string;
  blurb: string;
  x: number;
  z: number;
  taken: boolean;
  mesh: THREE.Group;
}

export interface ContentDressing {
  critters: CritterFlock;
  scent: ScentRibbon;
  upgrades: UpgradePickup[];
  hopCracks: Circle[];
  hopPads: { x: number; z: number }[];
  hushGate: { x: number; z: number };
}

export function buildContentDressing(scene: THREE.Scene, atmo: AtmosphereUniforms): ContentDressing {
  const upgrades: UpgradePickup[] = UPGRADES.map((spec) => {
    const mesh = new THREE.Group();
    const pedestal = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.22, 8), toonMaterial('#efe6cf', { rim: 0.16, atmo })));
    pedestal.position.y = 0.12;
    const token = new THREE.Mesh(
      spec.id === 'scent' ? new THREE.OctahedronGeometry(0.16, 0) : new THREE.SphereGeometry(0.16, 8, 6),
      emissiveCrystalMaterial(spec.id === 'scent' ? '#ffe7a2' : '#f4fbff', spec.id === 'scent' ? '#ffbf62' : '#b9e7ff', 2.1),
    );
    token.position.y = 0.42;
    mesh.add(pedestal, token);
    mesh.position.set(spec.x, 0, spec.z);
    scene.add(mesh);
    return { id: spec.id, name: spec.name, blurb: spec.blurb, x: spec.x, z: spec.z, taken: false, mesh };
  });

  for (const crack of HOP_CRACKS) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(crack.r, 20), toonMaterial('#1c3144', { rim: 0.05, atmo }));
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(crack.x, 0.03, crack.z);
    scene.add(disc);
  }
  for (const pad of HOP_PADS) {
    const stone = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.46, 0.16, 8), toonMaterial('#f7fbff', { rim: 0.3, atmo })));
    stone.position.set(pad.x, 0.09, pad.z);
    scene.add(stone);
  }

  const scent = createScentRibbon(scene);
  scent.hush.position.x = HUSH_GATE.x;
  scent.hush.position.z = HUSH_GATE.z;

  return {
    critters: createCritters(scene, atmo),
    scent,
    upgrades,
    hopCracks: HOP_CRACKS.map((crack) => ({ x: crack.x, z: crack.z, r: crack.r })),
    hopPads: HOP_PADS.map((pad) => ({ x: pad.x, z: pad.z })),
    hushGate: { x: HUSH_GATE.x, z: HUSH_GATE.z },
  };
}
