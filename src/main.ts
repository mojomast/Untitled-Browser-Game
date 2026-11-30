import * as THREE from 'three/webgpu';
import { Lighting } from 'three/webgpu';
import { ClusteredLighting } from 'three/addons/lighting/ClusteredLighting.js';
import { AudioBus } from './audio';
import { Boss } from './boss';
import { CameraRig } from './cameraRig';
import { Feel } from './feel';
import { Game } from './game';
import { Hud } from './hud';
import { Horde } from './horde';
import { Input } from './input';
import { LightField } from './lights';
import { Particles } from './particles';
import { Player } from './player';
import { Post } from './post';
import { World } from './world';

/**
 * Pilot C — Underworld Rush. A proposal slice, not a direction the team has picked.
 * WebGPURenderer falls back to WebGL2 on its own. ?webgl forces that path.
 */
async function main(): Promise<void> {
  const hud = new Hud();
  const params = new URLSearchParams(location.search);
  const renderer = await createRenderer(params.has('webgl'));
  const backend = renderer.backend as { isWebGPUBackend?: boolean };
  const isWebGPU = backend.isWebGPUBackend === true;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x10060c);
  scene.fog = new THREE.Fog(0x10060c, 28, 70);
  const camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, 0.15, 160);

  // WebGL2 runs clustered shading through transform feedback. A fine grid
  // (the WebGPU settings) is hundreds of thousands of vertex invocations
  // and stalls a software GL. Coarser tiles still light 100+ points.
  let clustered: ClusteredLighting | null = null;
  try {
    clustered = isWebGPU
      ? new ClusteredLighting(256, 32, 24, 48)
      : new ClusteredLighting(160, 64, 6, 12);
  } catch {
    clustered = null;
  }
  if (!isWebGPU) renderer.setPixelRatio(Math.min(window.devicePixelRatio, 0.6));
  const lights = new LightField(scene, renderer, clustered, new Lighting(), !params.has('lights0'));
  const world = new World(scene);
  const player = new Player(scene);
  const horde = new Horde(scene);
  const boss = new Boss(scene);
  const particles = new Particles(scene, isWebGPU);
  const input = new Input();
  const audio = new AudioBus();
  const feel = new Feel();
  const cam = new CameraRig(camera);
  cam.snap(player.x, player.z);

  hud.setBoot(isWebGPU ? 'WebGPU ready — stirring the coals…' : 'WebGL2 fallback — stirring the coals…');
  renderer.compute(horde.initKernel);
  renderer.compute(particles.initKernel);
  if (!isWebGPU) world.sun.shadow.mapSize.set(1024, 1024);
  const post = new Post(renderer, scene, camera);
  if (params.has('noblur')) post.setBlur(false);
  await renderer.compileAsync(scene, camera);

  const game = new Game({
    renderer,
    camera,
    input,
    hud,
    world,
    player,
    horde,
    boss,
    particles,
    audio,
    feel,
    cam,
    lights,
    post,
    isWebGPU,
  });
  window.addEventListener('resize', () => game.resize());
  hud.clearBoot();
  if (params.has('debug')) {
    const debug = { player, world, horde, boss, lights, feel, camera };
    (window as unknown as { __ur: typeof debug }).__ur = debug;
  }
  renderer.setAnimationLoop((time) => game.frame(time));
}

async function createRenderer(forceWebGL: boolean): Promise<THREE.WebGPURenderer> {
  const renderer = new THREE.WebGPURenderer({
    antialias: true,
    forceWebGL,
    requiredLimits: forceWebGL ? undefined : { maxStorageBuffersInVertexStage: 4 },
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.88;
  document.body.appendChild(renderer.domElement);
  try {
    await renderer.init();
    return renderer;
  } catch (err) {
    renderer.domElement.remove();
    if (forceWebGL) throw err;
    return createRenderer(true);
  }
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  const root = document.getElementById('root');
  if (root) root.textContent = `Underworld Rush failed to start: ${message}`;
});
