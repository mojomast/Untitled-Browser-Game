import * as THREE from 'three/webgpu';
import { color } from 'three/tsl';
import { createActor, createEmissive, createToon, type ActorMaterial } from './materials';

export interface Bar {
  root: THREE.Group;
  fill: THREE.Mesh;
}

export interface PlayerActor {
  root: THREE.Group;
  visual: THREE.Group;
  sword: THREE.Group;
  orb: THREE.Mesh;
  lantern: THREE.PointLight;
  body: ActorMaterial;
}

export interface KnightActor {
  root: THREE.Group;
  visual: THREE.Group;
  shield: THREE.Group;
  sword: THREE.Group;
  bar: Bar;
  body: ActorMaterial;
}

export interface BossActor {
  root: THREE.Group;
  visual: THREE.Group;
  scythe: THREE.Group;
  bar: Bar;
  body: ActorMaterial;
}

const metal = () => createToon(0xd5dbe4, '#e7eef8', 0.25);
const gold = () => createToon(0xd4b36a, '#ffe6bf', 0.3);

export function createPlayer(scene: THREE.Scene): PlayerActor {
  const body = createActor(0x41536e, '#d5e4ff');
  const bone = createToon(0xe6dccb, '#fff4e6', 0.2);
  const root = new THREE.Group();
  const visual = new THREE.Group();
  const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.15, 6), body.material);
  cloak.position.y = 0.62;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 7, 6), bone);
  head.position.y = 1.28;
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.28, 4), gold());
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 1.24, 0.22);
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.035, 4, 4), createToon(0x1a120c));
  const eyeR = eyeL.clone();
  eyeL.position.set(-0.07, 1.34, 0.14);
  eyeR.position.set(0.07, 1.34, 0.14);
  const lanternMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.16), createEmissive('#ffb15a', 2.8));
  lanternMesh.position.set(-0.34, 0.78, 0.12);
  const sword = new THREE.Group();
  sword.position.set(0.26, 0.78, 0.05);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.85), metal());
  blade.position.z = 0.48;
  sword.add(blade);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), createEmissive('#ffe1b0', 4));
  orb.position.set(0, 1.05, 0.7);
  orb.visible = false;
  for (const mesh of [cloak, head, beak, eyeL, eyeR, lanternMesh, blade, orb]) {
    mesh.castShadow = true;
  }
  visual.add(cloak, head, beak, eyeL, eyeR, lanternMesh, sword, orb);
  root.add(visual);
  const lantern = new THREE.PointLight(0xffbb77, 2.2, 7.5, 2);
  lantern.position.set(-0.3, 0.9, 0.15);
  root.add(lantern);
  root.scale.setScalar(1.2);
  scene.add(root);
  return { root, visual, sword, orb, lantern, body };
}

export function createKnight(scene: THREE.Scene): KnightActor {
  const body = createActor(0x8b93a0, '#d5e2f2');
  const shieldMat = createToon(0x3e4c62, '#9eb6d8', 0.35);
  const root = new THREE.Group();
  const visual = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 0.38), body.material);
  torso.position.y = 0.95;
  const hips = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.34), body.material);
  hips.position.y = 0.38;
  const helm = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.32, 0.36), body.material);
  helm.position.y = 1.5;
  const slit = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.06), createToon(0x1c140e));
  slit.position.set(0, 1.5, 0.18);
  const shield = new THREE.Group();
  const kite = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.95, 0.1), shieldMat);
  kite.position.set(0, 0.95, 0.42);
  const boss = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.06), gold());
  boss.position.set(0, 1.0, 0.5);
  shield.add(kite, boss);
  const sword = new THREE.Group();
  sword.position.set(0.42, 0.9, 0.1);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.9), metal());
  blade.position.z = 0.5;
  sword.add(blade);
  for (const mesh of [torso, hips, helm, kite, blade]) mesh.castShadow = true;
  visual.add(torso, hips, helm, slit, shield, sword);
  root.add(visual);
  root.scale.setScalar(1.15);
  const bar = makeBar(scene, 0.9);
  scene.add(root);
  return { root, visual, shield, sword, bar, body };
}

export function createBoss(scene: THREE.Scene): BossActor {
  const body = createActor(0x241820, '#e7c8ff');
  const bone = createToon(0xe7ded0, '#fff6ea', 0.25);
  const root = new THREE.Group();
  const visual = new THREE.Group();
  const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.72, 2.15, 7), body.material);
  cloak.position.y = 1.1;
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), bone);
  skull.position.y = 2.25;
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.42, 4), gold());
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 2.18, 0.3);
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.05, 5, 4), createEmissive('#ff5a3a', 2.2));
  const eyeR = eyeL.clone();
  eyeL.position.set(-0.1, 2.34, 0.18);
  eyeR.position.set(0.1, 2.34, 0.18);
  const scythe = new THREE.Group();
  scythe.position.set(0.45, 1.15, 0.1);
  const haft = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.3, 0.06), createToon(0x4a3b32));
  haft.position.y = 0.7;
  const bladeMat = metal();
  const bladeA = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.5, 0.16), bladeMat);
  bladeA.position.set(0.05, 1.7, 0.28);
  bladeA.rotation.x = -0.8;
  const bladeB = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.45, 0.14), bladeMat);
  bladeB.position.set(0.05, 1.45, 0.48);
  bladeB.rotation.x = -1.3;
  scythe.add(haft, bladeA, bladeB);
  for (const mesh of [cloak, skull, beak, haft, bladeA]) mesh.castShadow = true;
  visual.add(cloak, skull, beak, eyeL, eyeR, scythe);
  root.add(visual);
  root.scale.setScalar(1.12);
  const bar = makeBar(scene, 1.15);
  scene.add(root);
  return { root, visual, scythe, bar, body };
}

function makeBar(scene: THREE.Scene, width: number): Bar {
  const root = new THREE.Group();
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(width, 0.09), flat('#241816'));
  const fill = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.06, 0.05), flat('#e25b3c'));
  fill.position.z = 0.01;
  root.add(bg, fill);
  root.visible = false;
  root.renderOrder = 3;
  scene.add(root);
  return { root, fill };
}

function flat(hex: string): THREE.MeshBasicNodeMaterial {
  const mat = new THREE.MeshBasicNodeMaterial();
  mat.colorNode = color(hex);
  mat.fog = false;
  mat.depthTest = false;
  return mat;
}
