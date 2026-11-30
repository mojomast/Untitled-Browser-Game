import * as THREE from 'three/webgpu';
import { Input } from '../input';
import { createPipeline, type FramePipeline } from '../render/pipeline';
import { AudioBus } from './audio';
import { createRig, fitRig, updateRig, type Rig } from './cameraRig';
import { Feel } from './feel';
import { Hud } from './hud';
import { spawnBoss, spawnSlime, removeActor, updateEnemies, type Actor, type EnemyHooks } from './enemies';
import { createPlayer, resetPlayer, updatePlayer, type Player } from './player';
import { Sparks } from './vfx';
import { TUNE } from './tune';
import { buildWorld, resetWorld, type World } from './world';

export interface Pilot {
  frame: () => void;
  start: () => void;
  restart: () => void;
  resize: () => void;
  snapshot: () => PilotSnapshot;
  project: (x: number, z: number) => { x: number; y: number };
}

export interface PilotSnapshot {
  mode: 'title' | 'play';
  hp: number;
  x: number;
  z: number;
  state: string;
  dead: boolean;
  won: boolean;
  gate: number;
  plates: boolean[];
  enemies: { kind: string; gen: number; hp: number; x: number; z: number; state: string; stateT: number; pattern: string }[];
}

/**
 * Proposal slice. One garden: a manual page, splitting slimes, two sun-stones,
 * a gate, and the Moss Warden. Numbers live in tune.ts until a person playtests them.
 */
