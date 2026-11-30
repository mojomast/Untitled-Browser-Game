import * as THREE from 'three/webgpu';
import type { AABB } from './collision';
import { createEmissive, createGlow, createStone, createToon } from './materials';

export interface Brazier {
  x: number;
  z: number;
  lit: boolean;
  light: THREE.PointLight;
  flame: THREE.Group;
  coals: THREE.Object3D;
  ring: THREE.Mesh;
}

export interface World {
  solids: AABB[];
  gateBox: AABB;
  gate: THREE.Group;
  gateOpen: boolean;
  gateT: number;
  braziers: Brazier[];
  sun: THREE.DirectionalLight;
  doorGlow: { value: number };
  doorLight: THREE.PointLight;
  playerSpawn: { x: number; z: number };
  knightSpawn: { x: number; z: number };
  bossSpawn: { x: number; z: number };
}

const stone = () => createStone(0x555c68);
const stoneDark = () => createStone(0x4e5560);
const iron = () => createToon(0x2e343c, '#8ea0b8', 0.18);
const gold = () => createToon(0xc6a15a, '#ffe2b0', 0.2);

/**
 * One crypt: a hall, a grate, a boss chamber, and the door the grate is named for.
 * Layout numbers are a placeholder blockout.
 */
export function buildWorld(scene: THREE.Scene): World {
  const solids: AABB[] = [];
  const floorMat = stone();
  const darkMat = stoneDark();
  const wallMat = stone();
  const ironMat = iron();
  const goldMat = gold();

  addBox(scene, floorMat, 18, 0.5, 42, 0, -0.25, 16, false);
  addBox(scene, floorMat, 24.4, 0.5, 28, 0, -0.25, -16.2, false);
  // A darker runner so the route from the door reads in fog.
  addBox(scene, darkMat, 2.4, 0.08, 28, 0, 0.04, 18, false);
  addBox(scene, darkMat, 2.4, 0.08, 20, 0, 0.04, -16, false);

  // Hall shell. East side is a colonnade so the moon can get in.
  wall(scene, wallMat, solids, 0, 36.2, 18.4, 1, 4.6);
  wall(scene, wallMat, solids, -9.15, 16.4, 1, 39.6, 4.6);
  // Leave a gap the width of the grate. The side walls meet that gap exactly.
  wall(scene, wallMat, solids, -5.65, -3.05, 7, 0.9, 4.6);
  wall(scene, wallMat, solids, 5.65, -3.05, 7, 0.9, 4.6);
  colonnade(scene, wallMat, solids, 9.15, -3.6, 36.2);

  // Chamber.
  wall(scene, wallMat, solids, 0, -29.55, 24.6, 1, 5.2);
  wall(scene, wallMat, solids, -12.25, -16.2, 1, 26.6, 5.2);
  chamberWindow(scene, wallMat, solids, 12.25);

  pillar(scene, wallMat, solids, -5.2, 9.2);
  pillar(scene, wallMat, solids, 5.2, 9.2);
  pillar(scene, wallMat, solids, -5.2, 2.4);
  pillar(scene, wallMat, solids, 5.2, 2.4);
  pillar(scene, wallMat, solids, -7.4, -12);
  pillar(scene, wallMat, solids, 7.4, -12);
  pillar(scene, wallMat, solids, -7.4, -22);
  pillar(scene, wallMat, solids, 7.4, -22);

  sarcophagus(scene, darkMat, goldMat, solids, -2.15, 13.4);
  rock(scene, darkMat, solids, 3.4, 15.6);
  rock(scene, darkMat, solids, -7.2, 6.4);
  rock(scene, darkMat, solids, 6.8, -8.5);
  rock(scene, darkMat, solids, -4.2, -24.5);

  const gate = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    const bar = addBox(scene, ironMat, 0.1, 3.7, 0.1, -1.65 + i * 0.55, 1.85, 0, true);
    gate.add(bar);
  }
  gate.position.set(0, 0, -3.05);
  scene.add(gate);

  const braziers = [
    brazier(scene, ironMat, -6.55, 14.6),
    brazier(scene, ironMat, 6.55, 6.6),
    brazier(scene, ironMat, -3.4, 4.6),
  ];

  const door = buildDoor(scene, wallMat, goldMat, ironMat);
  post(scene, wallMat, solids, -2.35, -28.15);
  post(scene, wallMat, solids, 2.35, -28.15);

  const hemi = new THREE.HemisphereLight(0x9aafc8, 0x2a241c, 0.32);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xd7e4ff, 2.45);
  sun.position.set(18, 26, 6);
  sun.target.position.set(0, 0, -4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.00018;
  sun.shadow.normalBias = 0.04;
  const cam = sun.shadow.camera;
  cam.left = -34;
  cam.right = 34;
  cam.top = 34;
  cam.bottom = -34;
  cam.near = 0.5;
  cam.far = 70;
  cam.updateProjectionMatrix();
  scene.add(sun);
  scene.add(sun.target);

  // A fill from the opposite side so the toon shadow band stays a band, not a void.
  const fill = new THREE.DirectionalLight(0x6d7c96, 0.16);
  fill.position.set(-10, 8, -8);
  scene.add(fill);

  return {
    solids,
    gateBox: { minX: -2.15, maxX: 2.15, minZ: -3.5, maxZ: -2.6 },
    gate,
    gateOpen: false,
    gateT: 0,
    braziers,
    sun,
    doorGlow: door.glow,
    doorLight: door.light,
    playerSpawn: { x: 0, z: 22 },
    knightSpawn: { x: 0.35, z: 6.1 },
    bossSpawn: { x: 0, z: -16.2 },
  };
}

