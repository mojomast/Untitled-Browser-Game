import * as THREE from 'three';
import { Input } from './input';

// Starter scene: a greybox room, a placeholder player, and an angled overhead camera.
// Everything here is a placeholder until the spec's camera and art decisions are made.

const ROOM_SIZE = 20;
const PLAYER_SPEED = 6; // units per second
const CAMERA_OFFSET = new THREE.Vector3(0, 14, 10); // angled overhead view

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a1d24);

const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 200);

// Lighting
scene.add(new THREE.HemisphereLight(0xdde6ff, 0x30281e, 0.8));
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.position.set(8, 16, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
const s = ROOM_SIZE / 2 + 2;
Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s });
scene.add(sun);

// Greybox room: floor plus four low walls
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(ROOM_SIZE, ROOM_SIZE),
  new THREE.MeshStandardMaterial({ color: 0x777777 }),
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const wallMat = new THREE.MeshStandardMaterial({ color: 0x555555 });
const half = ROOM_SIZE / 2;
for (const [x, z, w, d] of [
  [0, -half, ROOM_SIZE, 1],
  [0, half, ROOM_SIZE, 1],
  [-half, 0, 1, ROOM_SIZE],
  [half, 0, 1, ROOM_SIZE],
] as const) {
  const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 1.5, d), wallMat);
  wall.position.set(x, 0.75, z);
  wall.castShadow = wall.receiveShadow = true;
  scene.add(wall);
}

// Placeholder player
const player = new THREE.Mesh(
  new THREE.CapsuleGeometry(0.4, 0.8, 4, 12),
  new THREE.MeshStandardMaterial({ color: 0x4fa3ff }),
);
player.position.y = 0.8;
player.castShadow = true;
scene.add(player);

const input = new Input();
const clock = new THREE.Clock();
const move = new THREE.Vector3();
const bound = half - 0.5 - 0.4; // inside walls, minus player radius

function update(dt: number) {
  const { x, y } = input.moveAxis();
  move.set(x, 0, -y);
  if (move.lengthSq() > 0) {
    move.normalize().multiplyScalar(PLAYER_SPEED * dt);
    player.position.add(move);
    player.position.x = THREE.MathUtils.clamp(player.position.x, -bound, bound);
    player.position.z = THREE.MathUtils.clamp(player.position.z, -bound, bound);
    player.rotation.y = Math.atan2(x, -y);
  }

  camera.position.copy(player.position).add(CAMERA_OFFSET);
  camera.lookAt(player.position);
}

function frame() {
  const dt = Math.min(clock.getDelta(), 0.1); // clamp so a tab switch doesn't teleport the player
  update(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

frame();
