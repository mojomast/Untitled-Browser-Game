import { Scene, Timer } from 'three/webgpu';
import { createBoss, createKnight, createPlayer } from './actors';
import { AudioBus } from './audio';
import { FollowCamera } from './camera';
import { Fx } from './fx';
import { Game, debug } from './game';
import { Hud } from './hud';
import { Input } from './input';
import { applyFog, bootRenderer, createPipeline } from './pipeline';
import { buildWorld } from './world';

/**
 * Ashen Door — a proposal slice, not a locked direction.
 * One crypt, one shield knight, three braziers, one crow-reaper.
 * Feel numbers and the look are placeholders for usr-frank to react to.
 */
async function main(): Promise<void> {
  const hud = new Hud();
  hud.setBadge('lighting the crypt…');
  const { renderer, path } = await bootRenderer();
  const scene = new Scene();
  applyFog(scene);
  const world = buildWorld(scene);
  const player = createPlayer(scene);
  const knight = createKnight(scene);
  const boss = createBoss(scene);
  const fx = new Fx(scene);
  const input = new Input(renderer.domElement);
  const audio = new AudioBus();
  const camera = new FollowCamera();
  const game = new Game(world, player, knight, boss, fx, hud, input, audio, camera);
  hud.onShakeToggle = () => game.toggleShake();

  game.sync(1, 0, false);
  renderer.render(scene, camera.camera);
  const pipeline = createPipeline(renderer, scene, camera.camera, world.sun);

  const shadowMap = world.sun.shadow.map as { depthTexture?: unknown } | null;
  debug.shadowReady = Boolean(shadowMap && shadowMap.depthTexture);
  debug.rendererPath = path;
  hud.setBadge(path === 'webgpu' ? 'renderer · webgpu' : 'renderer · webgl2');
  window.__ashen = debug;

  const timer = new Timer();
  let acc = 0;
  const step = 1 / 60;
  renderer.setAnimationLoop(() => {
    // performance.now() only. The rAF timestamp can sit behind that clock after a
    // long shader compile and rewind the sim.
    timer.update();
    const realDt = Math.min(0.05, Math.max(0, timer.getDelta()));
    game.beginFrame();
    if (game.hitstop > 0) {
      game.hitstop = Math.max(0, game.hitstop - realDt);
      game.sync(1, realDt, true);
    } else {
      acc = Math.max(0, Math.min(0.1, acc + realDt));
      let guard = 0;
      while (acc >= step && guard++ < 4) {
        game.step(step);
        acc -= step;
        if (game.hitstop > 0) {
          acc = 0;
          break;
        }
      }
      game.sync(acc / step, realDt, false);
    }
    game.endFrame();
    pipeline.render();
    debug.ready = true;
  });

  window.addEventListener('resize', () => {
    camera.resize();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });
}

declare global {
  interface Window {
    __ashen?: typeof debug;
  }
}

main().catch((err: unknown) => {
  const badge = document.getElementById('badge');
  if (badge) badge.textContent = 'failed to start';
  console.error(err);
});