export function activeSolids(world: World): AABB[] {
  if (world.gateOpen && world.gateT > 0.62) return world.solids;
  return world.solids.concat(world.gateBox);
}

function wall(
  scene: THREE.Scene,
  mat: THREE.Material,
  solids: AABB[],
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
): void {
  addBox(scene, mat, w, h, d, x, h / 2, z, true);
  solids.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
}

function colonnade(scene: THREE.Scene, mat: THREE.Material, solids: AABB[], x: number, z0: number, z1: number): void {
  const depth = z1 - z0;
  const z = (z0 + z1) / 2;
  addBox(scene, mat, 1, 1.45, depth, x, 0.72, z, true);
  addBox(scene, mat, 1, 0.7, depth, x, 4.35, z, true);
  solids.push({ minX: x - 0.5, maxX: x + 0.5, minZ: z0, maxZ: z1 });
  for (const pz of [-1, 4.2, 9.4, 14.6, 19.8, 25, 30.2, 35.2]) {
    addBox(scene, mat, 1, 4.8, 1.15, x, 2.4, pz, true);
  }
}

function chamberWindow(scene: THREE.Scene, mat: THREE.Material, solids: AABB[], x: number): void {
  // Solid flanks and a sill, with one tall opening over the arena.
  addBox(scene, mat, 1, 5.2, 8, x, 2.6, -8.2, true);
  addBox(scene, mat, 1, 5.2, 8, x, 2.6, -24.2, true);
  addBox(scene, mat, 1, 1.4, 10.6, x, 0.7, -16.2, true);
  addBox(scene, mat, 1, 0.8, 10.6, x, 4.7, -16.2, true);
  solids.push({ minX: x - 0.5, maxX: x + 0.5, minZ: -29.2, maxZ: -3.2 });
}

function pillar(scene: THREE.Scene, mat: THREE.Material, solids: AABB[], x: number, z: number): void {
  addBox(scene, mat, 1.05, 4.4, 1.05, x, 2.2, z, true);
  addBox(scene, mat, 1.35, 0.28, 1.35, x, 0.16, z, true);
  solids.push({ minX: x - 0.58, maxX: x + 0.58, minZ: z - 0.58, maxZ: z + 0.58 });
}

