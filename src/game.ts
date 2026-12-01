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
  Vector3,
  WebGPURenderer,
} from 'three/webgpu';
import { loadBank } from './assets';
import { AudioBus } from './audio';
import { createBillboard, decayFlash, facingPose, lookYaw, type SpriteRig } from './billboard';
import { hitsAny, lineClear, type AABB } from './collision';
import { hasAnyStatus, strikeEnemy, updateEnemy, wakeBoss, type Enemy } from './enemy';
import type { Hud, SanctuaryOption } from './hud';
import { Input } from './input';
import {
  buyUpgrade,
  loadMeta,
  loadOpts,
  recordRunResult,
  saveOpts,
  type AccessibilityOpts,
  type MetaState,
  type MetaUpgradeKey,
} from './meta';
import { ParticleSystem, type QualityTier } from './particles';
import {
  coneHit,
  createPlayer,
  hurtPlayer,
  refreshPlayerRoom,
  resetPlayerForRun,
  updatePlayer,
  type Buffers,
} from './player';
import { createPost, GRADE_LABEL, QUALITY_LABEL, type Grade } from './post';
import { ProjectileManager } from './projectiles';
import { computeBuildStats, rollRelicOffers, type BuildStats, type RelicDef, type RelicId } from './relics';
import { getDailySeed, makeRandomSeed, SeededRng } from './rng';
import {
  buildRoom,
  disposeRoom,
  makeBlueprint,
  TOTAL_ROOMS,
  type BuiltRoom,
  type PushBlock,
  type RoomKind,
} from './rooms';
import { TUNE, WEAPONS } from './tune';
import { createPool, createRing, spawn, updateFlipbooks } from './vfx';

const GRADES: Grade[] = ['hd2d', 'pixel', 'crt', 'clean'];
const QUALITIES: QualityTier[] = ['low', 'medium', 'high', 'ultra'];

export type Game = {
  startRun: (seed?: string) => void;
  startDaily: () => void;
  restart: () => void;
  cycleGrade: () => void;
  cycleQuality: () => void;
  buyMetaUpgrade: (key: MetaUpgradeKey) => void;
  toggleOption: (key: keyof Pick<AccessibilityOpts, 'softShake' | 'assistMode' | 'highContrastTelegraphs' | 'muted'>) => void;
  pickModal: (idx: number) => void;
  backend: 'WebGPU' | 'WebGL2';
};