export function createPilot(
  renderer: THREE.WebGPURenderer,
  input: Input,
  hud: Hud,
): Pilot {
  const scene = new THREE.Scene();
  const rig = createRig(window.innerWidth / window.innerHeight);
  const selected: THREE.Object3D[] = [];
  const world = buildWorld(scene, selected);
  const player = createPlayer(scene, selected, world.spawn.x, world.spawn.z);
  const actors: Actor[] = [];
  const sparks = new Sparks(scene);
  const feel = new Feel();
  const audio = new AudioBus();
  const pipeline = createPipeline(renderer, scene, rig.camera, selected);
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  let mode: 'title' | 'play' = 'title';
  let won = false;
  let splitTold = false;
  let blossomHint = false;
  let manualLeft = 0;
  let acc = 0;
  let clock = 0;
  let last = performance.now();

  spawnInitial(scene, selected, world, actors);
  snap(rig, player, world, pipeline);

  const hooks: EnemyHooks = {
    onSplit: (x, z) => {
      sparks.burst(x, 0.5, z, 8);
      audio.split();
      if (!splitTold) {
        splitTold = true;
        hud.say('It comes apart.');
      }
    },
    onDie: (actor) => {
      sparks.burst(actor.x, actor.r, actor.z, actor.kind === 'boss' ? 14 : 8);
    },
    onBossHit: () => {},
    onRoar: () => {
      if (!world.bossAnnounced) {
        world.bossAnnounced = true;
        audio.roar();
        hud.say('The Moss Warden wakes.');
      }
    },
    onBlock: () => {
      audio.block();
      feel.freeze(0.04);
      feel.shake(0.12);
    },
    sparks: (x, y, z, n) => sparks.burst(x, y, z, n),
  };

  function start(): void {
    if (mode === 'play') return;
    audio.unlock();
    mode = 'play';
    hud.showTitle(false);
    hud.say('North, through the arch.');
  }

  function restart(): void {
    audio.unlock();
    for (const actor of actors) removeActor(actor, scene, selected);
    actors.length = 0;
    resetWorld(world);
    resetPlayer(player, world.spawn.x, world.spawn.z);
    spawnInitial(scene, selected, world, actors);
    won = false;
    splitTold = false;
    blossomHint = false;
    manualLeft = 0;
    acc = 0;
    feel.hitstopLeft = 0;
    feel.trauma = 0;
    hud.clearOverlays();
    hud.showTitle(false);
    mode = 'play';
    rig.snapped = false;
    hud.say('The garden tries again.');
  }

  function resize(): void {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    fitRig(rig.camera, aspect);
    renderer.setSize(window.innerWidth, window.innerHeight);
  }

  function frame(): void {
    const now = performance.now();
    const realDt = Math.min(0.05, (now - last) / 1000);
    last = now;
    clock += realDt;

    input.beginFrame();
    if (input.attackEdge) feel.noteAttack();
    if (input.dodgeEdge) feel.noteDodge();
    if (input.shakeEdge) {
      feel.reduced = !feel.reduced;
      hud.say(feel.reduced ? 'The air holds still.' : 'The air shakes again.');
    }
    if (mode === 'title' && input.startEdge) start();
    if (mode === 'play' && input.restartEdge) restart();

    const simTime = mode === 'play' ? feel.consume(realDt) : 0;
    acc += simTime;
    let steps = 0;
    while (acc >= TUNE.step && steps < 5) {
      step(TUNE.step);
      acc -= TUNE.step;
      steps++;
    }

    const shake = feel.offset();
    const focus = updateRig(rig, player.x, player.z, player.yaw, simTime > 0 ? realDt : 0, shake.x, shake.y, mode === 'title');
    pipeline.setFocus(focus);
    followSun(world, rig);
    bobPickups(world, clock);
    sparks.update(simTime);
    if (manualLeft > 0) {
      manualLeft -= realDt;
      if (manualLeft <= 0) hud.showManual(false);
    }

    const boss = actors.find((a) => a.kind === 'boss' && a.alive);
    hud.setHearts(player.hp, TUNE.maxHearts);
    hud.setBoss(boss && boss.aggro ? 'Moss Warden' : null, boss ? boss.hp / boss.maxHp : 0);
    hud.tick();
    feel.decayShake(realDt);
    input.endFrame();
    pipeline.render();
  }

  function step(dt: number): void {
    const aim = groundPoint(rig.camera, input.mouseX, input.mouseY);
    const move = input.moveAxis();
    const walls = world.gate.t < 0.72 ? world.walls.concat([world.gateBox]) : world.walls;
    const targets = actors
      .filter((a) => a.alive)
      .map((a) => ({ id: a.id, x: a.x, z: a.z, r: a.r, alive: a.alive, grace: a.grace, kind: a.kind }));

    const stepped = updatePlayer(
      player,
      dt,
      {
        moveX: move.x,
        moveZ: -move.y,
        aimX: aim.x - player.x,
        aimZ: aim.z - player.z,
        attack: feel.peekAttack(),
        attackHeld: input.mouseLeft,
        dodge: feel.peekDodge(),
        block: input.mouseRight,
      },
      walls,
      world.blocks,
      targets,
    );
    if (stepped.attacked) {
      feel.takeAttack();
      audio.swing();
    }
    if (stepped.dodged) {
      feel.takeDodge();
      audio.dodge();
      sparks.burst(player.x, 0.2, player.z, 4);
    }

    const before = new Map(actors.map((a) => [a.id, a.hp]));
    const result = updateEnemies(actors, player, walls, world.blocks, dt, input.mouseRight, scene, selected, hooks, stepped.hits);
    for (const extra of result.spawned) actors.push(extra);

    if (stepped.hits.length > 0) {
      let killed = false;
      for (const hit of stepped.hits) {
        const actor = actors.find((a) => a.id === hit.id);
        const hp = before.get(hit.id) ?? 0;
        if (!actor || !actor.alive || actor.hp < hp) {
          if (!actor || actor.hp <= 0 || !actor.alive) killed = true;
        }
      }
      audio.hit();
      feel.freeze(killed ? TUNE.hitstopHeavy : TUNE.hitstopLight);
      feel.shake(killed ? TUNE.shakeHeavy : TUNE.shakeLight);
    }

    if (result.playerHit) {
      audio.hurt();
      feel.freeze(player.hp <= 0 ? TUNE.hitstopHeavy : TUNE.hitstopLight);
      feel.shake(player.hp <= 0 ? 0.6 : TUNE.shakeLight + 0.08);
      if (player.state === 'dead') {
        audio.die();
        hud.showDeath();
      }
    }

    if (result.bossDead && !won) {
      won = true;
      audio.win();
      hud.showBanner('The garden rests. Walk it, or press R to begin again.');
    }

    if (player.state !== 'dead') {
      for (const plate of world.plates) {
        if (plate.pressed) continue;
        const dx = player.x - plate.x;
        const dz = player.z - plate.z;
        if (dx * dx + dz * dz < 0.95 * 0.95) {
          plate.pressed = true;
          plate.mesh.position.y = 0.03;
          (plate.mesh.material as THREE.MeshToonNodeMaterial).color.set('#f0c36a');
          audio.plate();
          hud.say(world.plates.every((p) => p.pressed) ? 'Both stones remember you.' : 'A sun-stone stays down.');
        }
      }
      if (!world.platesDone && world.plates.every((p) => p.pressed)) {
        world.platesDone = true;
        audio.gate();
        hud.say('The bars rise.');
      }
      if (!world.manual.taken) {
        const dx = player.x - world.manual.x;
        const dz = player.z - world.manual.z;
        if (dx * dx + dz * dz < 0.85 * 0.85) {
          world.manual.taken = true;
          world.manual.mesh.visible = false;
          audio.page();
          hud.showManual(true);
          manualLeft = 8;
        }
      }
      if (!world.blossom.taken) {
        const dx = player.x - world.blossom.x;
        const dz = player.z - world.blossom.z;
        if (dx * dx + dz * dz < 0.8 * 0.8) {
          if (player.hp < TUNE.maxHearts) {
            player.hp = Math.min(TUNE.maxHearts, player.hp + 2);
            world.blossom.taken = true;
            world.blossom.mesh.visible = false;
            audio.heal();
            hud.say('The blossom mends you.');
          } else if (!blossomHint) {
            blossomHint = true;
            hud.say('The blossom waits until you are hurt.');
          }
        }
      }
    }

    world.gate.t = world.platesDone ? Math.min(1, world.gate.t + dt / 0.85) : 0;
    world.gate.bars.position.y = world.gate.t * 2.55;

    if (player.state !== 'dead' && !world.platesDone && player.z < -9.4 && Math.abs(player.x) < 2.2) {
      if (!world.gate.announced) {
        world.gate.announced = true;
        hud.say('Two sun-stones in the court.');
      }
    }
  }

  return {
    frame,
    start,
    restart,
    resize,
    project: (x: number, z: number) => {
      const v = new THREE.Vector3(x, 0.6, z).project(rig.camera);
      return {
        x: (v.x * 0.5 + 0.5) * window.innerWidth,
        y: (-v.y * 0.5 + 0.5) * window.innerHeight,
      };
    },
    snapshot: () => ({
      mode,
      hp: player.hp,
      x: player.x,
      z: player.z,
      state: player.state,
      dead: player.state === 'dead',
      won,
      gate: world.gate.t,
      plates: world.plates.map((p) => p.pressed),
      enemies: actors
        .filter((a) => a.alive)
        .map((a) => ({
          kind: a.kind,
          gen: a.gen,
          hp: a.hp,
          x: a.x,
          z: a.z,
          state: a.state,
          stateT: a.stateT,
          pattern: a.pattern,
        })),
    }),
  };

  function groundPoint(camera: THREE.Camera, clientX: number, clientY: number): { x: number; z: number } {
    ndc.set((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const origin = raycaster.ray.origin;
    const dir = raycaster.ray.direction;
    if (Math.abs(dir.y) < 1e-5) return { x: player.x, z: player.z };
    const t = -origin.y / dir.y;
    return { x: origin.x + dir.x * t, z: origin.z + dir.z * t };
  }
}

function spawnInitial(scene: THREE.Scene, selected: THREE.Object3D[], world: World, actors: Actor[]): void {
  for (const spot of world.slimeSpawns) actors.push(spawnSlime(scene, selected, spot.x, spot.z, 0));
  actors.push(spawnBoss(scene, selected, world.bossSpawn.x, world.bossSpawn.z));
}

function snap(rig: Rig, player: Player, world: World, pipeline: FramePipeline): void {
  const focus = updateRig(rig, player.x, player.z, player.yaw, 0, 0, 0, true);
  pipeline.setFocus(focus);
  followSun(world, rig);
}

function followSun(world: World, rig: Rig): void {
  const sun = world.sun;
  sun.position.set(rig.look.x + 7.5, 16, rig.look.z + 5.5);
  sun.target.position.set(rig.look.x, 0, rig.look.z);
  sun.target.updateMatrixWorld();
  const cam = sun.shadow.camera;
  cam.updateProjectionMatrix();
}

function bobPickups(world: World, time: number): void {
  if (!world.manual.taken) {
    world.manual.mesh.position.y = 0.18 + Math.sin(time * 2.2) * 0.06;
    world.manual.mesh.rotation.y = Math.sin(time * 0.7) * 0.35;
  }
  if (!world.blossom.taken) world.blossom.mesh.rotation.y = time * 0.5;
}
