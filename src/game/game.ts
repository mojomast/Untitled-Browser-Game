import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { Input } from '../input';
import {
  applyMoodToUniforms,
  createAtmosphereUniforms,
  MOODS,
  moodById,
  moodForSeed,
  type MoodId,
  type MoodSpec,
} from '../render/moods';
import { createAmbientParticles } from '../render/particles';
import { createPipeline, type QualityTier } from '../render/pipeline';
import { AudioBus } from './audio';
import { createRig, fitRig, triggerFocusPull, updateRig, type Rig } from './cameraRig';
import { BuildState, charmById, type CharmId } from './charms';
import { Feel } from './feel';
import { Hud } from './hud';
import {
  applyDamageToActor,
  clearProjectiles,
  removeActor,
  spawnBeetle,
  spawnBoss,
  spawnProjectile,
  spawnSlime,
  spawnSprite,
  triggerChainLightning,
  updateEnemies,
  type Actor,
  type EnemyHooks,
  type Projectile,
} from './enemies';
import { createPlayer, resetPlayer, updatePlayer } from './player';
import { computeRank, ProgressionStore } from './progression';
import { Sparks } from './vfx';
import { TUNE } from './tune';
import { applyMoodToWorld, buildWorld, createRng, resetWorld, type World } from './world';

export interface Pilot {
  frame: () => void;
  start: () => void;
  restart: (newSeed?: boolean) => void;
  resize: () => void;
  setQuality: (tier: QualityTier) => void;
  setMood: (id: MoodId) => void;
  snapshot: () => PilotSnapshot;
  project: (x: number, z: number) => { x: number; y: number };
}

export interface PilotSnapshot {
  mode: 'title' | 'play' | 'charm' | 'recap';
  renderer: string;
  quality: QualityTier;
  mood: MoodId;
  seed: number;
  hp: number;
  maxHp: number;
  x: number;
  z: number;
  zone: string;
  state: string;
  dead: boolean;
  won: boolean;
  score: number;
  combo: number;
  shards: number;
  relics: number;
  charms: CharmId[];
  synergies: string[];
  gate: number;
  plates: boolean[];
  enemies: { kind: string; gen: number; hp: number; x: number; z: number; state: string; pattern: string }[];
}

function zoneNameAt(x: number, z: number): string {
  if (x < -8.6) return 'West Charm Grove';
  if (x > 8.6 && z > 8) return 'East Blossom Alcove';
  if (x > 8.6) return 'East Watchtower Ruins';
  if (z < -11.4) return 'Moss Warden Sanctuary';
  if (z < -1.4) return 'Sun-Stone Puzzle Court';
  if (z < 7.2) return 'Whispering Pond Glade';
  return 'Sunlit Courtyard';
}