export async function createGame(hud: Hud): Promise<Game> {
  const params = new URLSearchParams(location.search);
  const forceGl = params.get('gl') === '1';
  const renderer = new WebGPURenderer({ antialias: false, forceWebGL: forceGl });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  document.body.appendChild(renderer.domElement);
  await renderer.init();

  const isWebGPU = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend === true;
  const backend: 'WebGPU' | 'WebGL2' = isWebGPU ? 'WebGPU' : 'WebGL2';
  console.info(`[pixel-knight-neon] renderer=${backend} particles=${isWebGPU ? 'WebGPU-Compute' : 'WebGL2-Instanced'}`);

  const meta: MetaState = loadMeta();
  const opts: AccessibilityOpts = loadOpts();

  const scene = new Scene();
  scene.background = new Color(0x1b2738);
  scene.fog = new Fog(0x1f2d42, 22, 58);

  const camera = new PerspectiveCamera(TUNE.camFov, window.innerWidth / window.innerHeight, 0.1, 160);
  camera.position.set(0, TUNE.camHeight, 10 + TUNE.camBack);

  const hemi = new HemisphereLight(0x9fc2f0, 0x3b2f24, 1.35);
  scene.add(hemi);

  const sun = new DirectionalLight(0xffe4b5, 2.9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.035;
  sun.shadow.camera.near = 0.5;
  sun.shadow.camera.far = 48;
  scene.add(sun);
  scene.add(sun.target);

  // Classic HD-2D cool front-fill light near the hero so normal-mapped sprites always read crisply
  const heroFill = new PointLight(0x9ec4ff, 2.4, 8.5, 1.6);
  scene.add(heroFill);

  const bank = await loadBank();

  const particles = new ParticleSystem(renderer, scene, isWebGPU);
  particles.setQuality(opts.quality);
  hud.backend(`${backend} · ${particles.isCompute ? 'Compute' : 'Instanced'}`);

  const projectiles = new ProjectileManager(scene);

  // VFX flipbook pools
  const slashes = createPool(bank.slash, 4, 1.75, 1.45, 8, 'center', 1.65);
  const dusts = createPool(bank.dust, 4, 1.15, 0.9, 8, 'feet', 1.15);
  const impacts = createPool(bank.impact, 4, 1.05, 1.05, 8, 'center', 1.8);
  const sparks = createPool(bank.spark, 4, 1.35, 1.35, 6, 'center', 1.9);
  const smokes = createPool(bank.smoke, 4, 1.35, 1.15, 6, 'feet', 1.1);
  const bolts = createPool(bank.bolt, 4, 1.4, 1.6, 6, 'center', 2.2);
  const ices = createPool(bank.ice, 4, 1.45, 1.45, 6, 'center', 2.0);
  const heals = createPool(bank.heal, 4, 1.35, 1.35, 4, 'feet', 1.9);
  const bursts = [...slashes, ...dusts, ...impacts, ...sparks, ...smokes, ...bolts, ...ices, ...heals];
  for (const b of bursts) scene.add(b.mesh);

  const bossRing = createRing();
  scene.add(bossRing.mesh);

  let ownedRelics: RelicId[] = [];
  let buildStats: BuildStats = computeBuildStats(ownedRelics, meta);

  const playerRig = createBillboard(bank.knight, bank.knightCols, bank.knightRows, 1.12, 1.7, {
    roughness: 0.62,
    metalness: 0.24,
  });
  scene.add(playerRig.mesh);
  const player = createPlayer(playerRig, buildStats);

  const input = new Input();
  input.attach(renderer.domElement);
  const audio = new AudioBus();
  audio.setMuted(opts.muted);

  const raycaster = new Raycaster();
  const ndc = new Vector2();
  const projVec = new Vector3();

  const post = createPost(renderer, scene, camera);
  let grade: Grade = 'hd2d';
  let quality: QualityTier = opts.quality;

  // Run state
  let currentSeed = getDailySeed();
  let isDailyRun = true;
  let rng = new SeededRng(currentSeed);
  let room: BuiltRoom | null = null;
  let started = false;
  let runOver = false;
  let won = false;
  let roomCleared = false;
  let roomRewardClaimed = false;
  let roomTookDamage = false;
  let doorSlide = 0;
  let roomsClearedCount = 0;
  let killsCount = 0;
  let killHealCounter = 0;
  let score = 0;
  let runShards = 0;
  let combo = 0;
  let maxCombo = 0;
  let comboTimer = 0;
  let runElapsed = 0;
  let lavaBurnCd = 0;
  let hitstop = 0;
  let slowmoT = 0;
  let trauma = 0;
  let acc = 0;
  let elapsed = 0;

  // Modal state (Relic or Sanctuary choice)
  let modalMode: 'none' | 'relic' | 'sanctuary' = 'none';
  let relicOffers: RelicDef[] = [];
  let sanctuaryOptions: SanctuaryOption[] = [];
  let modalSelected = 0;

  const focus = { x: 0, z: 6 };
  const buffers: Buffers = { attack: 0, dodge: 0, spin: 0, javelin: 0 };

  const projectToScreen = (x: number, y: number, z: number): { x: number; y: number; visible: boolean } => {
    projVec.set(x, y, z).project(camera);
    const w = window.innerWidth;
    const h = window.innerHeight;
    return {
      x: (projVec.x * 0.5 + 0.5) * w,
      y: (-projVec.y * 0.5 + 0.5) * h,
      visible: projVec.z < 1 && projVec.x >= -1.15 && projVec.x <= 1.15 && projVec.y >= -1.15 && projVec.y <= 1.15,
    };
  };

  const floatAt = (x: number, y: number, z: number, text: string, cls = 'dmg') => {
    const p = projectToScreen(x, y, z);
    if (p.visible) hud.spawnFloatText(p.x, p.y, text, cls);
  };

  const comboMult = (): number => Math.min(TUNE.maxComboMult, 1 + Math.floor(combo / 3) * 0.5);

  const addComboHit = (basePoints: number) => {
    combo += 1;
    if (combo > maxCombo) maxCombo = combo;
    comboTimer = TUNE.comboDecay;
    score += Math.round(basePoints * comboMult() * buildStats.scoreMult);
  };

  const addShake = (amount: number) => {
    trauma = Math.min(1, trauma + amount);
  };

  const applyQuality = (q: QualityTier) => {
    quality = q;
    opts.quality = q;
    saveOpts(opts);
    particles.setQuality(q);
    post.apply(grade, q);
    hud.quality(QUALITY_LABEL[q]);
    const mapSize = q === 'low' || q === 'medium' ? 1024 : 2048;
    if (sun.shadow.mapSize.x !== mapSize) {
      sun.shadow.mapSize.set(mapSize, mapSize);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
    renderer.setPixelRatio(q === 'low' ? 1 : Math.min(window.devicePixelRatio, 2));
  };

  const resetBursts = () => {
    for (const b of bursts) {
      b.active = false;
      b.mesh.visible = false;
    }
    particles.clearBursts();
    projectiles.clear();
    bossRing.mesh.visible = false;
  };

  const loadRoom = (index: number, kind: RoomKind) => {
    disposeRoom(scene, room);
    resetBursts();

    const bp = makeBlueprint(index, kind, rng);
    room = buildRoom(scene, bank, bp, rng, quality);

    // Apply room atmosphere & lighting
    scene.background = new Color(room.bgHex);
    scene.fog = new Fog(room.fogHex, 20, 56);
    sun.color.setHex(room.sunHex);
    sun.intensity = room.sunIntensity;
    hemi.color.setHex(room.hemiSky);
    hemi.groundColor.setHex(room.hemiGround);

    particles.setRoom(
      room.bounds,
      room.torches.map((t) => ({ x: t.x, y: 1.3, z: t.z, kind: 'ember' as const })),
      room.emberHex,
    );

    refreshPlayerRoom(player, buildStats, room.spawnX, room.spawnZ);
    focus.x = player.x;
    focus.z = player.z;

    roomCleared = kind === 'sanctuary';
    roomRewardClaimed = false;
    roomTookDamage = false;
    doorSlide = kind === 'sanctuary' ? 1 : 0;
    lavaBurnCd = 0;

    if (kind === 'boss') {
      const boss = room.enemies.find((e) => e.kind === 'boss');
      if (boss) wakeBoss(boss);
    }

    hud.room(index, TOTAL_ROOMS, bp.title, currentSeed, isDailyRun);
    hud.flashRoomBanner(`ROOM ${index + 1}/${TOTAL_ROOMS} · ${bp.title}`, kind === 'boss' ? 'Defeat the Sovereign!' : room.blueprint.reward === 'heal' ? 'Rest at the Campfire or visit the Altar' : 'Clear the chamber to unlock the gates');
  };

  const openRelicModal = () => {
    relicOffers = rollRelicOffers(rng, ownedRelics, 3);
    if (relicOffers.length === 0) {
      roomRewardClaimed = true;
      return;
    }
    modalMode = 'relic';
    modalSelected = 0;
    hud.showRelicOffer(relicOffers, ownedRelics, 0);
  };

  const openSanctuaryModal = () => {
    sanctuaryOptions = [
      {
        id: 'heal',
        title: 'Ember Hearth',
        badge: 'REST · VITALITY',
        icon: 'icons/chalice.png',
        desc: 'Restore +3 HP, gain +1 Max HP for this run, and refill Aegis Shield.',
      },
      {
        id: 'relic',
        title: 'Runic Altar',
        badge: 'FORGE · RELIC',
        icon: 'icons/storm.png',
        desc: 'Commune with the shrine to choose 1 of 3 Relics.',
      },
    ];
    modalMode = 'sanctuary';
    modalSelected = 0;
    hud.showSanctuaryOffer(sanctuaryOptions, 0);
  };

  const pickModal = (idx: number) => {
    if (modalMode === 'relic') {
      const chosen = relicOffers[idx];
      if (!chosen) return;
      ownedRelics = [...ownedRelics, chosen.id];
      buildStats = computeBuildStats(ownedRelics, meta);
      player.maxShield = buildStats.roomShields;
      player.shield = Math.max(player.shield, buildStats.roomShields);
      modalMode = 'none';
      roomRewardClaimed = true;
      hud.hideModal();
      hud.relics(ownedRelics);
      audio.relic();
      particles.emitBurst(player.x, 1.1, player.z, 26, 'loot', 0xffd255, 4.5);
      floatAt(player.x, 1.9, player.z, `+ ${chosen.name}`, 'relic');
    } else if (modalMode === 'sanctuary') {
      const opt = sanctuaryOptions[idx];
      if (!opt) return;
      modalMode = 'none';
      hud.hideModal();
      if (opt.id === 'heal') {
        roomRewardClaimed = true;
        player.maxHp += 1;
        player.hp = Math.min(player.maxHp, player.hp + 3);
        player.shield = player.maxShield;
        audio.heal();
        spawn(heals, player.x, 0.1, player.z, 0.45);
        particles.emitBurst(player.x, 0.8, player.z, 22, 'heal', 0x55ffaa, 3.6);
        floatAt(player.x, 1.8, player.z, '+3 HP · +1 MAX HP', 'heal');
      } else {
        openRelicModal();
      }
    }
  };

  const finishRun = (didWin: boolean) => {
    if (runOver) return;
    runOver = true;
    won = didWin;
    if (didWin) {
      roomsClearedCount = TOTAL_ROOMS;
      const winBonus = Math.round(1200 * buildStats.scoreMult);
      const shardBonus = Math.round(45 * buildStats.scoreMult);
      score += winBonus;
      runShards += shardBonus;
      audio.win();
      particles.emitBurst(player.x, 1.2, player.z, 48, 'loot', 0xffd255, 5.5);
    } else {
      audio.die();
      spawn(smokes, player.x, 0.2, player.z, 0.45);
    }
    recordRunResult(meta, score, runShards, maxCombo, didWin, isDailyRun ? currentSeed : null);
    hud.refreshMeta(meta, opts);
    hud.showRecap({
      won: didWin,
      seed: currentSeed,
      isDaily: isDailyRun,
      score,
      bestScore: meta.bestScore,
      dailyBest: isDailyRun ? (meta.dailyBest[currentSeed] ?? score) : null,
      roomsCleared: roomsClearedCount,
      totalRooms: TOTAL_ROOMS,
      kills: killsCount,
      maxCombo,
      elapsedSec: runElapsed,
      shardsEarned: runShards,
      relics: ownedRelics,
    }, meta);
  };

  const startRun = (customSeed?: string) => {
    const clean = (customSeed ?? currentSeed).trim().toUpperCase() || getDailySeed();
    currentSeed = clean;
    isDailyRun = clean === getDailySeed();
    rng = new SeededRng(currentSeed);

    ownedRelics = [];
    buildStats = computeBuildStats(ownedRelics, meta);
    resetPlayerForRun(player, buildStats);
    hud.relics(ownedRelics);

    started = true;
    runOver = false;
    won = false;
    modalMode = 'none';
    roomsClearedCount = 0;
    killsCount = 0;
    killHealCounter = 0;
    score = 0;
    runShards = 0;
    combo = 0;
    maxCombo = 0;
    comboTimer = 0;
    runElapsed = 0;
    hitstop = 0;
    slowmoT = 0;
    trauma = 0;
    buffers.attack = 0;
    buffers.dodge = 0;
    buffers.spin = 0;
    buffers.javelin = 0;

    audio.unlock();
    audio.startDrone();
    hud.title(false, currentSeed, meta, opts);
    hud.hideModal();
    hud.hideRecap();
    input.clearHeld();

    loadRoom(0, 'courtyard');
  };

  const startDaily = () => startRun(getDailySeed());
  const restart = () => startRun(currentSeed);

  const activeSolids = (): AABB[] => {
    if (!room) return [];
    const list = room.solids.slice();
    if (!roomCleared || !roomRewardClaimed) {
      for (const ex of room.exits) list.push(ex.solid);
    }
    return list;
  };

  const blockBoxes = (skip?: PushBlock): AABB[] => {
    if (!room) return [];
    return room.blocks.filter((b) => b !== skip).map((b) => ({
      minX: b.x - b.half,
      maxX: b.x + b.half,
      minZ: b.z - b.half,
      maxZ: b.z + b.half,
    }));
  };

  const plateDown = (): boolean => {
    if (!room || !room.plate) return false;
    const b = room.blocks[0];
    if (!b) return false;
    return Math.hypot(b.x - room.plateX, b.z - room.plateZ) < 0.72;
  };

  const slideBlocks = (dt: number) => {
    if (!room) return;
    for (const block of room.blocks) {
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

  const tryPush = (block: PushBlock, dirX: number, dirZ: number): boolean => {
    if (block.sliding || !room) return false;
    if (dirX <= 0 || dirZ !== 0 || block.x >= room.plateX - 0.1) return false;
    const step = Math.min(TUNE.pushStep, room.plateX - block.x);
    const nx = block.x + dirX * step;
    const nz = block.z;
    const walls = activeSolids().concat(blockBoxes(block));
    if (hitsAny(nx, nz, block.half - 0.04, walls)) return false;
    block.sliding = true;
    block.slide = 0;
    block.fromX = block.x;
    block.fromZ = block.z;
    block.toX = nx;
    block.toZ = nz;
    audio.push();
    spawn(dusts, nx, 0.04, nz, 0.28);
    return true;
  };

  const resolveBlocks = () => {
    if (!room || room.blocks.length === 0) return;
    const wish = input.wish();
    const walls = activeSolids();
    for (const block of room.blocks) {
      const dx = player.x - block.x;
      const dz = player.z - block.z;
      const penX = player.r + block.half - Math.abs(dx);
      const penZ = player.r + block.half - Math.abs(dz);
      if (penX <= 0 || penZ <= 0) continue;
      if (penX < penZ) {
        const dir = dx < 0 ? 1 : -1;
        if (!block.sliding && Math.sign(wish.x) === dir && Math.abs(wish.x) > 0.35) tryPush(block, dir, 0);
        const nx = player.x + (dx >= 0 ? penX : -penX);
        if (!hitsAny(nx, player.z, player.r, walls)) player.x = nx;
      } else {
        const nz = player.z + (dz >= 0 ? penZ : -penZ);
        if (!hitsAny(player.x, nz, player.r, walls)) player.z = nz;
      }
    }
  };

  /** Apply damage + elemental relic procs + Thermal Shock synergy + scoring to an enemy. */
  const damageEnemy = (
    enemy: Enemy,
    baseDamage: number,
    dirX: number,
    dirZ: number,
    optsHit: {
      knockMult?: number;
      source: 'melee' | 'spin' | 'javelin' | 'deflect' | 'ember' | 'shatter' | 'lightning' | 'lava';
      isDashStrike?: boolean;
    },
  ) => {
    if (!enemy.alive || !room) return;

    // Elemental status application BEFORE crit evaluation
    const wasChilled = enemy.chillT > 0;
    let triggerThermal = false;

    if (optsHit.source === 'melee' || optsHit.source === 'ember') {
      if (buildStats.hasBurn || optsHit.source === 'ember') {
        enemy.burnT = 3.3;
        if (wasChilled && buildStats.hasThermalShock) triggerThermal = true;
      }
    }
    if (optsHit.source === 'javelin' || optsHit.source === 'spin') {
      if (buildStats.hasChill) {
        enemy.chillT = 4.2;
        spawn(ices, enemy.x, 0.8, enemy.z, 0.28);
        particles.emitBurst(enemy.x, 0.8, enemy.z, 10, 'ice', 0x6ce2ff, 3.2);
      }
    }
    if (optsHit.source === 'lightning') {
      enemy.shockT = 2.8;
      if (wasChilled && buildStats.hasThermalShock) triggerThermal = true;
    }

    // Critical calculation (base crit + guaranteed Phantom Cloak crit + Executioner's Fang status crit!)
    const statused = hasAnyStatus(enemy);
    const critRoll = player.guaranteedCrit
      || optsHit.source === 'deflect'
      || (statused && buildStats.statusCritMult > 1)
      || Math.random() < buildStats.baseCritChance;

    let dmg = baseDamage;
    if (critRoll && optsHit.source !== 'lava' && optsHit.source !== 'shatter') {
      const mult = statused && buildStats.statusCritMult > 1 ? buildStats.statusCritMult : 1.5;
      dmg = Math.max(baseDamage + 1, Math.round(baseDamage * mult));
      player.guaranteedCrit = false;
    }

    const res = strikeEnemy(enemy, dmg, dirX, dirZ, optsHit.knockMult ?? 1);
    if (res === 'no') return;

    // Ricochet Rune: melee hits cool down Runic Javelin 45% faster!
    if (optsHit.source === 'melee' && buildStats.hasRicochet) {
      player.javelinCd = Math.max(0, player.javelinCd - 0.52);
    }

    // Visual & audio impact feedback
    const midX = (player.x + enemy.x) * 0.5;
    const midZ = (player.z + enemy.z) * 0.5;
    spawn(impacts, midX, 0.9, midZ, 0.22, 0, critRoll ? 0xffe466 : undefined, critRoll ? 1.25 : 1);
    particles.emitBurst(
      enemy.x,
      0.9,
      enemy.z,
      critRoll ? 18 : 10,
      'spark',
      critRoll ? 0xffe066 : optsHit.source === 'javelin' ? 0x6be5ff : 0xff9e44,
      critRoll ? 5.6 : 4.0,
    );
    floatAt(enemy.x, 1.5, enemy.z, critRoll ? `${dmg}!` : `${dmg}`, critRoll ? 'crit' : 'dmg');

    if (critRoll) {
      audio.crit();
      hitstop = Math.max(hitstop, TUNE.hitstopCrit);
      slowmoT = Math.max(slowmoT, 0.14);
      addShake(TUNE.shakeCrit);
    } else {
      audio.hit();
      hitstop = Math.max(hitstop, dmg >= 2 ? TUNE.hitstopHeavy : TUNE.hitstopLight);
      addShake(dmg >= 2 ? TUNE.shakeHeavy : TUNE.shakeHit);
    }

    addComboHit(optsHit.source === 'deflect' ? 140 : critRoll ? 90 : 50);

    // Storm Coil: every 3rd melee hit or Dash-Strike chains lightning to 2 nearby foes!
    if (optsHit.source === 'melee' && buildStats.hasChainLightning) {
      player.hitCounter += 1;
      if (player.hitCounter % 3 === 0 || optsHit.isDashStrike) {
        audio.bolt();
        spawn(bolts, enemy.x, 0.9, enemy.z, 0.28);
        enemy.shockT = 2.8;
        if (wasChilled && buildStats.hasThermalShock) triggerThermal = true;
        const nearby = room.enemies
          .filter((other) => other.alive && other.id !== enemy.id && Math.hypot(other.x - enemy.x, other.z - enemy.z) < 5.5)
          .slice(0, 2);
        for (const other of nearby) {
          spawn(bolts, other.x, 0.9, other.z, 0.3);
          particles.emitBurst(other.x, 0.9, other.z, 10, 'spark', 0x7ceeff, 4.2);
          damageEnemy(other, 2, 0, 0, { knockMult: 0.3, source: 'lightning' });
        }
      }
    }

    // Thermal Shock Synergy: Shatter Nova AoE!
    if (triggerThermal) {
      enemy.chillT = 0;
      audio.shatter();
      spawn(ices, enemy.x, 0.9, enemy.z, 0.38, 0, 0x80f4ff, 1.6);
      particles.emitBurst(enemy.x, 0.9, enemy.z, 26, 'ice', 0x84f2ff, 6.2);
      floatAt(enemy.x, 2.0, enemy.z, 'SHATTER +4!', 'synergy');
      addShake(0.36);
      for (const other of room.enemies) {
        if (!other.alive) continue;
        if (Math.hypot(other.x - enemy.x, other.z - enemy.z) < 3.8) {
          strikeEnemy(other, 4, (other.x - enemy.x) * 0.4, (other.z - enemy.z) * 0.4, 0.8);
          if (!other.alive) handleEnemyDeath(other);
        }
      }
    }

    if (res === 'kill') {
      handleEnemyDeath(enemy);
    }
  };

  const handleEnemyDeath = (enemy: Enemy) => {
    killsCount += 1;
    killHealCounter += 1;
    const baseScore = enemy.kind === 'boss' ? 1000 : enemy.isElite ? 450 : enemy.kind === 'golem' ? 280 : 150;
    const shardGain = Math.round((enemy.kind === 'boss' ? 35 : enemy.isElite ? 18 : enemy.kind === 'golem' ? 9 : 5) * buildStats.scoreMult);
    score += Math.round(baseScore * comboMult() * buildStats.scoreMult);
    runShards += shardGain;

    spawn(sparks, enemy.x, 1.0, enemy.z, 0.38);
    spawn(smokes, enemy.x, 0.3, enemy.z, 0.44);
    particles.emitBurst(enemy.x, 0.9, enemy.z, enemy.kind === 'boss' ? 42 : 22, 'loot', 0xffcc44, 5.2);
    hitstop = Math.max(hitstop, TUNE.hitstopKill);
    slowmoT = Math.max(slowmoT, enemy.kind === 'boss' ? 0.35 : 0.14);
    addShake(enemy.kind === 'boss' ? 0.55 : TUNE.shakeKill);

    if (buildStats.hasVampiric && killHealCounter >= 5) {
      killHealCounter = 0;
      if (player.hp < player.maxHp) {
        player.hp = Math.min(player.maxHp, player.hp + 1);
        audio.heal();
        spawn(heals, player.x, 0.1, player.z, 0.36);
        floatAt(player.x, 1.7, player.z, '+1 HP', 'heal');
      }
    }

    if (enemy.kind === 'boss') {
      finishRun(true);
    } else {
      audio.die();
    }
  };

  const applyPlayerHurt = (amount: number, dirX: number, dirZ: number, knock: number) => {
    const outcome = hurtPlayer(player, amount, dirX, dirZ, knock, opts.assistMode);
    if (outcome === 'perfect') {
      audio.perfectDodge();
      slowmoT = Math.max(slowmoT, 0.22);
      particles.emitBurst(player.x, 0.8, player.z, 18, 'spark', 0x66f2ff, 4.8);
      floatAt(player.x, 1.7, player.z, 'PERFECT DODGE!', 'synergy');
      addComboHit(120);
      if (buildStats.hasPhantomCloak) {
        player.hasteT = 2.0;
        player.guaranteedCrit = true;
      }
      return true;
    }
    if (outcome === 'shield') {
      audio.shieldBlock();
      particles.emitBurst(player.x, 0.9, player.z, 16, 'ice', 0x62d8ff, 4.4);
      floatAt(player.x, 1.7, player.z, 'AEGIS BLOCK!', 'heal');
      addShake(0.22);
      return true;
    }
    if (outcome === 'hit') {
      roomTookDamage = true;
      combo = 0;
      comboTimer = 0;
      audio.hurt();
      hitstop = Math.max(hitstop, TUNE.hitstopHurt);
      addShake(TUNE.shakeHurt);
      floatAt(player.x, 1.6, player.z, `-${amount}`, 'hurt');
      if (!player.alive) finishRun(false);
      return true;
    }
    return false;
  };

  const sim = (dt: number, aim: { x: number; z: number } | null) => {
    if (!room) return;
    runElapsed += dt;
    if (combo > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) {
        combo = 0;
        comboTimer = 0;
      }
    }
    lavaBurnCd = Math.max(0, lavaBurnCd - dt);

    slideBlocks(dt);
    const control = player.alive && !runOver && modalMode === 'none';
    const solids = activeSolids();
    const wish = input.wish();
    updatePlayer(player, dt, wish.x, wish.z, aim, buffers, solids, control, buildStats);
    if (control) resolveBlocks();

    player.x = MathUtils.clamp(player.x, room.bounds.minX, room.bounds.maxX);
    player.z = MathUtils.clamp(player.z, room.bounds.minZ, room.bounds.maxZ);

    // Lava hazard check (dash roll crosses lava safely!)
    if (control && player.state !== 'dodge' && lavaBurnCd <= 0 && hitsAny(player.x, player.z, player.r * 0.6, room.lavaZones)) {
      lavaBurnCd = 0.85;
      applyPlayerHurt(1, -player.facingX, -player.facingZ, 4.5);
      particles.emitBurst(player.x, 0.4, player.z, 12, 'ember', 0xff5a18, 3.8);
    }

    // Player action cues
    if (player.cue === 'swing' || player.cue === 'heavy') {
      audio.swing(player.cue === 'heavy');
      const reach = player.weapon === 'halberd' ? 1.35 : 0.95;
      const sc = player.weapon === 'halberd' ? 1.35 : player.swing === 3 ? 1.2 : 1.0;
      spawn(slashes, player.x + player.facingX * reach, 0.95, player.z + player.facingZ * reach, 0.25, player.swing === 2 ? 1 : 0, player.weapon === 'halberd' ? 0x9ceeff : 0xffe4b8, sc);
    } else if (player.cue === 'spin') {
      audio.spin();
      for (let i = 0; i < 3; i++) {
        const angle = (i / 3) * Math.PI * 2;
        spawn(slashes, player.x + Math.sin(angle) * 1.05, 0.95, player.z + Math.cos(angle) * 1.05, 0.3, i === 1 ? 1 : 0, 0xffd088, 1.15);
      }
      if (buildStats.hasWhirlwindBolts) {
        for (let i = 0; i < 4; i++) {
          const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
          projectiles.spawn({
            owner: 'player',
            kind: 'ember',
            x: player.x + Math.sin(ang) * 0.6,
            z: player.z + Math.cos(ang) * 0.6,
            dirX: Math.sin(ang),
            dirZ: Math.cos(ang),
            speed: 11.5,
            damage: 2,
            life: 0.95,
          });
        }
      }
    } else if (player.cue === 'dodge') {
      audio.dodge();
      spawn(dusts, player.x, 0.04, player.z, 0.28);
      particles.emitBurst(player.x, 0.2, player.z, 8, 'dust', 0xd8c8a8, 2.5);
    } else if (player.cue === 'javelin') {
      audio.javelin();
      projectiles.spawn({
        owner: 'player',
        kind: 'javelin',
        x: player.x + player.facingX * 0.55,
        z: player.z + player.facingZ * 0.55,
        dirX: player.facingX,
        dirZ: player.facingZ,
        speed: TUNE.javelinSpeed,
        damage: TUNE.javelinBaseDamage + buildStats.javelinDamageBonus,
        life: 1.4,
        pierce: buildStats.javelinPierce,
        bounces: buildStats.javelinBounces,
      });
      particles.emitBurst(player.x + player.facingX * 0.5, 0.85, player.z + player.facingZ * 0.5, 8, 'spark', 0x6ae8ff, 3.2);
    }

    // Update enemies
    const movers = solids.concat(blockBoxes());
    for (const enemy of room.enemies) {
      const see = lineClear(enemy.x, enemy.z, player.x, player.z, movers);
      updateEnemy(enemy, dt, player.x, player.z, movers, see, opts.highContrastTelegraphs, buildStats.wallSlamBonus);

      // Enemy knocked into lava takes sizzling bonus damage
      if (enemy.alive && enemy.kind !== 'wisp' && enemy.invuln <= 0 && hitsAny(enemy.x, enemy.z, enemy.r * 0.5, room.lavaZones)) {
        damageEnemy(enemy, 2, 0, 0, { knockMult: 0.1, source: 'lava' });
        particles.emitBurst(enemy.x, 0.4, enemy.z, 10, 'ember', 0xff6218, 3.5);
      }
    }

    // Player melee & spin hits (enemies + projectile deflection!)
    if (player.attack) {
      for (const enemy of room.enemies) {
        if (!enemy.alive || player.hitIds.has(enemy.id)) continue;
        if (!coneHit(player.attack, enemy.x, enemy.z, enemy.r)) continue;
        player.hitIds.add(enemy.id);
        const dx = enemy.x - player.x;
        const dz = enemy.z - player.z;
        const dist = Math.hypot(dx, dz) || 1;
        damageEnemy(enemy, player.attack.damage, dx / dist, dz / dist, {
          knockMult: player.attack.knockback,
          source: player.attack.isSpin ? 'spin' : 'melee',
          isDashStrike: player.attack.isDashStrike,
        });
      }

      // Deflect enemy firebolts with Sword or Spin!
      for (const p of projectiles.list) {
        if (p.owner !== 'enemy') continue;
        if (!coneHit(player.attack, p.x, p.z, p.r + 0.35)) continue;
        projectiles.deflect(p, player.facingX, player.facingZ);
        audio.deflect();
        hitstop = Math.max(hitstop, 0.045);
        particles.emitBurst(p.x, 0.85, p.z, 14, 'spark', 0x70ffaa, 4.8);
        floatAt(p.x, 1.5, p.z, 'DEFLECT!', 'synergy');
      }
    }

    // Update projectiles & check hits
    projectiles.update(dt, solids, (p) => {
      particles.emitBurst(p.x, 0.8, p.z, 7, 'spark', p.kind === 'javelin' ? 0x6ae8ff : 0xff8832, 3.0);
    });

    for (let i = projectiles.list.length - 1; i >= 0; i--) {
      const p = projectiles.list[i];
      if (p.owner === 'player') {
        for (const enemy of room.enemies) {
          if (!enemy.alive || p.hitIds.has(enemy.id)) continue;
          if (Math.hypot(enemy.x - p.x, enemy.z - p.z) > enemy.r + p.r) continue;
          p.hitIds.add(enemy.id);
          const spd = Math.hypot(p.vx, p.vz) || 1;
          damageEnemy(enemy, p.damage, p.vx / spd, p.vz / spd, {
            knockMult: 0.55,
            source: p.deflected ? 'deflect' : p.kind === 'ember' ? 'ember' : 'javelin',
          });
          if (p.bounces > 0) {
            const nextTarget = room.enemies.find(
              (other) => other.alive && !p.hitIds.has(other.id) && Math.hypot(other.x - p.x, other.z - p.z) < 7.5,
            );
            if (nextTarget) {
              p.bounces -= 1;
              const dx = nextTarget.x - p.x;
              const dz = nextTarget.z - p.z;
              const d = Math.hypot(dx, dz) || 1;
              p.vx = (dx / d) * spd;
              p.vz = (dz / d) * spd;
              p.life = Math.max(p.life, 0.7);
              continue;
            }
          }
          p.pierce -= 1;
          if (p.pierce <= 0) {
            projectiles.remove(p);
            break;
          }
        }
      } else if (player.alive) {
        if (Math.hypot(player.x - p.x, player.z - p.z) <= player.r + p.r) {
          const spd = Math.hypot(p.vx, p.vz) || 1;
          const handled = applyPlayerHurt(p.damage, p.vx / spd, p.vz / spd, 4.5);
          if (handled) projectiles.remove(p);
        }
      }
    }

    // Enemy contact / attack resolution
    for (const enemy of room.enemies) {
      if (!enemy.alive || !player.alive) continue;
      const dx = player.x - enemy.x;
      const dz = player.z - enemy.z;
      const dist = Math.hypot(dx, dz);

      // Charge contact
      if (enemy.touchCd <= 0 && dist <= player.r + enemy.r && enemy.state === 'charge') {
        const dirX = dist > 0.001 ? dx / dist : enemy.facingX;
        const dirZ = dist > 0.001 ? dz / dist : enemy.facingZ;
        if (applyPlayerHurt(enemy.kind === 'boss' ? 2 : 1, dirX, dirZ, enemy.kind === 'boss' ? 8 : 5.5)) {
          enemy.touchCd = 0.85;
        }
      }

      // Enemy action cues
      if (enemy.cue === 'slashHit') {
        audio.swing();
        spawn(slashes, enemy.x + enemy.attackX * 0.9, 0.9, enemy.z + enemy.attackZ * 0.9, 0.22, 0, 0xff6a4a, 0.95);
        if (dist < 2.25 && ((dx / (dist || 1)) * enemy.attackX + (dz / (dist || 1)) * enemy.attackZ > 0.25)) {
          applyPlayerHurt(1, enemy.attackX, enemy.attackZ, 5.2);
        }
      } else if (enemy.cue === 'firebolt') {
        audio.javelin();
        const spread = enemy.isElite ? [-0.22, 0, 0.22] : [0];
        const baseAng = Math.atan2(enemy.attackX, enemy.attackZ);
        for (const off of spread) {
          projectiles.spawn({
            owner: 'enemy',
            kind: 'firebolt',
            x: enemy.x + Math.sin(baseAng + off) * 0.6,
            z: enemy.z + Math.cos(baseAng + off) * 0.6,
            dirX: Math.sin(baseAng + off),
            dirZ: Math.cos(baseAng + off),
            speed: 7.4,
            damage: 1,
            life: 2.8,
          });
        }
      } else if (enemy.cue === 'novaBolts') {
        audio.roar();
        const count = 8;
        for (let k = 0; k < count; k++) {
          const ang = (k / count) * Math.PI * 2 + elapsed * 0.5;
          projectiles.spawn({
            owner: 'enemy',
            kind: 'firebolt',
            x: enemy.x + Math.sin(ang) * 0.9,
            z: enemy.z + Math.cos(ang) * 0.9,
            dirX: Math.sin(ang),
            dirZ: Math.cos(ang),
            speed: 6.4,
            damage: 1,
            life: 3.0,
          });
        }
      } else if (enemy.cue === 'impact') {
        addShake(0.32);
        audio.hit();
        particles.emitBurst(enemy.x, 0.25, enemy.z, 20, 'ember', 0xff9933, 5.2);
        if (enemy.kind === 'boss') {
          // Boss shockwave annulus: safe up close!
          if (dist > 1.15 && dist < 3.65) {
            const dirX = dist > 0.001 ? dx / dist : 0;
            const dirZ = dist > 0.001 ? dz / dist : 1;
            applyPlayerHurt(2, dirX, dirZ, 6.8);
          }
        } else if (dist < 2.8) {
          // Stone Golem solid ground slam
          const dirX = dist > 0.001 ? dx / dist : 0;
          const dirZ = dist > 0.001 ? dz / dist : 1;
          applyPlayerHurt(2, dirX, dirZ, 7.0);
        }
      } else if (enemy.cue === 'wallSlam') {
        audio.crit();
        addShake(0.3);
        particles.emitBurst(enemy.x, 0.8, enemy.z, 16, 'spark', 0xffc855, 4.8);
        floatAt(enemy.x, 1.8, enemy.z, `WALL SLAM +${buildStats.wallSlamBonus}!`, 'synergy');
      } else if (enemy.cue === 'burnTick') {
        particles.emitBurst(enemy.x, 0.9, enemy.z, 6, 'ember', 0xff6622, 2.4);
        floatAt(enemy.x, 1.4, enemy.z, '1', 'burn');
      } else if (enemy.cue === 'die') {
        handleEnemyDeath(enemy);
      } else if (enemy.cue === 'roar') {
        audio.roar();
      }
    }

    // Room clear & interactive shrine/puzzle checks
    if (!roomCleared && room.blueprint.kind !== 'boss') {
      const allDead = room.enemies.every((e) => !e.alive);
      const puzzleSolved = room.blueprint.kind !== 'puzzle' || plateDown();
      if (room.blueprint.kind === 'puzzle' && plateDown() && room.chestClosed && room.chestClosed.mesh.visible) {
        room.chestClosed.mesh.visible = false;
        if (room.chestOpen) room.chestOpen.mesh.visible = true;
        audio.key();
        particles.emitBurst(7.2, 0.8, -4.4, 24, 'loot', 0xffdd55, 4.5);
        player.hp = Math.min(player.maxHp, player.hp + 2);
        floatAt(7.2, 1.6, -4.4, 'VAULT OPEN! +2 HP', 'heal');
      }
      if (allDead && puzzleSolved) {
        roomCleared = true;
        roomsClearedCount += 1;
        const noHitBonus = roomTookDamage ? 0 : Math.round(300 * buildStats.scoreMult);
        const clearShards = Math.round((room.blueprint.kind === 'elite' ? 35 : 12) * buildStats.scoreMult);
        score += Math.round(250 * buildStats.scoreMult) + noHitBonus;
        runShards += clearShards;
        if (noHitBonus > 0) floatAt(player.x, 2.0, player.z, `NO-HIT +${noHitBonus}!`, 'relic');
        if (buildStats.hasVampiric && player.hp < player.maxHp) {
          player.hp = Math.min(player.maxHp, player.hp + 1);
          spawn(heals, player.x, 0.1, player.z, 0.4);
        }
        audio.door();
        openRelicModal();
      }
    }

    // Sanctuary interaction
    if (room.blueprint.kind === 'sanctuary' && !roomRewardClaimed && modalMode === 'none' && room.interactPos) {
      if (Math.hypot(player.x - room.interactPos.x, player.z - room.interactPos.z) < 2.2) {
        roomsClearedCount = Math.max(roomsClearedCount, room.blueprint.index + 1);
        openSanctuaryModal();
      }
    }

    // Open gates & check exit portal traversal
    if (roomCleared && roomRewardClaimed) {
      doorSlide = Math.min(1, doorSlide + dt / 0.55);
      for (const ex of room.exits) {
        ex.pad.visible = true;
        ex.gateMesh.position.x = ex.gateBaseX + ex.gateDir * doorSlide * 2.4;
        if (doorSlide > 0.65 && Math.hypot(player.x - ex.x, player.z - ex.z) < 1.25) {
          audio.door();
          loadRoom(room.blueprint.index + 1, ex.nextKind);
          return;
        }
      }
    }
  };

  const aimPoint = (): { x: number; z: number } | null => {
    if (input.gpAimFresh > 0) {
      return { x: player.x + input.gpAimX * 4, z: player.z + input.gpAimZ * 4 };
    }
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

  const placeRig = (rig: SpriteRig, x: number, z: number, yaw: number, threeCol: boolean, alert: boolean) => {
    rig.mesh.position.set(x, 0, z);
    rig.yaw.value = lookYaw(x, z, camera.position.x, camera.position.z);
    if (threeCol && alert) {
      rig.col.value = 2;
      rig.flip.value = 0;
    } else {
      const pose = facingPose(yaw, camera.position.x, camera.position.z, x, z, threeCol);
      rig.col.value = pose.col;
      rig.flip.value = pose.flip;
    }
  };

  const sync = (dt: number) => {
    const shakeScale = opts.softShake ? 0.15 : 1;
    trauma = Math.max(0, trauma - dt * 1.7);
    const aimX = MathUtils.clamp(player.x + player.facingX * TUNE.lookAhead, -6.5, 6.5);
    const aimZ = MathUtils.clamp(player.z + player.facingZ * TUNE.lookAhead, -6.5, 7.5);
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

    // Keep Tilt-Shift sharp band centered on the hero's projected screen Y!
    const heroProj = projectToScreen(player.x, 0.85, player.z);
    post.setFocusY(1 - heroProj.y / Math.max(1, window.innerHeight));

    // Directional shadow frustum tracks focus cleanly
    sun.position.set(focus.x + 8.5, 17, focus.z + 5.5);
    sun.target.position.set(focus.x, 0, focus.z);
    const span = 14;
    Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span });
    sun.shadow.camera.updateProjectionMatrix();

    // Cool HD-2D front fill follows the knight gently
    heroFill.position.set(player.x, 2.2, player.z + 2.1);

    // Update knight sprite
    const pyaw = Math.atan2(player.facingX, player.facingZ);
    placeRig(player.rig, player.x, player.z, pyaw, false, false);
    if (!player.alive) {
      player.rig.scaleY.value = Math.max(0.32, 1 - player.stateT * 1.7);
      player.rig.scaleX.value = 1.06;
      player.rig.mesh.visible = true;
    } else if (player.state === 'dodge') {
      player.rig.scaleX.value = 1.18;
      player.rig.scaleY.value = 0.68;
      player.rig.mesh.visible = true;
    } else {
      player.rig.scaleX.value = 1;
      player.rig.scaleY.value = 1;
      player.rig.mesh.visible = player.iframes <= 0 || Math.floor(elapsed * 24) % 2 === 0;
    }
    decayFlash(player.rig, dt);

    // Update room torches (organic flicker), props, enemies, boss ring, exit labels
    if (room) {
      for (const t of room.torches) {
        const flick = 1 + Math.sin(elapsed * 11 + t.phase) * 0.12 + Math.sin(elapsed * 23 + t.phase * 2) * 0.07;
        t.light.intensity = t.baseIntensity * flick;
      }
      for (const prop of room.props) {
        prop.yaw.value = lookYaw(prop.mesh.position.x, prop.mesh.position.z, camera.position.x, camera.position.z);
      }
      if (room.plate) {
        const mat = room.plate.material as unknown as { emissiveIntensity: number };
        mat.emissiveIntensity = plateDown() ? 1.9 : 0.55 + Math.sin(elapsed * 3.2) * 0.2;
      }

      let activeBoss: Enemy | null = null;
      for (const enemy of room.enemies) {
        if ((enemy.kind === 'boss' || enemy.isElite) && (enemy.alive || enemy.stateT < 1.1)) {
          activeBoss = enemy;
        }
        const yaw = Math.atan2(enemy.facingX, enemy.facingZ);
        placeRig(enemy.rig, enemy.x, enemy.z, yaw, true, enemy.state === 'tele');
        if (!enemy.alive) {
          enemy.rig.scaleY.value = Math.max(0.2, 1 - enemy.stateT * 1.5);
          enemy.rig.mesh.visible = enemy.stateT < 0.85;
        } else {
          enemy.rig.scaleX.value = 1;
          enemy.rig.scaleY.value = 1;
          enemy.rig.mesh.visible = true;
        }
        decayFlash(enemy.rig, dt);
      }

      const showRing = activeBoss !== null
        && activeBoss.kind === 'boss'
        && activeBoss.alive
        && ((activeBoss.state === 'tele' && activeBoss.teleKind === 'slam') || activeBoss.state === 'slam');
      bossRing.mesh.visible = showRing;
      if (showRing && activeBoss) {
        const k = activeBoss.state === 'slam' ? 1 : Math.min(1, activeBoss.stateT / Math.max(0.01, activeBoss.teleDur));
        bossRing.mesh.scale.setScalar(0.5 + k * 3.15);
        bossRing.mesh.position.set(activeBoss.x, 0.08, activeBoss.z);
        bossRing.progress.value = k;
        if (opts.highContrastTelegraphs) bossRing.color.value.set(0.2, 1.95, 2.25);
        else bossRing.color.value.set(1.55, 0.9, 0.25);
      }

      const flames = room.torches.map((t) => t.flame);
      updateFlipbooks([...flames, ...bursts], dt, camera.position.x, camera.position.z);

      // World-projected Door Reward Labels once gates unlock
      if (started && !runOver && roomCleared && roomRewardClaimed && modalMode === 'none') {
        const labels = room.exits
          .map((ex) => {
            const sp = projectToScreen(ex.x, 2.1, ex.z - 0.35);
            return sp.visible ? { x: sp.x, y: sp.y, title: ex.nextTitle, reward: ex.rewardLabel } : null;
          })
          .filter((v): v is { x: number; y: number; title: string; reward: string } => v !== null);
        hud.setDoorLabels(labels);
      } else {
        hud.setDoorLabels([]);
      }

      // HUD telemetry
      hud.hp(player.hp, player.maxHp, player.shield);
      hud.boss(activeBoss?.name ?? '', activeBoss?.hp ?? 0, activeBoss?.maxHp ?? 1, started && activeBoss !== null);
      hud.combo(score, combo, comboMult(), comboTimer / TUNE.comboDecay, runShards);
      hud.weapon(
        player.weapon,
        1 - player.javelinCd / Math.max(0.01, player.javelinMaxCd),
        1 - player.spinCd / Math.max(0.01, TUNE.spinCd * buildStats.spinCdMult),
      );
      hud.help(input.gamepadConnected);

      let obj = 'Clear the room.';
      if (!started) obj = 'Choose a seed or click Play Run.';
      else if (runOver) obj = won ? 'Sovereign defeated!' : 'Fallen in battle.';
      else if (modalMode !== 'none') obj = 'Pick a blessing with 1 / 2 / 3 or click.';
      else if (roomCleared && roomRewardClaimed) obj = 'Step through a glowing North Gate to choose your next room.';
      else if (room.blueprint.kind === 'sanctuary') obj = 'Walk up to the Campfire & Altar to claim your Sanctuary blessing.';
      else if (room.blueprint.kind === 'puzzle' && !plateDown()) obj = 'Defeat the guards and push the crate East onto the golden plate.';
      else if (room.blueprint.kind === 'boss') obj = 'Dodge the lunge & fire orbs (Spin deflects!). The slam ring is safe up close.';
      else obj = `Defeat ${room.enemies.filter((e) => e.alive).length} remaining foes (${WEAPONS[player.weapon].name} · [Tab] to swap · [E] Javelin).`;
      hud.objective(obj);
    }

    particles.update(dt, elapsed);
  };

  let lastMs = performance.now();
  const frame = (now: number) => {
    const rawDt = Math.min(0.05, Math.max(0, (now - lastMs) / 1000));
    lastMs = now;

    // Brief Dead Cells-style slow-mo dip after crits/kills/perfect dodges
    let real = rawDt;
    if (slowmoT > 0) {
      slowmoT = Math.max(0, slowmoT - rawDt);
      real *= 0.42;
    }
    elapsed += real;
    input.aimFresh = Math.max(0, input.aimFresh - rawDt);
    input.gpAimFresh = Math.max(0, input.gpAimFresh - rawDt);

    const edges = input.edges();
    if (edges.grade) cycleGrade();
    if (edges.quality) cycleQuality();
    if (edges.shake) toggleOption('softShake');
    if (edges.mute) toggleOption('muted');

    if (!started) {
      sync(rawDt);
      post.pipeline.render();
      input.endFrame();
      return;
    }

    if (edges.restart && modalMode === 'none') {
      restart();
    }

    // Modal navigation (1/2/3, arrows/gamepad + confirm)
    if (modalMode !== 'none') {
      const maxLen = modalMode === 'relic' ? relicOffers.length : sanctuaryOptions.length;
      if (edges.pick1 && maxLen >= 1) pickModal(0);
      else if (edges.pick2 && maxLen >= 2) pickModal(1);
      else if (edges.pick3 && maxLen >= 3) pickModal(2);
      else if (edges.menuLeft && maxLen > 0) {
        modalSelected = (modalSelected - 1 + maxLen) % maxLen;
        hud.setModalSelection(modalSelected);
      } else if (edges.menuRight && maxLen > 0) {
        modalSelected = (modalSelected + 1) % maxLen;
        hud.setModalSelection(modalSelected);
      } else if (edges.menuConfirm && maxLen > 0) {
        pickModal(modalSelected);
      }
      sync(rawDt);
      post.pipeline.render();
      input.endFrame();
      return;
    }

    if (player.alive && !runOver) {
      if (edges.swapWeapon) {
        player.weapon = player.weapon === 'sword' ? 'halberd' : 'sword';
        audio.key();
        floatAt(player.x, 1.7, player.z, WEAPONS[player.weapon].name, 'relic');
      }
      if (edges.attack) buffers.attack = TUNE.buffer;
      if (edges.dodge) buffers.dodge = TUNE.buffer;
      if (edges.spin) buffers.spin = TUNE.buffer;
      if (edges.javelin) buffers.javelin = TUNE.buffer;
    }

    if (hitstop > 0) {
      hitstop = Math.max(0, hitstop - rawDt);
    } else if (!runOver) {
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
    post.pipeline.render();
    input.endFrame();
  };

  const cycleGrade = () => {
    grade = GRADES[(GRADES.indexOf(grade) + 1) % GRADES.length];
    post.apply(grade, quality);
    hud.grade(GRADE_LABEL[grade]);
  };

  const cycleQuality = () => {
    const next = QUALITIES[(QUALITIES.indexOf(quality) + 1) % QUALITIES.length];
    applyQuality(next);
  };

  const buyMetaUpgrade = (key: MetaUpgradeKey) => {
    if (buyUpgrade(meta, key)) {
      audio.relic();
      buildStats = computeBuildStats(ownedRelics, meta);
      hud.refreshMeta(meta, opts);
    }
  };

  const toggleOption = (key: keyof Pick<AccessibilityOpts, 'softShake' | 'assistMode' | 'highContrastTelegraphs' | 'muted'>) => {
    opts[key] = !opts[key];
    saveOpts(opts);
    if (key === 'muted') audio.setMuted(opts.muted);
    hud.refreshMeta(meta, opts);
  };

  // Preload the courtyard in the background behind the Title card so the HD-2D scene shines immediately!
  loadRoom(0, 'courtyard');
  applyQuality(quality);
  hud.grade(GRADE_LABEL[grade]);
  hud.ready('Ready · Pick a Seed or Start Daily Run');
  hud.title(true, currentSeed, meta, opts);

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });
  renderer.setAnimationLoop(frame);

  // Diagnostic handle for verification & playtesting inspection
  Object.assign(window, {
    __pk: {
      snap: () => ({
        backend,
        isComputeParticles: particles.isCompute,
        grade,
        quality,
        started,
        runOver,
        won,
        seed: currentSeed,
        isDailyRun,
        roomIndex: room?.blueprint.index ?? 0,
        roomKind: room?.blueprint.kind ?? 'courtyard',
        roomCleared,
        roomRewardClaimed,
        modalMode,
        score,
        combo,
        runShards,
        relics: ownedRelics,
        player: {
          x: player.x,
          z: player.z,
          hp: player.hp,
          maxHp: player.maxHp,
          shield: player.shield,
          weapon: player.weapon,
          state: player.state,
          alive: player.alive,
        },
        enemies: (room?.enemies ?? []).map((e) => ({
          kind: e.kind,
          isElite: e.isElite,
          x: e.x,
          z: e.z,
          hp: e.hp,
          maxHp: e.maxHp,
          state: e.state,
          alive: e.alive,
        })),
        exits: (room?.exits ?? []).map((ex) => ({
          side: ex.side,
          x: ex.x,
          z: ex.z,
          nextKind: ex.nextKind,
          nextTitle: ex.nextTitle,
        })),
      }),
      makeRandomSeed,
    },
  });

  return {
    startRun,
    startDaily,
    restart,
    cycleGrade,
    cycleQuality,
    buyMetaUpgrade,
    toggleOption,
    pickModal,
    backend,
  };
}
