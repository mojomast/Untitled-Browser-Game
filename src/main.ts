import * as THREE from 'three/webgpu';
import { Input, type SimPad } from './input';
import { createPilot } from './game/game';
import { Hud } from './game/hud';
import type { MoodId } from './render/moods';
import type { QualityTier } from './render/pipeline';

/**
 * Little Fox Diorama — Pilot B2 (Gemini Neon pass).
 * WebGPURenderer from 'three/webgpu' with automatic WebGL2 fallback (`?webgl` forces WebGL2).
 */

const hud = new Hud();
const input = new Input();
const params = new URLSearchParams(location.search);
const forceWebGL = params.has('webgl');

const renderer = new THREE.WebGPURenderer({ antialias: false, forceWebGL });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.body.prepend(renderer.domElement);

const boot = document.querySelector('#start');
if (boot) boot.textContent = 'Growing the garden…';

let activeRenderer = renderer;
let initOk = false;

try {
  await activeRenderer.init();
  initOk = true;
} catch (error) {
  console.warn('Primary renderer init failed, retrying WebGL2 fallback:', error);
  if (!forceWebGL) {
    activeRenderer.domElement.remove();
    activeRenderer = new THREE.WebGPURenderer({ antialias: false, forceWebGL: true });
    activeRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));
    activeRenderer.setSize(window.innerWidth, window.innerHeight);
    activeRenderer.shadowMap.enabled = true;
    activeRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    activeRenderer.toneMappingExposure = 1.05;
    document.body.prepend(activeRenderer.domElement);
    try {
      await activeRenderer.init();
      initOk = true;
    } catch (fallbackErr) {
      console.error(fallbackErr);
    }
  }
}

if (!initOk) {
  if (boot) boot.textContent = 'The garden could not start. See the console.';
  throw new Error('WebGPURenderer failed to initialize on both WebGPU and WebGL2.');
}

const backend = activeRenderer.backend as { isWebGPUBackend?: boolean };
const isWebGPU = backend.isWebGPUBackend === true;
const label = isWebGPU ? 'WebGPU' : 'WebGL2';
console.log(`Little Fox Diorama (Neon) renderer: ${label}`);
hud.setRenderer(label);
if (boot) boot.textContent = 'Step into the garden';

// On software WebGPU adapters (e.g. SwiftShader) that accept init() then immediately lose the device,
// automatically reload into the WebGL2 fallback path rather than leaving a blank canvas.
if (isWebGPU && !forceWebGL) {
  const prevOnLost = activeRenderer.onDeviceLost;
  activeRenderer.onDeviceLost = (info) => {
    prevOnLost?.call(activeRenderer, info);
    if (!params.has('webgl')) {
      console.warn('WebGPU device lost; switching to WebGL2 fallback automatically.');
      const nextUrl = new URL(location.href);
      nextUrl.searchParams.set('webgl', '1');
      location.replace(nextUrl.toString());
    }
  };
}

const pilot = createPilot(activeRenderer, input, hud, label, isWebGPU);

const reqQuality = params.get('quality') as QualityTier | null;
if (reqQuality && ['low', 'medium', 'high', 'ultra'].includes(reqQuality)) {
  pilot.setQuality(reqQuality);
}
const reqMood = params.get('mood') as MoodId | null;
if (reqMood && ['morning', 'dusk', 'moonlit', 'sunshower'].includes(reqMood)) {
  pilot.setMood(reqMood);
}

document.querySelector('#start')?.addEventListener('click', () => pilot.start());
document.querySelector('#title')?.addEventListener('click', (event) => {
  if ((event.target as HTMLElement).closest('button, .blessing-btn')) return;
  pilot.start();
});

window.addEventListener('resize', () => pilot.resize());
activeRenderer.setAnimationLoop(() => pilot.frame());

window.__FOX_PILOT__ = {
  renderer: label,
  snapshot: () => pilot.snapshot(),
  project: (x: number, z: number) => pilot.project(x, z),
  setQuality: (q: QualityTier) => pilot.setQuality(q),
  setMood: (m: MoodId) => pilot.setMood(m),
  start: () => pilot.start(),
  restart: (newSeed?: boolean) => pilot.restart(newSeed),
  teleport: (x: number, z: number, yaw?: number) => pilot.teleport(x, z, yaw),
  setSimPad: (pad: SimPad | null) => input.setSimPad(pad),
};

declare global {
  interface Window {
    __FOX_PILOT__?: {
      renderer: string;
      snapshot: () => ReturnType<typeof pilot.snapshot>;
      project: (x: number, z: number) => { x: number; y: number };
      setQuality: (q: QualityTier) => void;
      setMood: (m: MoodId) => void;
      start: () => void;
      restart: (newSeed?: boolean) => void;
      teleport: (x: number, z: number, yaw?: number) => void;
      setSimPad: (pad: SimPad | null) => void;
    };
  }
}