export function createPilot(
  renderer: THREE.WebGPURenderer,
  input: Input,
  hud: Hud,
  rendererLabel: string,
  isWebGPU: boolean,
): Pilot {
  const store = new ProgressionStore();
  const initialQuality: QualityTier = store.data.settings.quality ?? (isWebGPU ? 'high' : 'medium');

  let seed = 2028 + ((store.data.totalRuns * 137) % 8999);
  let mood: MoodSpec = moodForSeed(seed);
  let runRng = createRng(seed);

  const atmo = createAtmosphereUniforms(mood);
  const scene = new THREE.Scene();
  const rig = createRig(window.innerWidth / Math.max(1, window.innerHeight));
  const selected: THREE.Object3D[] = [];
  const world = buildWorld(scene, selected, atmo, mood, seed);
  const player = createPlayer(scene, selected, world.spawn.x, world.spawn.z, atmo);
  const ambientParticles = createAmbientParticles(scene, mood, 260);
  const actors: Actor[] = [];
  const projectiles: Projectile[] = [];
  const sparks = new Sparks(scene, 56);
  const feel = new Feel();
  const audio = new AudioBus();
  const build = new BuildState();
  const pipeline = createPipeline(renderer, scene, rig.camera, selected, atmo, initialQuality, mood);

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  let mode: 'title' | 'play' | 'charm' | 'recap' = 'title';
  let won = false;
  let splitTold = false;
  let blossomHint = false;
  let manualLeft = 0;
  let acc = 0;
  let clock = 0;
  let runTime = 0;
  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let comboTimer = 0;
  let shardsEarned = 0;
  let killsCount = 0;
  let parriesCount = 0;
  let damageTaken = 0;
  let relicsFound = 0;
  let activeAltarId: number | null = null;
  let last = performance.now();
  let fpsSmooth = 60;
  let compassTimer = 0;

  function applySettings(): void {
    const s = store.data.settings;
    feel.reduced = s.reducedShake;
    sparks.reducedFlash = s.reducedFlash;
    pipeline.setReducedFlash(s.reducedFlash);
    atmo.highContrast.value = s.highContrast ? 1 : 0;
    hud.syncSettings(s, pipeline.getQuality(), mood);
  }

  function applyQuality(tier: QualityTier): void {
    pipeline.setQuality(tier);
    const grassRatio = tier === 'ultra' ? 1.0 : tier === 'high' ? 0.82 : tier === 'medium' ? 0.55 : 0.28;
    const partRatio = tier === 'ultra' ? 1.0 : tier === 'high' ? 0.8 : tier === 'medium' ? 0.55 : 0.3;
    world.grass.setDensityRatio(grassRatio);
    ambientParticles.setDensityRatio(partRatio);
    world.sun.castShadow = tier !== 'low';
    store.data.settings.quality = tier;
    store.save();
    hud.syncSettings(store.data.settings, tier, mood);
  }

  function applyMood(id: MoodId, announce = false): void {
    mood = moodById(id);
    applyMoodToUniforms(atmo, mood);
    applyMoodToWorld(scene, world, mood);
    ambientParticles.setMood(mood);
    pipeline.applyMood(mood);
    audio.setMood(mood.id);
    hud.syncSettings(store.data.settings, pipeline.getQuality(), mood);
    if (announce) hud.say(`${mood.name} — ${mood.tagline}`, 2.4);
  }

  function startingMaxHp(): number {
    return TUNE.baseHearts + store.rank('vitality') + (store.data.settings.gentleMode ? 2 : 0);
  }

  function addScore(basePoints: number, bumpCombo = true): void {
    if (bumpCombo) {
      combo = Math.min(8, combo + 1);
      if (combo > maxCombo) maxCombo = combo;
      comboTimer = TUNE.comboDecaySec;
    }
    const mult = Math.max(1, combo) * (build.has('compass') ? 1.5 : 1);
    score += Math.round(basePoints * mult);
  }

  function addShards(amount: number): void {
    const bonus = 1 + store.rank('lucky_dew') * 0.25 + (build.has('compass') ? 0.5 : 0);
    shardsEarned += Math.max(1, Math.round(amount * bonus));
  }

  function finishRun(victory: boolean): void {
    mode = 'recap';
    const bonusShards = victory ? 18 : 4;
    addShards(bonusShards);
    if (victory) addScore(600, false);
    const rank = computeRank(victory, score, runTime, damageTaken, relicsFound);
    const rec = store.recordRun({
      won: victory,
      timeSec: runTime,
      score,
      maxCombo,
      shardsEarned,
      relicsFound,
    });
    hud.showRecap(
      {
        won: victory,
        rank,
        seed,
        moodName: mood.name,
        timeSec: runTime,
        score,
        maxCombo,
        kills: killsCount,
        parries: parriesCount,
        relics: relicsFound,
        shardsEarned,
        newBestTime: rec.newBestTime,
        newBestScore: rec.newBestScore,
      },
      store,
    );
  }

  function playerModifiers() {
    const swift = 1 + store.rank('swift_paws') * 0.08 + (build.has('gale') ? 0.2 : 0);
    return {
      speedMul: swift,
      rangeMul: build.has('gale') ? 1.28 : 1.0,
      finisherBonus: store.rank('keen_blade'),
      parryWindowMul: build.has('mirror') ? 1.55 : 1.0,
      iFrameMul: store.data.settings.gentleMode ? 1.4 : 1.0,
      bladeColor: build.bladeColor(),
    };
  }

  const hooks: EnemyHooks = {
    onSplit: (x, z) => {
      sparks.burst(x, 0.5, z, 9, '#88e0b6');
      audio.split();
      if (!splitTold) {
        splitTold = true;
        hud.say('It splits apart!');
      }
    },
    onDie: (actor) => {
      killsCount++;
      addScore(actor.kind === 'boss' ? 400 : actor.kind === 'beetle' ? 140 : actor.kind === 'sprite' ? 120 : 65);
      addShards(actor.kind === 'boss' ? 15 : actor.kind === 'beetle' ? 4 : actor.kind === 'sprite' ? 3 : 2);
      if (build.has('thornbloom') && player.hp < player.maxHp && runRng() < 0.28) {
        player.hp = Math.min(player.maxHp, player.hp + 1);
        audio.heal();
        sparks.burst(player.x, 0.6, player.z, 8, '#ff94b8');
      }
    },
    onBossHit: () => {},
    onRoar: (bx, bz) => {
      if (!world.bossAnnounced) {
        world.bossAnnounced = true;
        audio.roar();
        triggerFocusPull(rig, bx, bz, 1.25, 0.75);
        feel.shake(0.35);
        hud.say('The Moss Warden wakes!');
      }
    },
    onBlock: () => {
      audio.block();
      feel.freeze(0.04);
      feel.shake(0.12);
      input.rumble(0.25, 0.4, 80, store.data.settings.reducedShake);
      if (build.hasSynergy('tempest_parry')) {
        const res = triggerChainLightning(player.x, player.z, -1, actors, [], scene, selected, hooks, atmo, 4);
        if (res.bossDead && !won) {
          won = true;
          audio.win();
          finishRun(true);
        }
      }
    },
    onParry: (px, pz, attacker) => {
      parriesCount++;
      addScore(150);
      audio.parry();
      feel.freeze(TUNE.hitstopParry);
      feel.shake(0.34);
      input.rumble(0.65, 0.85, 130, store.data.settings.reducedShake);
      sparks.burst(px, 0.65, pz, 14, '#ffe888');
      sparks.ring(px, pz, build.has('mirror') ? 3.8 : 2.1, '#a8e6ff', 0.34);
      hud.say('PARRY!', 1.1);

      if (build.has('mirror')) {
        for (const a of actors) {
          if (!a.alive) continue;
          const d = Math.hypot(a.x - px, a.z - pz);
          if (d < 3.9) {
            const len = d || 1;
            const res = applyDamageToActor(
              a,
              2,
              (a.x - px) / len,
              (a.z - pz) / len,
              actors,
              [],
              scene,
              selected,
              hooks,
              atmo,
              '#a8e6ff',
            );
            if (res.bossDead && !won) {
              won = true;
              audio.win();
              finishRun(true);
            }
          }
        }
      } else if (attacker && attacker.alive) {
        const res = applyDamageToActor(attacker, 1, 0, 0, actors, [], scene, selected, hooks, atmo, '#ffe888');
        if (res.bossDead && !won) {
          won = true;
          audio.win();
          finishRun(true);
        }
      }

      if (build.hasSynergy('tempest_parry')) {
        const res = triggerChainLightning(px, pz, -1, actors, [], scene, selected, hooks, atmo, 5);
        if (res.bossDead && !won) {
          won = true;
          audio.win();
          finishRun(true);
        }
      }
    },
    onDeflect: (px, pz) => {
      addScore(95);
      audio.deflect();
      feel.freeze(0.055);
      feel.shake(0.18);
      sparks.ring(px, pz, 1.3, '#9effd8', 0.24);
      hud.say('Deflected!', 1.0);
    },
    onSteamBurst: (sx, sz) => {
      audio.steam();
      feel.shake(0.32);
      hud.say('★ STEAM BURST!', 1.3);
      sparks.burst(sx, 0.7, sz, 16, '#ffb4dc');
    },
    onLightning: (x0, z0, x1, z1) => {
      audio.lightning();
      sparks.bolt(x0, z0, x1, z1, '#d8b0ff');
    },
    onStun: () => {
      audio.stun();
      hud.say('Beetle stunned — 2× damage!', 1.6);
    },
    sparks: (x, y, z, n, hex) => sparks.burst(x, y, z, n, hex),
    ring: (x, z, r, hex, dur) => sparks.ring(x, z, r, hex, dur),
  };

  hud.bind({
    onQualityChange: (q) => applyQuality(q),
    onMoodChange: (m) => applyMood(m, true),
    onSettingsChange: (patch) => {
      Object.assign(store.data.settings, patch);
      store.save();
      applySettings();
    },
    onCharmPick: (id) => {
      if (mode !== 'charm') return;
      const syn = build.add(id);
      store.noteCharm(id);
      if (id === 'thornbloom') {
        player.maxHp += 2;
        player.hp = Math.min(player.maxHp, player.hp + 2);
        audio.heal();
      } else {
        audio.charm();
      }
      if (activeAltarId !== null) {
        const altar = world.altars.find((a) => a.id === activeAltarId);
        if (altar) {
          altar.used = true;
          altar.crystal.visible = false;
          sparks.burst(altar.x, 1.2, altar.z, 18, charmById(id).color);
          sparks.ring(altar.x, altar.z, 3.2, charmById(id).color, 0.45);
        }
        activeAltarId = null;
      }
      hud.hideCharmOffer();
      hud.setBuild(build, charmById);
      if (syn) {
        store.noteSynergy(syn.id);
        audio.synergy();
        hud.say(`★ DUO SYNERGY: ${syn.name} — ${syn.desc}`, 4.2);
      } else {
        hud.say(`Attuned ${charmById(id).name}!`, 2.4);
      }
      mode = 'play';
    },
    onBuyBlessing: (id) => {
      if (store.buyBlessing(id)) {
        audio.charm();
        if (mode === 'title') {
          hud.renderTitleMeta(store);
          player.maxHp = startingMaxHp();
          player.hp = player.maxHp;
        } else if (mode === 'recap') {
          hud.say('Blessing unlocked for your next run!');
          // Refresh recap shop state
          const rank = computeRank(won, score, runTime, damageTaken, relicsFound);
          hud.showRecap(
            {
              won,
              rank,
              seed,
              moodName: mood.name,
              timeSec: runTime,
              score,
              maxCombo,
              kills: killsCount,
              parries: parriesCount,
              relics: relicsFound,
              shardsEarned,
              newBestTime: false,
              newBestScore: false,
            },
            store,
          );
        }
      }
    },
    onNewRun: () => restart(true),
    onReplaySeed: () => restart(false),
  });

  function spawnInitial(): void {
    for (const spot of world.enemySpawns) {
      if (spot.kind === 'slime') actors.push(spawnSlime(scene, selected, spot.x, spot.z, 0, atmo));
      else if (spot.kind === 'beetle') actors.push(spawnBeetle(scene, selected, spot.x, spot.z, atmo));
      else actors.push(spawnSprite(scene, selected, spot.x, spot.z, atmo));
    }
    actors.push(spawnBoss(scene, selected, world.bossSpawn.x, world.bossSpawn.z, atmo));
  }

  function start(): void {
    if (mode === 'play') return;
    audio.unlock();
    audio.setMood(mood.id);
    mode = 'play';
    player.maxHp = startingMaxHp();
    player.hp = player.maxHp;
    hud.showTitle(false);
    hud.say(`${mood.name} · Explore the wings or head north!`, 3.0);
  }

  function restart(newSeed = true): void {
    audio.unlock();
    if (newSeed) {
      seed = Math.floor(1000 + Math.random() * 8999);
      applyMood(moodForSeed(seed).id, false);
    }
    runRng = createRng(seed);
    for (const actor of actors) removeActor(actor, scene, selected);
    actors.length = 0;
    clearProjectiles(scene, projectiles);
    resetWorld(world);
    build.reset();
    resetPlayer(player, world.spawn.x, world.spawn.z, startingMaxHp());
    spawnInitial();
    won = false;
    splitTold = false;
    blossomHint = false;
    manualLeft = 0;
    acc = 0;
    runTime = 0;
    score = 0;
    combo = 0;
    maxCombo = 0;
    comboTimer = 0;
    shardsEarned = 0;
    killsCount = 0;
    parriesCount = 0;
    damageTaken = 0;
    relicsFound = 0;
    activeAltarId = null;
    feel.hitstopLeft = 0;
    feel.trauma = 0;
    rig.snapped = false;
    rig.pull = null;
    hud.clearOverlays();
    hud.showTitle(false);
    hud.setBuild(build, charmById);
    mode = 'play';
    hud.say(`Seed #${seed} · ${mood.name}`, 2.4);
  }

  function resize(): void {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    fitRig(rig.camera, aspect);
    renderer.setSize(window.innerWidth, window.innerHeight);
  }

  function activeWalls() {
    const list = world.walls.slice();
    if (world.gate.t < 0.72) list.push(world.gateBox);
    for (const b of world.breakables) {
      if (!b.broken && b.wallBox) list.push(b.wallBox);
    }
    return list;
  }

  function step(dt: number): void {
    runTime += dt;
    if (combo > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) combo = 0;
    }

    let aimX = 0;
    let aimZ = 0;
    if (input.aimMode === 'stick') {
      aimX = input.stickAimX;
      aimZ = input.stickAimY;
    } else {
      const aim = groundPoint(rig.camera, input.mouseX, input.mouseY);
      aimX = aim.x - player.x;
      aimZ = aim.z - player.z;
    }

    const move = input.moveAxis();
    const walls = activeWalls();
    const targets = actors
      .filter((a) => a.alive)
      .map((a) => ({ id: a.id, x: a.x, z: a.z, r: a.r, alive: a.alive, grace: a.grace, kind: a.kind }));

    const mods = playerModifiers();
    const stepped = updatePlayer(
      player,
      dt,
      {
        moveX: move.x,
        moveZ: -move.y,
        aimX,
        aimZ,
        attack: feel.peekAttack(),
        attackHeld: input.attackHeld,
        dodge: feel.peekDodge(),
        block: input.blockHeld,
        blockEdge: input.blockEdge,
      },
      walls,
      world.blocks,
      targets,
      mods,
      build,
    );

    if (stepped.attacked) {
      feel.takeAttack();
      if (stepped.dashStruck) {
        audio.dashStrike();
        if (build.has('whirlwind')) {
          // Launch crescent wind projectile!
          spawnProjectile(scene, projectiles, {
            x: player.x + Math.sin(player.attackYaw) * 0.8,
            z: player.z + Math.cos(player.attackYaw) * 0.8,
            vx: Math.sin(player.attackYaw) * 11.5,
            vz: Math.cos(player.attackYaw) * 11.5,
            r: 0.34,
            friendly: true,
            damage: 2,
            life: 0.75,
            colorHex: build.hasSynergy('blossom_cyclone') ? '#94ffd0' : '#ffe27a',
          });
        }
        if (build.hasSynergy('blossom_cyclone')) {
          sparks.ring(player.x, player.z, 3.0, '#a6ffcf', 0.32);
        }
      } else {
        audio.swing(player.combo);
      }
    }

    if (stepped.dodged) {
      feel.takeDodge();
      audio.dodge();
      sparks.burst(player.x, 0.25, player.z, 5, '#e8f4ff');

      // Pond proximity ripple
      if (Math.hypot(player.x + 2.65, player.z - 3.6) < 3.6) {
        atmo.rippleCenter.value.set(player.x, 0, player.z);
        atmo.rippleTime.value = 0;
      }

      // Froststep Dew charm: leave a chilling frost ring on dodge!
      if (build.has('froststep')) {
        audio.frost();
        sparks.ring(player.x, player.z, 2.75, '#78e0ff', 0.42);
        for (const a of actors) {
          if (!a.alive) continue;
          if (Math.hypot(a.x - player.x, a.z - player.z) < 2.85 + a.r) {
            if (build.hasSynergy('steam_burst') && a.burnTimer > 0) {
              a.burnTimer = 0;
              hooks.onSteamBurst(a.x, a.z);
              sparks.ring(a.x, a.z, 2.8, '#ffb4dc', 0.36);
              const res = applyDamageToActor(a, 3, 0, 0, actors, [], scene, selected, hooks, atmo, '#ffb4dc');
              if (res.bossDead && !won) {
                won = true;
                audio.win();
                finishRun(true);
              }
            } else {
              a.chillTimer = 4.0;
            }
          }
        }
      }
    }

    // Sword hits against breakable clay urns, bramble, and secret cracked wall!
    if (stepped.swingActive) {
      for (const prop of world.breakables) {
        if (prop.broken) continue;
        const d = Math.hypot(prop.x - stepped.swingX, prop.z - stepped.swingZ);
        if (d < prop.r + 1.15) {
          prop.hp -= 1;
          sparks.burst(prop.x, 0.55, prop.z, 7, prop.kind === 'cracked_wall' ? '#ffe08c' : '#e0a07a');
          if (prop.hp <= 0) {
            prop.broken = true;
            prop.mesh.visible = false;
            audio.shatter();
            feel.shake(prop.kind === 'cracked_wall' ? 0.34 : 0.14);
            if (prop.kind === 'cracked_wall') {
              addScore(180);
              hud.say('A secret passage opens to the east!', 3.2);
              sparks.ring(prop.x, prop.z, 2.2, '#ffe08c', 0.4);
            } else if (prop.kind === 'bramble') {
              addScore(80);
              hud.say('Bramble cleared!', 1.8);
            } else {
              addScore(35);
              addShards(2);
              audio.shard();
              if (player.hp < player.maxHp && runRng() < 0.25) {
                player.hp = Math.min(player.maxHp, player.hp + 1);
                audio.heal();
                hud.say('Found a healing dewdrop!', 1.6);
              }
            }
          } else {
            prop.mesh.scale.set(0.95, 0.92, 0.95);
            audio.hit(false);
            hud.say('The cracked wall shudders… strike again!', 1.6);
          }
          break;
        }
      }
    }

    const result = updateEnemies(
      actors,
      projectiles,
      player,
      walls,
      world.blocks,
      dt,
      input.blockHeld,
      scene,
      selected,
      hooks,
      stepped.hits,
      build,
      atmo,
      mods.iFrameMul,
      stepped.swingActive,
    );
    for (const extra of result.spawned) actors.push(extra);

    if (stepped.hits.length > 0) {
      const heavy = result.kills > 0 || stepped.hits.some((h) => h.comboIndex === 2 || h.isDashStrike);
      addScore(35 * stepped.hits.length);
      audio.hit(heavy);
      feel.freeze(heavy ? TUNE.hitstopHeavy : TUNE.hitstopLight);
      feel.shake(heavy ? TUNE.shakeHeavy : TUNE.shakeLight);
      input.rumble(heavy ? 0.55 : 0.25, heavy ? 0.65 : 0.35, heavy ? 110 : 60, store.data.settings.reducedShake);
    }

    if (result.playerHit) {
      damageTaken++;
      combo = 0;
      audio.hurt();
      feel.freeze(player.hp <= 0 ? TUNE.hitstopHeavy : TUNE.hitstopLight);
      feel.shake(player.hp <= 0 ? 0.6 : TUNE.shakeLight + 0.1);
      input.rumble(0.8, 0.9, 170, store.data.settings.reducedShake);
      if (player.state === 'dead') {
        audio.die();
        finishRun(false);
        return;
      }
    }

    if (result.bossDead && !won) {
      won = true;
      audio.win();
      sparks.ring(world.bossSpawn.x, world.bossSpawn.z, 5.5, '#ffe894', 0.65);
      finishRun(true);
      return;
    }

    // World interactions (sun-stones, gate, manual, healing blossom, charm altars, secret relics)
    if (player.state !== 'dead') {
      for (const plate of world.plates) {
        if (plate.pressed) continue;
        if (Math.hypot(player.x - plate.x, player.z - plate.z) < 0.98) {
          plate.pressed = true;
          plate.mesh.position.y = 0.03;
          const pMat = plate.mesh.material as THREE.MeshToonNodeMaterial;
          pMat.color.set('#f5c868');
          pMat.emissiveNode = uniform(new THREE.Color('#ffbe44')).mul(0.85);
          plate.conduitMat.color.set('#ffd478');
          plate.conduitMat.emissiveNode = uniform(new THREE.Color('#ffbd38')).mul(1.1);
          sparks.ring(plate.x, plate.z, 1.8, '#ffd478', 0.36);
          addScore(120);
          audio.plate();
          hud.say(world.plates.every((p) => p.pressed) ? 'Both Sun-Stones ignite!' : 'A Sun-Stone remembers you.');
        }
      }

      if (!world.platesDone && world.plates.every((p) => p.pressed)) {
        world.platesDone = true;
        audio.gate();
        triggerFocusPull(rig, 0, -11.25, 1.15, 0.65);
        hud.say('The northern gate rises!', 2.6);
      }

      if (!world.manual.taken && Math.hypot(player.x - world.manual.x, player.z - world.manual.z) < 0.92) {
        world.manual.taken = true;
        world.manual.mesh.visible = false;
        audio.page();
        addScore(50);
        hud.showManual(true);
        manualLeft = 9;
      }

      if (!world.blossom.taken && Math.hypot(player.x - world.blossom.x, player.z - world.blossom.z) < 0.88) {
        if (player.hp < player.maxHp) {
          player.hp = Math.min(player.maxHp, player.hp + 2);
          world.blossom.taken = true;
          world.blossom.mesh.visible = false;
          audio.heal();
          sparks.burst(world.blossom.x, 0.4, world.blossom.z, 12, '#ff9ec2');
          hud.say('The secret blossom mends you (+2 ♥).');
        } else if (!blossomHint) {
          blossomHint = true;
          hud.say('The blossom waits until you are hurt.');
        }
      }

      for (const altar of world.altars) {
        if (altar.used) continue;
        if (Math.hypot(player.x - altar.x, player.z - altar.z) < 1.28) {
          activeAltarId = altar.id;
          const offer = build.rollOffer(runRng);
          if (offer.length > 0) {
            triggerFocusPull(rig, altar.x, altar.z, 0.9, 0.7);
            mode = 'charm';
            audio.page();
            hud.showCharmOffer(offer, build);
            return;
          }
        }
      }

      for (const relic of world.relics) {
        if (relic.taken) continue;
        const d = Math.hypot(player.x - relic.x, player.z - relic.z);
        if (d < 0.95) {
          relic.taken = true;
          relic.mesh.visible = false;
          relicsFound++;
          addScore(250);
          addShards(10);
          audio.relic();
          sparks.burst(relic.x, 0.65, relic.z, 18, '#ffe27a');
          sparks.ring(relic.x, relic.z, 2.4, '#ffe27a', 0.45);
          hud.say(`Secret Relic Found: ${relic.name} (${relicsFound}/3)!`, 3.0);
        } else if (build.has('compass') && d < 6.5) {
          compassTimer += dt;
          if (compassTimer > 1.8) {
            compassTimer = 0;
            sparks.ring(relic.x, relic.z, 1.4, '#f7c95c', 0.4);
          }
        }
      }

      // Pond footsteps ripple
      if (player.moveSpeed > 2.0 && Math.hypot(player.x + 2.65, player.z - 3.6) < 2.6 && atmo.rippleTime.value > 0.7) {
        atmo.rippleCenter.value.set(player.x, 0, player.z);
        atmo.rippleTime.value = 0;
      }
    }

    world.gate.t = world.platesDone ? Math.min(1, world.gate.t + dt / 0.9) : 0;
    world.gate.bars.position.y = world.gate.t * 2.6;

    if (player.state !== 'dead' && !world.platesDone && player.z < -9.4 && Math.abs(player.x) < 2.2) {
      if (!world.gate.announced) {
        world.gate.announced = true;
        hud.say('Follow the stone conduits to both Sun-Stones.');
      }
    }
  }

  function frame(): void {
    const now = performance.now();
    const realDt = Math.min(0.05, (now - last) / 1000);
    last = now;
    clock += realDt;
    if (realDt > 0.001) fpsSmooth = fpsSmooth * 0.92 + (1 / realDt) * 0.08;

    atmo.rippleTime.value += realDt;

    input.beginFrame();
    if (input.attackEdge) feel.noteAttack();
    if (input.dodgeEdge) feel.noteDodge();
    if (input.shakeEdge) {
      store.data.settings.reducedShake = !store.data.settings.reducedShake;
      store.save();
      applySettings();
      hud.say(store.data.settings.reducedShake ? 'Screen shake softened.' : 'Full screen shake enabled.');
    }
    if (input.moodEdge) {
      const idx = MOODS.findIndex((m) => m.id === mood.id);
      applyMood(MOODS[(idx + 1) % MOODS.length].id, true);
    }
    if (input.settingsEdge) hud.toggleSettings();

    if (mode === 'title' && input.startEdge) start();
    else if (mode === 'charm' && input.choiceEdge !== null) hud.pickOfferIndex(input.choiceEdge);
    else if (mode === 'play' && input.restartEdge) restart(true);

    const simTime = mode === 'play' ? feel.consume(realDt) : 0;
    acc += simTime;
    let steps = 0;
    while (acc >= TUNE.step && steps < 5 && mode === 'play') {
      step(TUNE.step);
      acc -= TUNE.step;
      steps++;
    }

    // GPU compute updates for interactive reactive grass & atmospheric weather particles
    const moveAxis = input.moveAxis();
    const pvx = mode === 'play' ? moveAxis.x * player.moveSpeed : 0;
    const pvz = mode === 'play' ? -moveAxis.y * player.moveSpeed : 0;
    world.grass.update(
      renderer,
      realDt,
      player.x,
      player.z,
      pvx,
      pvz,
      player.x + Math.sin(player.attackYaw) * 1.1,
      player.z + Math.cos(player.attackYaw) * 1.1,
      player.swingPulse,
    );
    ambientParticles.update(renderer, realDt, player.x, player.z, true);

    const shake = feel.offset();
    const camRes = updateRig(
      rig,
      player.x,
      player.z,
      player.yaw,
      realDt,
      shake.x,
      shake.y,
      mode === 'title',
    );
    pipeline.setFocus(camRes.focus, camRes.bokehBoost);
    followSun(world, rig);
    animateWorldProps(world, clock);
    sparks.update(simTime > 0 ? simTime : realDt * 0.35);

    if (manualLeft > 0) {
      manualLeft -= realDt;
      if (manualLeft <= 0) hud.showManual(false);
    }

    const missingRatio = Math.max(0, player.maxHp - player.hp) / Math.max(1, player.maxHp);
    pipeline.setDamageVignette(missingRatio * 0.9);

    const boss = actors.find((a) => a.kind === 'boss' && a.alive);
    hud.setHearts(player.hp, player.maxHp);
    hud.setBoss(boss && boss.aggro ? 'Moss Warden' : null, boss ? boss.hp / boss.maxHp : 0);
    hud.setRunStats({
      timeSec: runTime,
      score,
      shards: store.data.shards + shardsEarned,
      relics: relicsFound,
      combo,
      zone: zoneNameAt(player.x, player.z),
      moodName: mood.name,
    });
    hud.setPerf(fpsSmooth, input.gamepadConnected, seed);
    hud.tick();
    feel.decayShake(realDt);
    input.endFrame();
    pipeline.render();
  }

  function groundPoint(camera: THREE.Camera, clientX: number, clientY: number): { x: number; z: number } {
    ndc.set((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const origin = raycaster.ray.origin;
    const dir = raycaster.ray.direction;
    if (Math.abs(dir.y) < 1e-5) return { x: player.x, z: player.z };
    const t = -origin.y / dir.y;
    return { x: origin.x + dir.x * t, z: origin.z + dir.z * t };
  }

  // Initial setup
  spawnInitial();
  applyQuality(initialQuality);
  applySettings();
  hud.showTitle(true, store);
  const initCam = updateRig(rig, player.x, player.z, player.yaw, 0, 0, 0, true);
  pipeline.setFocus(initCam.focus, 0);
  followSun(world, rig);

  return {
    frame,
    start,
    restart,
    resize,
    setQuality: applyQuality,
    setMood: (id: MoodId) => applyMood(id, true),
    project: (x: number, z: number) => {
      const v = new THREE.Vector3(x, 0.6, z).project(rig.camera);
      return {
        x: (v.x * 0.5 + 0.5) * window.innerWidth,
        y: (-v.y * 0.5 + 0.5) * window.innerHeight,
      };
    },
    snapshot: () => ({
      mode,
      renderer: rendererLabel,
      quality: pipeline.getQuality(),
      mood: mood.id,
      seed,
      hp: player.hp,
      maxHp: player.maxHp,
      x: player.x,
      z: player.z,
      zone: zoneNameAt(player.x, player.z),
      state: player.state,
      dead: player.state === 'dead',
      won,
      score,
      combo,
      shards: store.data.shards + shardsEarned,
      relics: relicsFound,
      charms: Array.from(build.charms),
      synergies: Array.from(build.synergies),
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
          pattern: a.pattern,
        })),
    }),
  };
}

