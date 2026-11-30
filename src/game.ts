import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  MathUtils,
  PCFShadowMap,
  PerspectiveCamera,
  PointLight,
  Raycaster,
  Scene,
  Vector2,
  WebGPURenderer,
} from 'three/webgpu';
import { loadBank } from './assets';
import { createBillboard, decayFlash, facingPose, lookYaw, type SpriteRig } from './billboard';
import { hitsAny, lineClear, type AABB } from './collision';
import { createBoss, createGrunt, resetEnemy, strikeEnemy, updateEnemy, wakeBoss, type Enemy } from './enemy';
import type { Hud } from './hud';
import { Input } from './input';
import { AudioBus } from './audio';
import { createPost, GRADE_LABEL, type Grade } from './post';
import { coneHit, createPlayer, hurtPlayer, resetPlayer, updatePlayer, type Buffers } from './player';
import { TUNE } from './tune';
import { createFlipbook, createPool, createRing, spawn, updateFlipbooks } from './vfx';
import { buildWorld, resetBlocks, type Block } from './world';

const GRADES: Grade[] = ['crt', 'pixel', 'clean'];

export type Game = {
  start: () => void;
  restart: () => void;
  cycleGrade: () => void;
  backend: 'WebGPU' | 'WebGL2';
};

export async function createGame(hud: Hud): Promise<Game> {
  const params = new URLSearchParams(location.search);
  const renderer = new WebGPURenderer({ antialias: false, forceWebGL: params.get('gl') === '1' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.32;
  document.body.appendChild(renderer.domElement);
  await renderer.init();
  const backend = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend === true ? 'WebGPU' : 'WebGL2';
  console.info(`[pixel-knight] renderer ${backend}`);
  hud.backend(backend);

  const scene = new Scene();
  scene.background = new Color(0xcbb892);
  scene.fog = new Fog(0xcbb892, 30, 74);
  const camera = new PerspectiveCamera(TUNE.camFov, window.innerWidth / window.innerHeight, 0.1, 180);
  camera.position.set(0, TUNE.camHeight, 12 + TUNE.camBack);

  const hemi = new HemisphereLight(0xfff6e4, 0x8a6a4e, 1.55);
  scene.add(hemi);
  const sun = new DirectionalLight(0xffe6c4, 3.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.035;
  sun.shadow.camera.near = 0.5;
  sun.shadow.camera.far = 46;
  scene.add(sun);
  scene.add(sun.target);

  const bank = await loadBank();
  const world = buildWorld(scene, bank);
  for (const torch of world.torches) {
    const light = new PointLight(0xff8d3a, 8, 10, 2);
    light.position.set(torch.x, 1.7, torch.z);
    scene.add(light);
  }

  const playerRig = createBillboard(bank.knight, bank.knightCols, bank.knightRows, 1.05, 1.64);
  scene.add(playerRig.mesh);
  const player = createPlayer(playerRig);

  const hall: AABB = { minX: -10.6, maxX: 10.6, minZ: -7.15, maxZ: 6.55 };
  const lair: AABB = { minX: -10.6, maxX: 10.6, minZ: -31.3, maxZ: -21.05 };
  const gruntRig = (x: number, z: number) => {
    const rig = createBillboard(bank.beetle, bank.beetleCols, bank.beetleRows, 1.2, 1.22);
    rig.tint.value.set(0.82, 1.08, 0.8);
    rig.mesh.position.set(x, 0, z);
    scene.add(rig.mesh);
    return rig;
  };
  const enemies: Enemy[] = [
    createGrunt(-4.4, 3.4, gruntRig(-4.4, 3.4), hall),
    createGrunt(4.6, 0.6, gruntRig(4.6, 0.6), hall),
  ];
  const bossRig = createBillboard(bank.beetle, bank.beetleCols, bank.beetleRows, 2.2, 2.25);
  scene.add(bossRig.mesh);
  const boss = createBoss(0, -26.2, bossRig, lair);
  enemies.push(boss);
  for (const enemy of enemies) scene.add(enemy.lane);

  const flames = world.torches.map((torch) => {
    const flame = createFlipbook(bank.flame, 4, 0.7, 0.85, true, 'feet');
    flame.mesh.position.set(torch.x, 1.02, torch.z);
    scene.add(flame.mesh);
    return flame;
  });
  const slashes = createPool(bank.slash, 4, 1.55, 1.35, 6, 'center');
  const dusts = createPool(bank.dust, 4, 1.15, 0.9, 6, 'feet');
  const impacts = createPool(bank.impact, 4, 0.9, 0.9, 6, 'center');
  const sparks = createPool(bank.spark, 4, 1.2, 1.2, 4, 'center');
  const smokes = createPool(bank.smoke, 4, 1.3, 1.1, 4, 'feet');
  const bursts = [...slashes, ...dusts, ...impacts, ...sparks, ...smokes];
  for (const book of bursts) scene.add(book.mesh);
  const ring = createRing();
  scene.add(ring);

  const input = new Input();
  input.attach(renderer.domElement);
  const audio = new AudioBus();
  const raycaster = new Raycaster();
  const ndc = new Vector2();
  const { pipeline, apply } = createPost(renderer, scene, camera);

  let grade: Grade = 'crt';
  let started = false;
  let won = false;
  let hasKey = false;
  let chestOpen = false;
  let door = 0;
  let doorGoing = false;
  let hitstop = 0;
  let trauma = 0;
  let shakeScale = 1;
  let acc = 0;
  let elapsed = 0;
  const focus = { x: 0, z: 12 };
  const buffers: Buffers = { attack: 0, dodge: 0, spin: 0 };

  const staticSolids = (): AABB[] => (doorGoing ? world.solids : world.solids.concat(world.doorSolids));

  const blockBoxes = (skip?: Block): AABB[] =>
    world.blocks.filter((block) => block !== skip).map((block) => ({
      minX: block.x - block.half,
      maxX: block.x + block.half,
      minZ: block.z - block.half,
      maxZ: block.z + block.half,
    }));

  const slideBlocks = (dt: number) => {
    for (const block of world.blocks) {
      if (!block.sliding) continue;
      block.slide += dt / TUNE.pushTime;
      const k = Math.min(1, block.slide);
      const s = k * k * (3 - 2 * k);
      block.x = block.fromX + (block.toX - block.fromX) * s;
      block.z = block.fromZ + (block.toZ - block.fromZ) * s;
      if (k >= 1) block.sliding = false;
      block.mesh.position.set(block.x, 0.58, block.z);
    }
  };

  const tryPush = (block: Block, dirX: number, dirZ: number): boolean => {
    if (block.sliding) return false;
    // Gate crate: one long shove north, clear of the doorway, then it stays put.
    if (block.id === 'gate' && (dirZ >= 0 || dirX !== 0 || block.z <= -10.2)) return false;
    // Vault crate: east only, and it locks once it sits on the plate.
    if (block.id === 'vault' && (dirX <= 0 || dirZ !== 0 || block.x >= 9.5)) return false;
    const step = block.id === 'gate' ? 2.7 : TUNE.pushStep;
    const nx = block.x + dirX * step;
    const nz = block.z + dirZ * step;
    const walls = staticSolids().concat(blockBoxes(block));
    if (hitsAny(nx, nz, block.half - 0.04, walls)) return false;
    block.sliding = true;
    block.slide = 0;
    block.fromX = block.x;
    block.fromZ = block.z;
    block.toX = nx;
    block.toZ = nz;
    audio.push();
    spawn(dusts, nx, 0.02, nz, 0.28);
    return true;
  };

  const resolveBlocks = () => {
    const wish = input.wish();
    for (const block of world.blocks) {
      const dx = player.x - block.x;
      const dz = player.z - block.z;
      const penX = player.r + block.half - Math.abs(dx);
      const penZ = player.r + block.half - Math.abs(dz);
      if (penX <= 0 || penZ <= 0) continue;
      const walls = staticSolids();
      if (penX < penZ) {
        const dir = dx < 0 ? 1 : -1;
        if (!block.sliding && Math.sign(wish.x) === dir && Math.abs(wish.x) > 0.4) tryPush(block, dir, 0);
        const nx = player.x + (dx >= 0 ? penX : -penX);
        if (!hitsAny(nx, player.z, player.r, walls)) player.x = nx;
      } else {
        const dir = dz < 0 ? 1 : -1;
        if (!block.sliding && Math.sign(wish.z) === dir && Math.abs(wish.z) > 0.4) tryPush(block, 0, dir);
        const nz = player.z + (dz >= 0 ? penZ : -penZ);
        if (!hitsAny(player.x, nz, player.r, walls)) player.z = nz;
      }
    }
  };

  const gateClear = () => {
    const block = world.blocks.find((item) => item.id === 'gate');
    if (!block) return true;
    return !(Math.abs(block.x) < 1.4 && Math.abs(block.z + 8) < 1.05);
  };

  const plateDown = () => {
    const block = world.blocks.find((item) => item.id === 'vault');
    if (!block) return false;
    return Math.hypot(block.x - world.plateX, block.z - world.plateZ) < 0.62;
  };

  const resetBursts = () => {
    for (const book of bursts) {
      book.active = false;
      book.mesh.visible = false;
    }
  };

  const restart = () => {
    won = false;
    hasKey = false;
    chestOpen = false;
    door = 0;
    doorGoing = false;
    hitstop = 0;
    trauma = 0;
    buffers.attack = 0;
    buffers.dodge = 0;
    buffers.spin = 0;
    resetPlayer(player);
    for (const enemy of enemies) resetEnemy(enemy);
    resetBlocks(world);
    resetBursts();
    ring.visible = false;
    focus.x = player.x;
    focus.z = player.z;
  };

  const addShake = (amount: number) => {
    trauma = Math.min(1, trauma + amount);
  };

  const sim = (dt: number, aim: { x: number; z: number } | null) => {
    slideBlocks(dt);
    const control = player.alive && !won;
    updatePlayer(player, dt, input.wish().x, input.wish().z, aim, buffers, staticSolids(), control);
    if (control) resolveBlocks();
    player.x = MathUtils.clamp(player.x, -11.15, 11.15);
    player.z = MathUtils.clamp(player.z, -31.35, 14.7);

    if (player.cue === 'swing') {
      audio.swing();
      spawn(slashes, player.x + player.facingX * 0.9, 0.95, player.z + player.facingZ * 0.9, 0.26, player.swing === 2 ? 1 : 0);
    } else if (player.cue === 'spin') {
      audio.spin();
      for (let i = 0; i < 3; i++) {
        const angle = (i / 3) * Math.PI * 2;
        spawn(slashes, player.x + Math.sin(angle) * 0.95, 0.95, player.z + Math.cos(angle) * 0.95, 0.32, i === 1 ? 1 : 0);
      }
    } else if (player.cue === 'dodge') {
      audio.dodge();
      spawn(dusts, player.x, 0.02, player.z, 0.3);
    }

    const sightBlockers = staticSolids().concat(blockBoxes());
    const movers = staticSolids().concat(blockBoxes());
    for (const enemy of enemies) {
      const see = lineClear(enemy.x, enemy.z, player.x, player.z, sightBlockers);
      updateEnemy(enemy, dt, player.x, player.z, movers, see);
    }

    if (player.attack) {
      for (const enemy of enemies) {
        if (!enemy.alive || player.hitIds.has(enemy.id)) continue;
        if (!coneHit(player.attack, enemy.x, enemy.z, enemy.r)) continue;
        player.hitIds.add(enemy.id);
        const dx = enemy.x - player.x;
        const dz = enemy.z - player.z;
        const dist = Math.hypot(dx, dz) || 1;
        const result = strikeEnemy(enemy, player.attack.damage, dx / dist, dz / dist);
        if (result === 'no') continue;
        spawn(impacts, (player.x + enemy.x) * 0.5, 0.9, (player.z + enemy.z) * 0.5, 0.22);
        audio.hit();
        const heavy = player.attack.damage > 1;
        hitstop = Math.max(hitstop, result === 'kill' ? TUNE.hitstopKill : heavy ? TUNE.hitstopHeavy : TUNE.hitstopLight);
        addShake(result === 'kill' ? TUNE.shakeKill : heavy ? TUNE.shakeHeavy : TUNE.shakeHit);
      }
    }

    for (const enemy of enemies) {
      if (!enemy.alive || !player.alive || enemy.touchCd > 0) continue;
      const dx = player.x - enemy.x;
      const dz = player.z - enemy.z;
      const dist = Math.hypot(dx, dz);
      if (dist > player.r + enemy.r) continue;
      const charging = enemy.state === 'charge';
      const body = enemy.kind === 'grunt' && enemy.state === 'tele';
      if (!charging && !body) continue;
      const dirX = dist > 0.001 ? dx / dist : enemy.facingX;
      const dirZ = dist > 0.001 ? dz / dist : enemy.facingZ;
      const damage = enemy.kind === 'boss' ? 2 : 1;
      if (hurtPlayer(player, damage, dirX, dirZ, enemy.kind === 'boss' ? 8 : 5.2)) {
        enemy.touchCd = 0.85;
        audio.hurt();
        hitstop = Math.max(hitstop, TUNE.hitstopHurt);
        addShake(TUNE.shakeHurt);
        if (!player.alive) {
          audio.die();
          spawn(smokes, player.x, 0.2, player.z, 0.45);
        }
      }
    }

    for (const enemy of enemies) {
      if (enemy.cue === 'impact') {
        const dx = player.x - enemy.x;
        const dz = player.z - enemy.z;
        const dist = Math.hypot(dx, dz);
        addShake(0.28);
        audio.hit();
        if (dist > 1.12 && dist < 3.55) {
          const dirX = dist > 0.001 ? dx / dist : 0;
          const dirZ = dist > 0.001 ? dz / dist : 1;
          if (hurtPlayer(player, 2, dirX, dirZ, 6.5)) {
            audio.hurt();
            hitstop = Math.max(hitstop, 0.09);
            addShake(TUNE.shakeSlam);
            if (!player.alive) {
              audio.die();
              spawn(smokes, player.x, 0.2, player.z, 0.45);
            }
          }
        }
      } else if (enemy.cue === 'die') {
        spawn(sparks, enemy.x, 1, enemy.z, 0.4);
        spawn(smokes, enemy.x, 0.3, enemy.z, 0.45);
        if (enemy.kind === 'boss') {
          won = true;
          audio.win();
          addShake(0.55);
          hitstop = Math.max(hitstop, 0.16);
        } else audio.die();
      } else if (enemy.cue === 'roar') audio.roar();
    }

    if (!chestOpen && plateDown()) {
      chestOpen = true;
      audio.key();
    }
    if (chestOpen && !hasKey && Math.hypot(player.x - 8.4, player.z + 17.45) < 1.2) {
      hasKey = true;
      audio.key();
    }
    if (hasKey && !doorGoing && Math.hypot(player.x, player.z + 20) < 2.1 && player.z > -20.5) {
      doorGoing = true;
      audio.door();
    }
    if (doorGoing && door < 1) {
      door = Math.min(1, door + dt / 0.55);
      if (door > 0.45) wakeBoss(boss);
    }
  };

  const aimPoint = (): { x: number; z: number } | null => {
    if (input.aimFresh <= 0) return null;
    const size = input.canvasSize();
    ndc.set((input.mx / size.w) * 2 - 1, -(input.my / size.h) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const dir = raycaster.ray.direction;
    if (Math.abs(dir.y) < 1e-4) return null;
    const t = -raycaster.ray.origin.y / dir.y;
    if (t < 0) return null;
    return {
      x: raycaster.ray.origin.x + dir.x * t,
      z: raycaster.ray.origin.z + dir.z * t,
    };
  };

  const place = (rig: SpriteRig, x: number, z: number, facingYaw: number, beetle: boolean, alert: boolean) => {
    rig.mesh.position.set(x, rig === world.key ? rig.mesh.position.y : 0, z);
    rig.yaw.value = lookYaw(x, z, camera.position.x, camera.position.z);
    if (beetle && alert) {
      rig.col.value = 2;
      rig.flip.value = 0;
    } else if (beetle || rig === player.rig) {
      const pose = facingPose(facingYaw, camera.position.x, camera.position.z, x, z, beetle);
      rig.col.value = pose.col;
      rig.flip.value = pose.flip;
    }
    decayFlash(rig, 0);
  };

  const sync = (dt: number) => {
    trauma = Math.max(0, trauma - dt * 1.65);
    const aimX = MathUtils.clamp(player.x + player.facingX * TUNE.lookAhead, -6.2, 6.2);
    const aimZ = MathUtils.clamp(player.z + player.facingZ * TUNE.lookAhead, -29.2, 12.4);
    const blend = 1 - Math.exp(-TUNE.camDamp * dt);
    focus.x += (aimX - focus.x) * blend;
    focus.z += (aimZ - focus.z) * blend;
    const s = trauma * trauma * shakeScale;
    const n = (seed: number) => Math.sin(elapsed * 43 + seed) * 0.55 + Math.sin(elapsed * 27 + seed * 1.6) * 0.45;
    const sx = n(1) * 0.34 * s;
    const sy = n(2) * 0.18 * s;
    const sz = n(3) * 0.3 * s;
    camera.position.set(focus.x + sx, TUNE.camHeight + sy, focus.z + TUNE.camBack + sz);
    camera.lookAt(focus.x + sx, TUNE.camPitchLook + sy, focus.z + sz);

    sun.position.set(focus.x + 7.5, 16, focus.z + 5);
    sun.target.position.set(focus.x, 0, focus.z);
    const span = 12;
    Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span });
    sun.shadow.camera.updateProjectionMatrix();

    const pyaw = Math.atan2(player.facingX, player.facingZ);
    place(player.rig, player.x, player.z, pyaw, false, false);
    if (!player.alive) {
      player.rig.scaleY.value = Math.max(0.34, 1 - player.stateT * 1.7);
      player.rig.scaleX.value = 1.05;
      player.rig.mesh.visible = true;
    } else if (player.state === 'dodge') {
      player.rig.scaleX.value = 1.16;
      player.rig.scaleY.value = 0.7;
      player.rig.mesh.visible = true;
    } else {
      player.rig.scaleX.value = 1;
      player.rig.scaleY.value = 1;
      player.rig.mesh.visible = player.iframes <= 0 || Math.floor(elapsed * 22) % 2 === 0;
    }
    decayFlash(player.rig, dt);

    for (const enemy of enemies) {
      const yaw = Math.atan2(enemy.facingX, enemy.facingZ);
      enemy.rig.mesh.position.set(enemy.x, 0, enemy.z);
      enemy.rig.yaw.value = lookYaw(enemy.x, enemy.z, camera.position.x, camera.position.z);
      if (enemy.state === 'tele') {
        enemy.rig.col.value = 2;
        enemy.rig.flip.value = 0;
      } else {
        const pose = facingPose(yaw, camera.position.x, camera.position.z, enemy.x, enemy.z, true);
        enemy.rig.col.value = pose.col;
        enemy.rig.flip.value = pose.flip;
      }
      if (!enemy.alive) {
        enemy.rig.scaleY.value = Math.max(0.22, 1 - enemy.stateT * 1.5);
        enemy.rig.mesh.visible = enemy.stateT < 0.9;
      } else {
        enemy.rig.scaleX.value = 1;
        enemy.rig.scaleY.value = 1;
        enemy.rig.mesh.visible = true;
      }
      decayFlash(enemy.rig, dt);
    }

    for (const rig of world.props) {
      rig.yaw.value = lookYaw(rig.mesh.position.x, rig.mesh.position.z, camera.position.x, camera.position.z);
    }
    world.chestClosed.mesh.visible = !chestOpen;
    world.chestOpen.mesh.visible = chestOpen;
    world.key.mesh.visible = chestOpen && !hasKey;
    world.key.mesh.position.y = 0.85 + Math.sin(elapsed * 3) * 0.12;

    for (const panel of world.doors) {
      if (panel.dir === 0) panel.mesh.visible = door < 0.92;
      else panel.mesh.position.x = panel.baseX + panel.dir * door * 1.9;
    }
    const plateMat = world.plate.material as unknown as { emissiveIntensity: number };
    plateMat.emissiveIntensity = plateDown() ? 1.7 : 0.45 + Math.sin(elapsed * 3) * 0.18;

    const showRing = boss.alive && ((boss.state === 'tele' && boss.teleKind === 'slam') || boss.state === 'slam');
    ring.visible = showRing;
    if (showRing) {
      const k = boss.state === 'slam' ? 1 : Math.min(1, boss.stateT / Math.max(0.001, boss.teleDur));
      const radius = 0.45 + k * 3.1;
      ring.scale.setScalar(radius);
      ring.position.set(boss.x, 0.08, boss.z);
    }

    updateFlipbooks([...flames, ...bursts], dt, camera.position.x, camera.position.z);

    const gruntsAlive = enemies.some((enemy) => enemy.kind === 'grunt' && enemy.alive);
    let objective = 'North hall.';
    if (!started) objective = 'Press any key.';
    else if (!player.alive) objective = 'Fallen.';
    else if (won) objective = 'The yard is quiet.';
    else if (door > 0.45 && boss.alive) objective = 'Dodge the lunge. The slam is safe up close.';
    else if (hasKey) objective = 'The north door takes the iron key.';
    else if (chestOpen) objective = 'Take the iron key.';
    else if (gateClear()) objective = 'East corridor. Push the crate onto the gold plate.';
    else if (gruntsAlive) objective = 'Sword the beetles, then push the gate crate north.';
    else objective = 'Push the gate crate north.';
    hud.hp(player.hp, player.maxHp);
    hud.boss(boss.hp, boss.maxHp, started && door > 0.4 && (boss.alive || boss.stateT < 1.2));
    hud.key(hasKey);
    hud.objective(objective);
    if (!player.alive) hud.banner('Fallen. Press R to restart.', true);
    else if (won) hud.banner('The beetle falls. Press R to walk the yard again.', true);
    else hud.banner('', false);
  };

  const frame = (time: number) => {
    const real = Math.min(0.05, (time - elapsedMs) / 1000);
    elapsedMs = time;
    elapsed += real;
    input.aimFresh = Math.max(0, input.aimFresh - real);
    const edges = input.edges();
    if (edges.grade) cycleGrade();
    if (edges.shake) {
      shakeScale = shakeScale > 0.5 ? 0.15 : 1;
    }
    if (!started) {
      if (edges.start && !edges.grade && !edges.shake) start();
      sync(real);
      pipeline.render();
      input.endFrame();
      return;
    }
    if (edges.restart) restart();
    if (player.alive && !won) {
      if (edges.attack) buffers.attack = TUNE.buffer;
      if (edges.dodge) buffers.dodge = TUNE.buffer;
      if (edges.spin) buffers.spin = TUNE.buffer;
    }
    if (hitstop > 0) {
      hitstop = Math.max(0, hitstop - real);
    } else {
      acc += real;
      const aim = aimPoint();
      let steps = 0;
      while (acc >= TUNE.step && steps < 5) {
        sim(TUNE.step, aim);
        acc -= TUNE.step;
        steps += 1;
      }
    }
    sync(real);
    pipeline.render();
    input.endFrame();
  };

  let elapsedMs = performance.now();
  const start = () => {
    if (started) return;
    started = true;
    audio.unlock();
    audio.startDrone();
    hud.title(false);
    input.clearHeld();
  };
  const cycleGrade = () => {
    grade = GRADES[(GRADES.indexOf(grade) + 1) % GRADES.length];
    apply(grade);
    hud.grade(GRADE_LABEL[grade]);
  };

  hud.ready('press any key');
  hud.grade(GRADE_LABEL[grade]);
  hud.title(true);
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });
  renderer.setAnimationLoop(frame);

  if (import.meta.env.DEV) {
    Object.assign(window, {
      __pk: {
        snap: () => ({
          x: player.x,
          z: player.z,
          hp: player.hp,
          state: player.state,
          alive: player.alive,
          enemies: enemies.map((e) => ({
            kind: e.kind,
            x: e.x,
            z: e.z,
            hp: e.hp,
            state: e.state,
            teleKind: e.teleKind,
            alive: e.alive,
          })),
          blocks: world.blocks.map((b) => ({ id: b.id, x: b.x, z: b.z })),
          hasKey,
          chestOpen,
          door,
          won,
          grade,
        }),
      },
    });
  }

  return { start, restart, cycleGrade, backend };
}