function post(scene: THREE.Scene, mat: THREE.Material, solids: AABB[], x: number, z: number): void {
  addBox(scene, mat, 0.7, 3.4, 0.7, x, 1.7, z, true);
  solids.push({ minX: x - 0.35, maxX: x + 0.35, minZ: z - 0.35, maxZ: z + 0.35 });
}

function sarcophagus(
  scene: THREE.Scene,
  body: THREE.Material,
  trim: THREE.Material,
  solids: AABB[],
  x: number,
  z: number,
): void {
  addBox(scene, body, 2.3, 0.7, 0.95, x, 0.35, z, true);
  addBox(scene, trim, 2.4, 0.1, 1.05, x, 0.74, z, true);
  solids.push({ minX: x - 1.15, maxX: x + 1.15, minZ: z - 0.5, maxZ: z + 0.5 });
}

function rock(scene: THREE.Scene, mat: THREE.Material, solids: AABB[], x: number, z: number): void {
  const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38, 0), mat);
  mesh.position.set(x, 0.22, z);
  mesh.scale.set(1.2, 0.7, 1);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
  solids.push({ minX: x - 0.36, maxX: x + 0.36, minZ: z - 0.3, maxZ: z + 0.3 });
}

function brazier(scene: THREE.Scene, ironMat: THREE.Material, x: number, z: number): Brazier {
  const bowl = addBox(scene, ironMat, 0.9, 0.7, 0.9, x, 0.35, z, true);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.045, 6, 18), createToon(0xc6a15a));
  ring.rotation.x = Math.PI / 2;
  ring.position.set(x, 0.08, z);
  ring.receiveShadow = true;
  scene.add(ring);
  const coals = new THREE.Mesh(new THREE.SphereGeometry(0.22, 6, 5), createEmissive('#5a2e16', 0.35));
  coals.position.set(x, 0.72, z);
  scene.add(coals);
  const flame = new THREE.Group();
  const fireMat = createEmissive('#ff9a3a', 3.4);
  for (let i = 0; i < 3; i++) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.16 - i * 0.03, 0.55, 5), fireMat);
    cone.position.y = 0.35 + i * 0.08;
    flame.add(cone);
  }
  flame.position.set(x, 0.75, z);
  flame.visible = false;
  scene.add(flame);
  const light = new THREE.PointLight(0xff9944, 0, 10, 2);
  light.position.set(x, 1.4, z);
  scene.add(light);
  void bowl;
  return { x, z, lit: false, light, flame, coals, ring };
}

function buildDoor(
  scene: THREE.Scene,
  wallMat: THREE.Material,
  goldMat: THREE.Material,
  ironMat: THREE.Material,
): { glow: { value: number }; light: THREE.PointLight } {
  addBox(scene, wallMat, 0.4, 3.5, 0.45, -1.55, 1.75, -28.55, true);
  addBox(scene, wallMat, 0.4, 3.5, 0.45, 1.55, 1.75, -28.55, true);
  addBox(scene, wallMat, 3.6, 0.4, 0.45, 0, 3.5, -28.55, true);
  addBox(scene, ironMat, 2.5, 3.1, 0.18, 0, 1.7, -28.55, true);
  const crackGlow = createGlow('#ffd7a1');
  const crack = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 2.5), crackGlow.material);
  crack.position.set(0, 1.7, -28.4);
  scene.add(crack);
  const glow = crackGlow.glow;
  const light = new THREE.PointLight(0xffc27a, 0, 9, 2);
  light.position.set(0, 1.8, -27.4);
  scene.add(light);
  addBox(scene, goldMat, 0.7, 0.7, 0.08, 0, 1.7, -28.28, false);
  void crack;
  return { glow, light };
}

function addBox(
  scene: THREE.Scene,
  mat: THREE.Material,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  cast: boolean,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}