function followSun(world: World, rig: Rig): void {
  const sun = world.sun;
  sun.position.set(
    rig.look.x + world.sunOffset[0],
    world.sunOffset[1],
    rig.look.z + world.sunOffset[2],
  );
  sun.target.position.set(rig.look.x, 0, rig.look.z);
  sun.target.updateMatrixWorld();
  sun.shadow.camera.updateProjectionMatrix();
}

function animateWorldProps(world: World, t: number): void {
  if (!world.manual.taken) {
    world.manual.mesh.position.y = 0.22 + Math.sin(t * 2.3) * 0.06;
    world.manual.mesh.rotation.y = Math.sin(t * 0.75) * 0.35;
  }
  if (!world.blossom.taken) {
    world.blossom.mesh.rotation.y = t * 0.55;
  }
  for (const altar of world.altars) {
    if (!altar.used) {
      altar.crystal.position.y = 1.28 + Math.sin(t * 2.5 + altar.id) * 0.1;
      altar.crystal.rotation.y = t * 1.1;
    }
  }
  for (const relic of world.relics) {
    if (!relic.taken) {
      relic.mesh.position.y = Math.sin(t * 2.8 + relic.id) * 0.08;
      relic.mesh.rotation.y = t * 1.4;
    }
  }
  for (const pad of world.lilyPads) {
    pad.mesh.position.y = pad.baseY + Math.sin(t * 1.9 + pad.phase) * 0.018;
    pad.mesh.rotation.y = Math.sin(t * 0.4 + pad.phase) * 0.25;
  }
}
