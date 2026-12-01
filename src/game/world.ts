import * as THREE from 'three/webgpu';
import { instancedBufferAttribute, uniform } from 'three/tsl';
import type { AABB, Circle } from './collision';
import { TUNE } from './tune';
import { GALE_SWITCH, LAUNCH, SECRET_SOIL, SHRINES, SIGHT_DOOR, SOIL_GATE, TENDER } from './metro';
import { ZONES } from './zones';
import type { ZoneDef, ZoneRect } from './zones';
import { LORE } from './codex';
import { BARK_SPOTS } from './story';
import { WING_GATES, WING_SETPIECES, WING_SPAWNS } from './expansion';
import { CONTENT_SPAWNS, PALETTES, type ContentKind } from './content';
import { buildContentDressing, type ContentDressing } from './dressing';
import { kitFor, scatter } from './scatter';
import { buildPropLayer } from '../render/propkit';
import type { PropLayer } from '../render/propkit';
import {
  emissiveCrystalMaterial,
  groundMaterial,
  groundMistMaterial,
  pulseMaterial,
  shade,
  toonMaterial,
  volumetricShaftMaterial,
  waterMaterial,
  windMaterial,
} from '../render/materials';
import { createGrassSystem, type GrassSpot, type GrassSystem } from '../render/grass';
import type { AtmosphereUniforms, MoodSpec } from '../render/moods';

export interface Plate {
  x: number;
  z: number;
  pressed: boolean;
  mesh: THREE.Mesh;
  conduit: THREE.Mesh;
  conduitMat: THREE.MeshToonNodeMaterial;
}

export interface Gate {
  t: number;
  bars: THREE.Group;
  announced: boolean;
}

export interface Pickup {
  x: number;
  z: number;
  taken: boolean;
  mesh: THREE.Object3D;
}

export interface CharmAltar {
  id: number;
  x: number;
  z: number;
  used: boolean;
  mesh: THREE.Group;
  crystal: THREE.Mesh;
}

export interface SecretRelic {
  id: number;
  name: string;
  x: number;
  z: number;
  taken: boolean;
  mesh: THREE.Group;
}

export interface BreakableProp {
  id: number;
  kind: 'urn' | 'cracked_wall' | 'bramble';
  x: number;
  z: number;
  r: number;
  hp: number;
  maxHp: number;
  broken: boolean;
  mesh: THREE.Object3D;
  wallBox?: AABB;
}

export interface Brazier {
  id: number;
  x: number;
  z: number;
  lit: boolean;
  flame: THREE.Mesh;
}

export interface DewMote {
  id: number;
  x: number;
  z: number;
  taken: boolean;
  mesh: THREE.Group;
  /** Hidden until Foxfire Sight is held nearby. */
  veil?: boolean;
  revealed?: boolean;
}

export interface SoftPatch {
  id: string;
  x: number;
  z: number;
  r: number;
  /** Crumbles into a walking shortcut after the first crossing. */
  crumble: boolean;
}

export interface GapCircle extends Circle {
  wing?: boolean;
}

export interface VeilBarrier {
  id: string;
  x: number;
  z: number;
  bars: THREE.Group;
  box: AABB;
  open: boolean;
}

export interface Shrine {
  id: string;
  name: string;
  x: number;
  z: number;
  mesh: THREE.Group;
}

export interface FenBell {
  x: number;
  z: number;
  hits: number;
  cleared: boolean;
  lock: number;
  mesh: THREE.Group;
}

export interface Mothkeeper {
  x: number;
  z: number;
  bob: THREE.Group;
  greeted: boolean;
  thanked: boolean;
}

export interface FenGate {
  t: number;
  bars: THREE.Group;
  box: AABB;
}

export interface EnemySpawn {
  kind: 'slime' | 'beetle' | 'sprite' | 'lurker' | 'moth' | 'snapper' | 'wisp' | 'keeper' | 'thornling' | 'mole' | 'stag' | 'glowcap' | ContentKind;
  x: number;
  z: number;
}

export interface LoreMarker {
  id: string;
  area: string;
  x: number;
  z: number;
  taken: boolean;
  mesh: THREE.Group;
  halo: THREE.Mesh;
}

export interface StoryNpc {
  speaker: string;
  area: string;
  x: number;
  z: number;
  near: boolean;
  mesh: THREE.Group;
  questMark: THREE.Group;
}

export interface MerchantNpc {
  speaker: string;
  area: string;
  x: number;
  z: number;
  mesh: THREE.Group;
}

export interface World {
  walls: AABB[];
  blocks: Circle[];
  plates: Plate[];
  gate: Gate;
  gateBox: AABB;
  manual: Pickup;
  blossom: Pickup;
  altars: CharmAltar[];
  relics: SecretRelic[];
  breakables: BreakableProp[];
  water: Circle[];
  braziers: Brazier[];
  motes: DewMote[];
  bell: FenBell;
  keeper: Mothkeeper;
  fenGate: FenGate;
  soft: SoftPatch[];
  gaps: GapCircle[];
  launches: { x: number; z: number }[];
  shrines: Shrine[];
  veilBarriers: VeilBarrier[];
  propLayers: PropLayer[];
  tender: { x: number; z: number; taught: boolean; mesh: THREE.Group };
  galeSwitch: { x: number; z: number };
  soilMound: THREE.Mesh;
  bridgeMesh: THREE.Mesh;
  sightBars: THREE.Group;
  soilOpen: boolean;
  bridgeOpen: boolean;
  gloamOpen: boolean;
  lilyPads: { mesh: THREE.Mesh; baseY: number; phase: number }[];
  shafts: THREE.Mesh[];
  lanternGlows: THREE.Mesh[];
  grass: GrassSystem;
  spawn: { x: number; z: number };
  enemySpawns: EnemySpawn[];
  lorePages: LoreMarker[];
  storyNpcs: StoryNpc[];
  merchant: MerchantNpc;
  arenaLocks: Record<string, VeilBarrier>;
  bossSpawn: { x: number; z: number };
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  sunOffset: [number, number, number];
  platesDone: boolean;
  bossAnnounced: boolean;
  dressing: ContentDressing;
}

export function createRng(seed: number): () => number {
  let s = (seed ^ 0x9e3779b9) >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function addWall(
  scene: THREE.Scene,
  walls: AABB[],
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  mat: THREE.Material,
): THREE.Mesh {
  const mesh = shade(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat));
  mesh.position.set(x, h * 0.5, z);
  scene.add(mesh);
  walls.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
  return mesh;
}

function addArch(scene: THREE.Scene, x: number, z: number, rotY: number, span: number, mat: THREE.Material): void {
  const g = new THREE.Group();
  const beam = shade(new THREE.Mesh(new THREE.BoxGeometry(span, 0.34, 0.72), mat), false);
  beam.position.y = 1.95;
  const cap = shade(new THREE.Mesh(new THREE.BoxGeometry(span + 0.3, 0.14, 0.86), mat), false);
  cap.position.y = 2.16;
  g.add(beam, cap);
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  scene.add(g);
}

function addLantern(
  scene: THREE.Scene,
  x: number,
  z: number,
  stoneMat: THREE.Material,
  glowMat: THREE.Material,
  lanternGlows: THREE.Mesh[],
): void {
  const g = new THREE.Group();
  const post = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.95, 6), stoneMat));
  post.position.y = 0.47;
  const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), glowMat);
  lantern.position.y = 1.08;
  const roof = shade(new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.24, 6), stoneMat));
  roof.position.y = 1.32;
  g.add(post, lantern, roof);
  g.position.set(x, 0, z);
  scene.add(g);
  lanternGlows.push(lantern);
}

function buildStoryMarkers(
  scene: THREE.Scene,
  selected: THREE.Object3D[],
  atmo: AtmosphereUniforms,
): { lorePages: LoreMarker[]; storyNpcs: StoryNpc[]; merchant: MerchantNpc } {
  const paperGeometry = new THREE.BoxGeometry(0.42, 0.035, 0.56);
  const sealGeometry = new THREE.OctahedronGeometry(0.075, 0);
  const paperMaterial = pulseMaterial('#fff8dc', '#ffe29a', 0.85);
  const sealMaterial = emissiveCrystalMaterial('#ffbd75', '#ff8c55', 1.6);
  const compassMaterial = emissiveCrystalMaterial('#fff7c7', '#ffd85c', 3.4);
  const haloGeometry = new THREE.TorusGeometry(0.43, 0.035, 6, 20);
  const lorePages = LORE.map((page) => {
    const mesh = new THREE.Group();
    const paper = new THREE.Mesh(paperGeometry, paperMaterial);
    paper.position.y = 0.5;
    paper.rotation.y = 0.25;
    const seal = new THREE.Mesh(sealGeometry, sealMaterial);
    seal.position.set(0, 0.54, 0.08);
    const halo = new THREE.Mesh(haloGeometry, compassMaterial);
    halo.position.y = 0.5;
    halo.rotation.x = Math.PI / 2;
    halo.visible = false;
    mesh.add(paper, seal, halo);
    mesh.position.set(page.x, 0, page.z);
    scene.add(mesh);
    selected.push(mesh);
    return { id: page.id, area: page.area, x: page.x, z: page.z, taken: false, mesh, halo };
  });

  const bodyGeometry = new THREE.CapsuleGeometry(0.2, 0.48, 3, 6);
  const headGeometry = new THREE.SphereGeometry(0.18, 8, 6);
  const lampGeometry = new THREE.OctahedronGeometry(0.09, 0);
  const skinMaterial = toonMaterial('#f0cfad', { rim: 0.25, atmo });
  const lampMaterial = emissiveCrystalMaterial('#fff1c4', '#ffcf6a', 1.5);
  const clothMaterials = new Map<string, THREE.MeshToonNodeMaterial>();
  const positions: Record<string, { x: number; z: number }> = {
    keeper: { x: 3.1, z: 10.0 },
    captain: { x: 4.9, z: 17.5 },
    tender: { x: -12.65, z: 20.35 },
    orchard: { x: -29.5, z: 7.5 },
    lamplighter: { x: 31.5, z: -12.5 },
  };
  const questStemGeometry = new THREE.BoxGeometry(0.09, 0.3, 0.09);
  const questDotGeometry = new THREE.OctahedronGeometry(0.07, 0);
  const questMaterial = emissiveCrystalMaterial('#fff2a8', '#ffbf3c', 2.8);
  const storyNpcs = BARK_SPOTS.map((spot) => {
    const position = positions[spot.speaker] ?? { x: 0, z: 12 };
    let cloth = clothMaterials.get(spot.speaker);
    if (!cloth) {
      const colors = ['#49765d', '#386b83', '#725486', '#a66b35', '#a87928'];
      cloth = toonMaterial(colors[clothMaterials.size % colors.length], { rim: 0.3, atmo });
      clothMaterials.set(spot.speaker, cloth);
    }
    const mesh = new THREE.Group();
    const body = shade(new THREE.Mesh(bodyGeometry, cloth), false);
    body.position.y = 0.52;
    const head = shade(new THREE.Mesh(headGeometry, skinMaterial), false);
    head.position.y = 1.08;
    const lamp = new THREE.Mesh(lampGeometry, lampMaterial);
    lamp.position.set(0.28, 0.72, 0.08);
    const questMark = new THREE.Group();
    const stem = new THREE.Mesh(questStemGeometry, questMaterial);
    stem.position.y = 1.7;
    const dot = new THREE.Mesh(questDotGeometry, questMaterial);
    dot.position.y = 1.43;
    questMark.add(stem, dot);
    questMark.visible = false;
    mesh.add(body, head, lamp, questMark);
    mesh.position.set(position.x, 0, position.z);
    scene.add(mesh);
    selected.push(mesh);
    return { speaker: spot.speaker, area: spot.area, x: position.x, z: position.z, near: false, mesh, questMark };
  });

  const merchantMesh = new THREE.Group();
  const merchantCloth = toonMaterial('#a34f7d', { rim: 0.38, atmo });
  const merchantBody = shade(new THREE.Mesh(bodyGeometry, merchantCloth), false);
  merchantBody.position.set(0, 0.52, 0);
  const merchantHead = shade(new THREE.Mesh(headGeometry, skinMaterial), false);
  merchantHead.position.set(0, 1.08, 0);
  const merchantLamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), lampMaterial);
  merchantLamp.position.set(0.5, 0.92, 0.12);
  const stallMat = toonMaterial('#805239', { rim: 0.18, atmo });
  const canopyMat = toonMaterial('#d886a8', { rim: 0.3, atmo });
  const counter = shade(new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.48, 0.55), stallMat), false);
  counter.position.set(0, 0.24, -0.48);
  const canopy = shade(new THREE.Mesh(new THREE.ConeGeometry(0.88, 0.42, 4), canopyMat), false);
  canopy.position.set(0, 1.62, -0.36);
  canopy.rotation.y = Math.PI / 4;
  merchantMesh.add(merchantBody, merchantHead, merchantLamp, counter, canopy);
  merchantMesh.position.set(-10.75, 0, 21.55);
  scene.add(merchantMesh);
  selected.push(merchantMesh);
  const merchant: MerchantNpc = { speaker: 'tender', area: 'root', x: -10.75, z: 21.55, mesh: merchantMesh };
  return { lorePages, storyNpcs, merchant };
}

function windField(
  scene: THREE.Scene,
  geo: THREE.BufferGeometry,
  hex: string,
  amount: number,
  spots: { x: number; y: number; z: number; s: number; ry: number }[],
  cast: boolean,
  atmo: AtmosphereUniforms,
): void {
  if (spots.length === 0) return;
  const phases = new Float32Array(spots.length);
  for (let i = 0; i < spots.length; i++) phases[i] = (i * 1.73) % (Math.PI * 2);
  const mat = windMaterial(hex, amount, instancedBufferAttribute(phases, 'float'), atmo);
  const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < spots.length; i++) {
    const p = spots[i];
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.y = p.ry;
    dummy.scale.setScalar(p.s);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  scene.add(mesh);
}

export function applyMoodToWorld(scene: THREE.Scene, world: World, mood: MoodSpec): void {
  scene.background = new THREE.Color(mood.sky);
  scene.fog = new THREE.FogExp2(mood.fog, mood.fogDensity);
  world.hemi.color.set(mood.hemiSky);
  world.hemi.groundColor.set(mood.hemiGround);
  world.hemi.intensity = mood.hemiIntensity;
  world.sun.color.set(mood.sunColor);
  world.sun.intensity = mood.sunIntensity;
  world.sunOffset = [...mood.sunOffset];

  // Orient volumetric sunbeam shafts along the active sun direction
  const dir = new THREE.Vector3(mood.sunOffset[0], mood.sunOffset[1], mood.sunOffset[2]).normalize();
  const up = new THREE.Vector3(0, 1, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(up, dir);
  for (const shaft of world.shafts) {
    shaft.quaternion.copy(q);
  }
}

function buildMetro(
  scene: THREE.Scene,
  walls: AABB[],
  selected: THREE.Object3D[],
  atmo: AtmosphereUniforms,
  relics: SecretRelic[],
  motes: DewMote[],
): {
  soft: SoftPatch[];
  gaps: GapCircle[];
  launches: { x: number; z: number }[];
  shrines: Shrine[];
  tender: World['tender'];
  galeSwitch: { x: number; z: number };
  soilMound: THREE.Mesh;
  bridgeMesh: THREE.Mesh;
  sightBars: THREE.Group;
} {
  const soft: SoftPatch[] = [
    { id: 'root-gate', x: SOIL_GATE.x, z: SOIL_GATE.z, r: SOIL_GATE.r, crumble: true },
    { id: 'court-cache', x: SECRET_SOIL.x, z: SECRET_SOIL.z, r: SECRET_SOIL.r, crumble: false },
  ];
  const soilMat = toonMaterial('#8a6248', { rim: 0.2, atmo });
  const soilMound = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 8), soilMat);
  soilMound.scale.set(1.15, 0.42, 1.05);
  soilMound.position.set(SOIL_GATE.x, 0.22, SOIL_GATE.z);
  scene.add(soilMound);
  const cache = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), soilMat);
  cache.scale.y = 0.38;
  cache.position.set(SECRET_SOIL.x, 0.16, SECRET_SOIL.z);
  cache.name = 'secret-soil';
  scene.add(cache);

  const rootFloor = new THREE.Mesh(new THREE.CircleGeometry(4.2, 20), toonMaterial('#3d5a42', { rim: 0.15, atmo }));
  rootFloor.rotation.x = -Math.PI / 2;
  rootFloor.position.set(-12.4, 0.02, 20.2);
  scene.add(rootFloor);
  const hedge = toonMaterial('#2c4034', { rim: 0.15, atmo });
  addWall(scene, walls, -15.6, 18.5, 0.7, 2.8, 1.2, hedge);
  addWall(scene, walls, -15.6, 23.1, 0.7, 0.4, 1.2, hedge);
  addWall(scene, walls, -12.2, 23.4, 6.4, 0.7, 1.2, hedge);
  addWall(scene, walls, -12.2, 17.1, 6.4, 0.7, 1.2, hedge);

  const gaps: GapCircle[] = [
    { x: 12.15, z: 18.35, r: 1.12 },
    { x: 13.45, z: 18.35, r: 1.12 },
    { x: 14.75, z: 18.35, r: 1.12 },
  ];
  const gapMat = toonMaterial('#1b2430', { rim: 0.05, atmo });
  for (const gap of gaps) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(gap.r, 16), gapMat);
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(gap.x, 0.03, gap.z);
    scene.add(disc);
  }
  const galeWall = toonMaterial('#d5e2c4', { rim: 0.16, atmo });
  // Lips keep the span from being walked around. The east wall is the far bank.
  addWall(scene, walls, 13.05, 17.0, 11.3, 0.5, 1.15, galeWall);
  addWall(scene, walls, 13.05, 19.5, 11.3, 0.5, 1.15, galeWall);
  addWall(scene, walls, 18.4, 18.25, 0.55, 2.8, 1.2, galeWall);
  const launches = [{ x: LAUNCH.x, z: LAUNCH.z }];
  const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.28, 8), toonMaterial('#c9b48a', { rim: 0.25, atmo }));
  stone.position.set(LAUNCH.x, 0.16, LAUNCH.z);
  scene.add(stone);
  const galeFloor = new THREE.Mesh(new THREE.CircleGeometry(2.4, 16), toonMaterial('#d7e4c8', { rim: 0.15, atmo }));
  galeFloor.rotation.x = -Math.PI / 2;
  galeFloor.position.set(16.8, 0.02, 18.7);
  scene.add(galeFloor);
  const bridgeMesh = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.12, 1.1), toonMaterial('#efe2c4', { rim: 0.2, atmo }));
  bridgeMesh.position.set(13.45, 0.08, 18.35);
  bridgeMesh.visible = false;
  scene.add(bridgeMesh);

  const gloamFloor = new THREE.Mesh(new THREE.CircleGeometry(4.6, 18), toonMaterial('#2a2740', { rim: 0.2, atmo }));
  gloamFloor.rotation.x = -Math.PI / 2;
  gloamFloor.position.set(-4.2, 0.02, -25.2);
  scene.add(gloamFloor);
  const gloam = toonMaterial('#241f36', { rim: 0.2, atmo });
  addWall(scene, walls, -8.6, -25.2, 0.7, 5.2, 1.4, gloam);
  addWall(scene, walls, 0.3, -25.2, 0.7, 5.2, 1.4, gloam);
  addWall(scene, walls, -7.125, -27.7, 2.35, 0.7, 1.4, gloam);
  addWall(scene, walls, -1.425, -27.7, 2.65, 0.7, 1.4, gloam);
  const sightBars = new THREE.Group();
  const barMat = toonMaterial('#6d6494', { rim: 0.3, atmo });
  for (let i = 0; i < 3; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.5, 0.16), barMat);
    bar.position.set(SIGHT_DOOR.x + (i - 1) * 0.55, 0.75, SIGHT_DOOR.z);
    sightBars.add(bar);
  }
  scene.add(sightBars);

  const shrines: Shrine[] = SHRINES.map((def) => {
    const mesh = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.7, 6), toonMaterial('#efe6d2', { rim: 0.25, atmo }));
    post.position.y = 0.35;
    const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), emissiveCrystalMaterial('#fff1c4', '#ffb15a', 1.4));
    flame.position.y = 0.82;
    mesh.add(post, flame);
    mesh.position.set(def.x, 0, def.z);
    scene.add(mesh);
    selected.push(mesh);
    return { id: def.id, name: def.name, x: def.x, z: def.z, mesh };
  });

  const tenderMesh = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 1.1, 6), toonMaterial('#6b4a32', { rim: 0.2, atmo }));
  trunk.position.y = 0.55;
  const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), emissiveCrystalMaterial('#fff1c4', '#ffb15a', 2));
  lamp.position.y = 1.2;
  tenderMesh.add(trunk, lamp);
  tenderMesh.position.set(TENDER.x, 0, TENDER.z);
  scene.add(tenderMesh);

  const switchMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.18, 8), toonMaterial('#9fd0c4', { rim: 0.3, atmo }));
  switchMesh.position.set(GALE_SWITCH.x, 0.12, GALE_SWITCH.z);
  scene.add(switchMesh);

  const feather = new THREE.Group();
  const plume = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.55, 5), emissiveCrystalMaterial('#e7fff4', '#9fe7ff', 2.2));
  plume.position.y = 0.55;
  feather.add(plume);
  feather.position.set(17.1, 0, 21.15);
  scene.add(feather);
  relics.push({ id: 4, name: 'Gale Feather', x: 17.1, z: 21.15, taken: false, mesh: feather });

  const veilMesh = new THREE.Group();
  const drop = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), emissiveCrystalMaterial('#b7fff0', '#7dffe0', 2.1));
  drop.position.y = 0.55;
  veilMesh.add(drop);
  veilMesh.position.set(3.4, 0, 13.6);
  veilMesh.visible = false;
  scene.add(veilMesh);
  motes.push({ id: 3, x: 3.4, z: 13.6, taken: false, mesh: veilMesh, veil: true, revealed: false });

  return {
    soft,
    gaps,
    launches,
    shrines,
    tender: { x: TENDER.x, z: TENDER.z, taught: false, mesh: tenderMesh },
    galeSwitch: { x: GALE_SWITCH.x, z: GALE_SWITCH.z },
    soilMound,
    bridgeMesh,
    sightBars,
  };
}

/**
 * Lantern Fen, south of the Sunlit Courtyard. A blackwater channel blocks walking;
 * Foxfire Pounce (unlocked by lighting the braziers) crosses it. The far bank holds
 * Reed Lurkers, a three-strike bell, and Relic #4 behind a rising reed gate.
 * Layout numbers are a pilot placeholder, not a SPEC lock.
 */
function buildLanternFen(
  scene: THREE.Scene,
  walls: AABB[],
  selected: THREE.Object3D[],
  atmo: AtmosphereUniforms,
  shafts: THREE.Mesh[],
  lanternGlows: THREE.Mesh[],
  lilyPads: { mesh: THREE.Mesh; baseY: number; phase: number }[],
  relics: SecretRelic[],
): {
  water: Circle[];
  braziers: Brazier[];
  motes: DewMote[];
  bell: FenBell;
  keeper: Mothkeeper;
  fenGate: FenGate;
} {
  const cream = toonMaterial('#d7efe4', { rim: 0.22, atmo });
  const dark = toonMaterial('#6e8f86', { rim: 0.2, atmo });
  const moss = toonMaterial('#8fbf98', { rim: 0.24, atmo });
  const plinthMat = toonMaterial('#c9ddd4', { rim: 0.12, atmo });
  const wood = toonMaterial('#c4a06a', { rim: 0.2, atmo });

  const plinth = shade(new THREE.Mesh(new THREE.BoxGeometry(15.2, 1.35, 10.6), plinthMat), false);
  plinth.position.set(0, -0.68, 21.6);
  scene.add(plinth);
  const ground = shade(new THREE.Mesh(new THREE.PlaneGeometry(14.4, 9.8), groundMaterial(atmo)), false);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0.004, 21.6);
  scene.add(ground);

  // Split so the Rootway soil gate and the Gale Span walk have real openings.
  addWall(scene, walls, -7.25, 17.95, 0.8, 3.1, 1.35, dark);
  addWall(scene, walls, -7.25, 23.7, 0.8, 5.8, 1.35, dark);
  // Dry corridor north of the blackwater (water sits at z 21). Gap is z 17.3–19.15.
  addWall(scene, walls, 7.25, 16.85, 0.8, 0.9, 1.35, moss);
  addWall(scene, walls, 7.25, 22.9, 0.8, 7.5, 1.35, moss);
  addWall(scene, walls, -4.625, 26.45, 5.55, 0.8, 1.45, cream);
  addWall(scene, walls, 4.625, 26.45, 5.55, 0.8, 1.45, cream);

  const water: Circle[] = [];
  for (const wx of [-5.5, -3.65, -1.8, 0, 1.8, 3.65, 5.5]) {
    water.push({ x: wx, z: 21.05, r: 1.22 });
  }
  // One shared shore material. Radius sits just inside the walk-stop (collision 1.22 + fox 0.42)
  // so the fox stands on grass at the painted edge. Seven disks cover the solid channel.
  const poolR = 1.42;
  const poolMat = waterMaterial(atmo, 0, 0, poolR, true);
  const bedMat = toonMaterial('#1d3e48', { rim: 0, atmo });
  for (const px of [-5.5, -3.65, -1.8, 0, 1.8, 3.65, 5.5]) {
    const bed = new THREE.Mesh(new THREE.CircleGeometry(poolR, 22), bedMat);
    bed.rotation.x = -Math.PI / 2;
    bed.position.set(px, 0.02, 21.05);
    scene.add(bed);
    const poolGeo = new THREE.CircleGeometry(poolR, 28);
    poolGeo.rotateX(-Math.PI / 2);
    const pool = new THREE.Mesh(poolGeo, poolMat);
    pool.position.set(px, 0.09, 21.05);
    pool.renderOrder = 1;
    scene.add(pool);
  }

  const padMat = toonMaterial('#3f8f62', { rim: 0.25, atmo });
  const pad = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.38, 0.04, 10), padMat), false);
  pad.position.set(0, 0.12, 21.05);
  scene.add(pad);
  lilyPads.push({ mesh: pad, baseY: 0.12, phase: 1.2 });

  const fenRng = createRng(0x51f0e);
  const reedGeo = new THREE.ConeGeometry(0.07, 0.85, 5);
  reedGeo.translate(0, 0.42, 0);
  const reeds: { x: number; y: number; z: number; s: number; ry: number }[] = [];
  for (let i = 0; i < 28; i++) {
    const side = i < 14 ? 19.55 : 22.55;
    reeds.push({
      x: -6.2 + fenRng() * 12.4,
      y: 0,
      z: side + (fenRng() - 0.5) * 0.35,
      s: 0.8 + fenRng() * 0.55,
      ry: fenRng() * 6,
    });
  }
  windField(scene, reedGeo, '#6ea35a', 0.34, reeds, false, atmo);

  addLantern(scene, -5.6, 17.2, dark, emissiveCrystalMaterial('#d7fff0', '#9ef0c8', 2.4), lanternGlows);
  addLantern(scene, 5.7, 17.35, dark, emissiveCrystalMaterial('#d7fff0', '#9ef0c8', 2.1), lanternGlows);

  const shaftGeo = new THREE.CylinderGeometry(0.42, 1.2, 11.5, 14, 1, true);
  shaftGeo.translate(0, 5.75, 0);
  const beam = new THREE.Mesh(shaftGeo, volumetricShaftMaterial(atmo));
  beam.position.set(0, 0.05, 23.4);
  beam.renderOrder = 4;
  scene.add(beam);
  shafts.push(beam);
  const mist = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), groundMistMaterial(atmo));
  mist.rotation.x = -Math.PI / 2;
  mist.position.set(0, 0.16, 21.2);
  mist.renderOrder = 2;
  scene.add(mist);

  const hillGeo = new THREE.ConeGeometry(1, 1.65, 6);
  hillGeo.translate(0, 0.82, 0);
  const hillMat = toonMaterial('#b7e2c8', { rim: 0.16, atmo });
  for (const [hx, hz, hs] of [
    [-9.4, 22.5, 2.1],
    [9.3, 23.2, 2.3],
    [0, 28.6, 2.6],
  ] as const) {
    const hill = shade(new THREE.Mesh(hillGeo, hillMat), false);
    hill.position.set(hx, 0, hz);
    hill.scale.setScalar(hs);
    scene.add(hill);
  }

  const braziers: Brazier[] = [];
  const bowlMat = toonMaterial('#d9c7a4', { rim: 0.2, atmo });
  for (const [id, bx, bz] of [
    [0, -3.3, 18.7],
    [1, 0.15, 17.85],
    [2, 3.45, 18.75],
  ] as const) {
    const g = new THREE.Group();
    const bowl = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.28, 0.28, 8), bowlMat));
    bowl.position.y = 0.34;
    const leg = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.36, 6), dark));
    leg.position.y = 0.16;
    const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), emissiveCrystalMaterial('#ffe7a0', '#ffb24a', 2.8));
    flame.position.y = 0.62;
    flame.visible = false;
    g.add(leg, bowl, flame);
    g.position.set(bx, 0, bz);
    scene.add(g);
    selected.push(g);
    braziers.push({ id, x: bx, z: bz, lit: false, flame });
  }

  const motes: DewMote[] = [];
  for (const [id, mx, mz] of [
    [0, 4.3, 17.35],
    [1, 0, 21.05],
    [2, 2.55, 25.4],
  ] as const) {
    const g = new THREE.Group();
    const drop = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), emissiveCrystalMaterial('#bff7ff', '#7ad7ff', 2.6));
    drop.position.y = 0.55;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.025, 6, 14), pulseMaterial('#e7fbff', '#9ae7ff', 0.7));
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 0.55;
    g.add(drop, halo);
    g.position.set(mx, 0, mz);
    scene.add(g);
    selected.push(g);
    motes.push({ id, x: mx, z: mz, taken: false, mesh: g });
  }

  const bob = new THREE.Group();
  const keeperMat = toonMaterial('#f4e2b0', { rim: 0.4, atmo });
  const wingMat = toonMaterial('#d5fff1', { rim: 0.45, atmo });
  const body = shade(new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), keeperMat), false);
  const wingL = shade(new THREE.Mesh(new THREE.CircleGeometry(0.34, 3), wingMat), false);
  const wingR = shade(new THREE.Mesh(new THREE.CircleGeometry(0.34, 3), wingMat), false);
  wingL.position.set(-0.32, 0.08, 0);
  wingR.position.set(0.32, 0.08, 0);
  wingL.rotation.y = 0.6;
  wingR.rotation.y = -0.6;
  const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), emissiveCrystalMaterial('#fff3c4', '#ffd36a', 2.4));
  lamp.position.set(0, -0.22, 0.12);
  bob.add(body, wingL, wingR, lamp);
  bob.position.y = 1.15;
  const keeperRoot = new THREE.Group();
  const post = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.7, 6), wood));
  post.position.y = 0.35;
  keeperRoot.add(post, bob);
  keeperRoot.position.set(-4.35, 0, 17.55);
  scene.add(keeperRoot);
  selected.push(keeperRoot);
  lanternGlows.push(lamp);
  const keeper: Mothkeeper = { x: -4.35, z: 17.55, bob, greeted: false, thanked: false };

  const bellGroup = new THREE.Group();
  const bellPost = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.35, 6), wood));
  bellPost.position.y = 0.68;
  const bellMesh = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), emissiveCrystalMaterial('#fff1c2', '#ffc14d', 2.2));
  bellMesh.scale.set(1, 0.82, 1);
  bellMesh.position.y = 1.35;
  const clapper = shade(new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), dark), false);
  clapper.position.y = 1.18;
  bellGroup.add(bellPost, bellMesh, clapper);
  bellGroup.position.set(0, 0, 23.62);
  scene.add(bellGroup);
  selected.push(bellGroup);
  const bell: FenBell = { x: 0, z: 23.62, hits: 0, cleared: false, lock: 0, mesh: bellGroup };

  const bars = new THREE.Group();
  const reedMat = toonMaterial('#6d9a58', { rim: 0.3, atmo });
  for (let i = 0; i < 11; i++) {
    const bar = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 1.55, 5), reedMat));
    bar.position.set(-3.3 + i * 0.66, 0.78, 0);
    bars.add(bar);
  }
  bars.position.set(0, 0, 24.5);
  scene.add(bars);
  const fenGate: FenGate = {
    t: 0,
    bars,
    box: { minX: -6.9, maxX: 6.9, minZ: 24.2, maxZ: 24.85 },
  };

  const relicGroup = new THREE.Group();
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), emissiveCrystalMaterial('#c8fff0', '#7dffe0', 3.2));
  core.position.y = 0.58;
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.04, 6, 18), emissiveCrystalMaterial('#fff6d1', '#ffd66b', 2.0));
  halo.position.y = 0.58;
  relicGroup.add(core, halo);
  relicGroup.position.set(0, 0, 25.45);
  relicGroup.visible = false;
  scene.add(relicGroup);
  selected.push(relicGroup);
  relics.push({ id: 3, name: 'Lantern Heart', x: 0, z: 25.45, taken: false, mesh: relicGroup });

  return { water, braziers, motes, bell, keeper, fenGate };
}

type BoundarySide = 'north' | 'south' | 'west' | 'east';
type WallOpening = { side: BoundarySide; at: number; width: number };
type WingLink = { side: BoundarySide; at: number; axis: 'x' | 'z'; corridor: ZoneRect; extra?: readonly WallOpening[] };

const WING_LINKS: Record<string, WingLink | undefined> = {
  orchard: {
    side: 'east',
    at: 2.8,
    axis: 'x',
    corridor: { minX: -20, maxX: -16, minZ: 1.25, maxZ: 4.35 },
    extra: [{ side: 'north', at: -28, width: 3.2 }],
  },
  burrows: { side: 'east', at: 21.4, axis: 'x', corridor: { minX: -20, maxX: -15.6, minZ: 19.85, maxZ: 22.95 } },
  mire: {
    side: 'west',
    at: 11.7,
    axis: 'x',
    corridor: { minX: 13.45, maxX: 24, minZ: 10.15, maxZ: 13.25 },
    extra: [{ side: 'south', at: 32, width: 3.2 }],
  },
  cliffs: { side: 'west', at: -5.8, axis: 'x', corridor: { minX: 16, maxX: 24, minZ: -7.35, maxZ: -4.25 } },
  hollow: { side: 'south', at: -4.35, axis: 'z', corridor: { minX: -5.9, maxX: -2.8, minZ: -30, maxZ: -27.7 } },
  bellmead: { side: 'north', at: 0, axis: 'z', corridor: { minX: -1.6, maxX: 1.6, minZ: 26.6, maxZ: 28.2 } },
  saltglass: { side: 'north', at: 32, axis: 'z', corridor: { minX: 30.4, maxX: 33.6, minZ: 22, maxZ: 23.2 } },
  hush: { side: 'south', at: -28, axis: 'z', corridor: { minX: -29.6, maxX: -26.4, minZ: -3.2, maxZ: 2 } },
};

const WING_FLOOR_COLORS: Record<string, string> = {
  morning: '#91ad72',
  dusk: '#687452',
  moonlit: '#343b58',
  sunshower: '#78a58c',
};

const WING_PROP_TINTS: Record<string, number> = {
  morning: 0xfff0c8,
  dusk: 0xd8cda8,
  moonlit: 0xb8c8ff,
  sunshower: 0xd8fff0,
};

function insideRect(x: number, z: number, rect: ZoneRect): boolean {
  return x >= rect.minX && x <= rect.maxX && z >= rect.minZ && z <= rect.maxZ;
}

function around(x: number, z: number, r: number): ZoneRect {
  return { minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r };
}

function addBoundaryWall(
  scene: THREE.Scene,
  walls: AABB[],
  rect: ZoneRect,
  side: BoundarySide,
  openings: readonly WallOpening[],
  mat: THREE.Material,
): void {
  const horizontal = side === 'north' || side === 'south';
  const start = horizontal ? rect.minX - 0.28 : rect.minZ - 0.28;
  const end = horizontal ? rect.maxX + 0.28 : rect.maxZ + 0.28;
  const fixed = side === 'north' ? rect.minZ : side === 'south' ? rect.maxZ : side === 'west' ? rect.minX : rect.maxX;
  const addSegment = (from: number, to: number): void => {
    if (to - from < 0.05) return;
    if (horizontal) addWall(scene, walls, (from + to) * 0.5, fixed, to - from, 0.55, 0.9, mat);
    else addWall(scene, walls, fixed, (from + to) * 0.5, 0.55, to - from, 0.9, mat);
  };
  const cuts = openings
    .filter((opening) => opening.side === side)
    .map((opening) => ({ start: opening.at - opening.width * 0.5, end: opening.at + opening.width * 0.5 }))
    .sort((a, b) => a.start - b.start);
  if (cuts.length === 0) {
    addSegment(start, end);
    return;
  }
  let cursor = start;
  for (const cut of cuts) {
    addSegment(cursor, cut.start);
    cursor = Math.max(cursor, cut.end);
  }
  addSegment(cursor, end);
}

function addWingShell(
  scene: THREE.Scene,
  walls: AABB[],
  zone: ZoneDef,
  link: WingLink,
  floorMat: THREE.Material,
  wallMat: THREE.Material,
  plinthMat: THREE.Material,
): void {
  const { rect } = zone;
  const width = rect.maxX - rect.minX;
  const depth = rect.maxZ - rect.minZ;
  const cx = (rect.minX + rect.maxX) * 0.5;
  const cz = (rect.minZ + rect.maxZ) * 0.5;
  const plinth = shade(new THREE.Mesh(new THREE.BoxGeometry(width, 1.1, depth), plinthMat), false);
  plinth.position.set(cx, -0.56, cz);
  scene.add(plinth);
  const floor = shade(new THREE.Mesh(new THREE.PlaneGeometry(width, depth), floorMat), false);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(cx, 0.004, cz);
  scene.add(floor);
  const sides: readonly BoundarySide[] = ['north', 'south', 'west', 'east'];
  const openings: WallOpening[] = [{ side: link.side, at: link.at, width: 3.1 }, ...(link.extra ?? [])];
  for (const side of sides) addBoundaryWall(scene, walls, rect, side, openings, wallMat);

  const corridor = link.corridor;
  const corridorWidth = corridor.maxX - corridor.minX;
  const corridorDepth = corridor.maxZ - corridor.minZ;
  const corridorX = (corridor.minX + corridor.maxX) * 0.5;
  const corridorZ = (corridor.minZ + corridor.maxZ) * 0.5;
  const corridorPlinth = shade(new THREE.Mesh(new THREE.BoxGeometry(corridorWidth, 1.0, corridorDepth), plinthMat), false);
  corridorPlinth.position.set(corridorX, -0.51, corridorZ);
  scene.add(corridorPlinth);
  const corridorFloor = shade(new THREE.Mesh(new THREE.PlaneGeometry(corridorWidth, corridorDepth), floorMat), false);
  corridorFloor.rotation.x = -Math.PI / 2;
  corridorFloor.position.set(corridorX, 0.006, corridorZ);
  scene.add(corridorFloor);
  if (link.axis === 'x') {
    addWall(scene, walls, corridorX, corridor.minZ, corridorWidth + 0.5, 0.45, 0.95, wallMat);
    addWall(scene, walls, corridorX, corridor.maxZ, corridorWidth + 0.5, 0.45, 0.95, wallMat);
  } else {
    addWall(scene, walls, corridor.minX, corridorZ, 0.45, corridorDepth + 0.5, 0.95, wallMat);
    addWall(scene, walls, corridor.maxX, corridorZ, 0.45, corridorDepth + 0.5, 0.95, wallMat);
  }
}

function buildVeilBarrier(
  scene: THREE.Scene,
  atmo: AtmosphereUniforms,
  id: string,
  x: number,
  z: number,
  axis: 'x' | 'z',
): VeilBarrier {
  const bars = new THREE.Group();
  const mat = toonMaterial('#837aaa', { rim: 0.34, atmo });
  for (let i = 0; i < 7; i++) {
    const bar = shade(new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.55, 0.14), mat));
    const offset = (i - 3) * 0.45;
    bar.position.set(axis === 'z' ? offset : 0, 0.78, axis === 'x' ? offset : 0);
    bars.add(bar);
  }
  bars.position.set(x, 0, z);
  scene.add(bars);
  const box = axis === 'x'
    ? { minX: x - 0.32, maxX: x + 0.32, minZ: z - 1.55, maxZ: z + 1.55 }
    : { minX: x - 1.55, maxX: x + 1.55, minZ: z - 0.32, maxZ: z + 0.32 };
  return { id, x, z, bars, box, open: false };
}

function buildArenaLocks(scene: THREE.Scene, atmo: AtmosphereUniforms): Record<string, VeilBarrier> {
  const locks: Record<string, VeilBarrier> = {};
  const doors = [
    ['gale', 7.65, 18.35],
    ['burrows', -20, 21.4],
    ['mire', 24, 11.7],
    ['cliffs', 24, -5.8],
  ] as const;
  for (const [area, x, z] of doors) {
    const lock = buildVeilBarrier(scene, atmo, `arena-${area}`, x, z, 'x');
    lock.open = true;
    lock.bars.visible = false;
    locks[area] = lock;
  }
  return locks;
}

function addWingGates(
  scene: THREE.Scene,
  zone: ZoneDef,
  link: WingLink,
  atmo: AtmosphereUniforms,
  water: Circle[],
  soft: SoftPatch[],
  gaps: GapCircle[],
  launches: { x: number; z: number }[],
): VeilBarrier[] {
  const barriers: VeilBarrier[] = [];
  for (const gate of WING_GATES) {
    if (gate.zone !== zone.id) continue;
    if (gate.kind === 'water') {
      water.push({ x: gate.x, z: gate.z, r: gate.r });
      const bed = new THREE.Mesh(new THREE.CircleGeometry(gate.r + 0.18, 24), toonMaterial('#244752', { rim: 0.05, atmo }));
      bed.rotation.x = -Math.PI / 2;
      bed.position.set(gate.x, 0.018, gate.z);
      scene.add(bed);
      const poolGeo = new THREE.CircleGeometry(gate.r + 0.18, 28);
      poolGeo.rotateX(-Math.PI / 2);
      const pool = new THREE.Mesh(poolGeo, waterMaterial(atmo, gate.x, gate.z, gate.r + 0.18));
      pool.position.set(gate.x, 0.085, gate.z);
      pool.renderOrder = 1;
      scene.add(pool);
    } else if (gate.kind === 'soil') {
      soft.push({ id: `${zone.id}-gate`, x: gate.x, z: gate.z, r: gate.r, crumble: false });
      const mound = shade(new THREE.Mesh(new THREE.SphereGeometry(gate.r, 12, 8), toonMaterial('#896145', { rim: 0.2, atmo })));
      mound.scale.set(1.1, 0.36, 1.1);
      mound.position.set(gate.x, 0.16, gate.z);
      scene.add(mound);
    } else if (gate.kind === 'gap') {
      gaps.push({ x: gate.x, z: gate.z, r: gate.r, wing: true });
      const disc = new THREE.Mesh(new THREE.CircleGeometry(gate.r + 0.15, 20), toonMaterial('#182231', { rim: 0.04, atmo }));
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(gate.x, 0.025, gate.z);
      scene.add(disc);
      const launchMat = toonMaterial('#d4c396', { rim: 0.28, atmo });
      for (const side of [-1, 1]) {
        const x = gate.x + (link.axis === 'x' ? side * 2.1 : 0);
        const z = gate.z + (link.axis === 'z' ? side * 2.1 : 0);
        launches.push({ x, z });
        const stone = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.52, 0.26, 8), launchMat));
        stone.position.set(x, 0.14, z);
        scene.add(stone);
      }
    } else {
      barriers.push(buildVeilBarrier(scene, atmo, zone.id, gate.x, gate.z, link.axis));
    }
  }
  return barriers;
}

function buildWingSetPiece(
  scene: THREE.Scene,
  selected: THREE.Object3D[],
  blocks: Circle[],
  atmo: AtmosphereUniforms,
  kind: string,
  x: number,
  z: number,
): void {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  if (kind === 'windfall_apple') {
    const trunk = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.86, 3.7, 7), toonMaterial('#815638', { rim: 0.2, atmo })));
    trunk.position.y = 1.85;
    group.add(trunk);
    const canopyGeo = new THREE.IcosahedronGeometry(1.35, 1);
    const canopyMat = toonMaterial('#6f9c52', { rim: 0.22, atmo });
    for (const [cx, cy, cz, scale] of [[0, 4.0, 0, 1.25], [-1.05, 3.65, 0.3, 0.9], [0.95, 3.7, -0.35, 0.95]] as const) {
      const crown = shade(new THREE.Mesh(canopyGeo, canopyMat));
      crown.position.set(cx, cy, cz);
      crown.scale.setScalar(scale);
      group.add(crown);
    }
    const fruit = new THREE.InstancedMesh(new THREE.SphereGeometry(0.18, 7, 5), toonMaterial('#f2bd4e', { rim: 0.3, atmo }), 9);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 9; i++) {
      const angle = (i / 9) * Math.PI * 2;
      dummy.position.set(Math.cos(angle) * (1.0 + (i % 2) * 0.55), 3.15 + (i % 3) * 0.48, Math.sin(angle) * 1.1);
      dummy.updateMatrix();
      fruit.setMatrixAt(i, dummy.matrix);
    }
    fruit.instanceMatrix.needsUpdate = true;
    group.add(fruit);
    const hazard = new THREE.Mesh(new THREE.TorusGeometry(2.45, 0.055, 6, 32), emissiveCrystalMaterial('#ffd270', '#ff9e45', 0.8));
    hazard.rotation.x = Math.PI / 2;
    hazard.position.y = 0.055;
    group.add(hazard);
    blocks.push({ x, z, r: 0.88 });
  } else if (kind === 'warren_mounds') {
    const moundPositions = [[0, 0, 1.35], [-1.75, 0.7, 0.9], [1.65, 0.75, 0.85], [-1.1, -1.35, 0.72], [1.25, -1.2, 0.68]] as const;
    const mounds = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 7), toonMaterial('#7e6549', { rim: 0.18, atmo }), moundPositions.length);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < moundPositions.length; i++) {
      const [mx, mz, scale] = moundPositions[i];
      dummy.position.set(mx, 0.05, mz);
      dummy.scale.set(scale, scale * 0.48, scale * 0.86);
      dummy.updateMatrix();
      mounds.setMatrixAt(i, dummy.matrix);
      blocks.push({ x: x + mx, z: z + mz, r: scale * 0.55 });
    }
    mounds.instanceMatrix.needsUpdate = true;
    mounds.castShadow = true;
    mounds.receiveShadow = true;
    group.add(mounds);
    const door = shade(new THREE.Mesh(new THREE.CircleGeometry(0.56, 18), toonMaterial('#5686a6', { rim: 0.28, atmo })), false);
    door.position.set(0, 0.61, -1.16);
    group.add(door);
    const frame = shade(new THREE.Mesh(new THREE.TorusGeometry(0.59, 0.07, 6, 20), toonMaterial('#b99a6a', { rim: 0.2, atmo })), false);
    frame.position.copy(door.position);
    group.add(frame);
  } else if (kind === 'reflecting_pool') {
    const bed = new THREE.Mesh(new THREE.CircleGeometry(2.45, 30), toonMaterial('#202b46', { rim: 0.08, atmo }));
    bed.rotation.x = -Math.PI / 2;
    bed.position.y = 0.018;
    group.add(bed);
    const poolGeo = new THREE.CircleGeometry(2.35, 32);
    poolGeo.rotateX(-Math.PI / 2);
    const pool = new THREE.Mesh(poolGeo, waterMaterial(atmo, x, z, 2.35));
    pool.position.y = 0.075;
    pool.renderOrder = 1;
    group.add(pool);
    const rim = shade(new THREE.Mesh(new THREE.TorusGeometry(2.46, 0.12, 7, 30), toonMaterial('#65718a', { rim: 0.22, atmo })), false);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.06;
    group.add(rim);
    const stars = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.11, 0), emissiveCrystalMaterial('#d8ebff', '#94bfff', 1.8), 7);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 7; i++) {
      const angle = (i / 7) * Math.PI * 2;
      dummy.position.set(Math.cos(angle) * 2.75, 0.28 + (i % 2) * 0.18, Math.sin(angle) * 2.75);
      dummy.updateMatrix();
      stars.setMatrixAt(i, dummy.matrix);
    }
    stars.instanceMatrix.needsUpdate = true;
    group.add(stars);
    blocks.push({ x, z, r: 2.28 });
  } else if (kind === 'kite_ledge') {
    const ledge = shade(new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.22, 3.4), toonMaterial('#9da88e', { rim: 0.16, atmo })), false);
    ledge.position.y = 0.1;
    group.add(ledge);
    const poleMat = toonMaterial('#806044', { rim: 0.2, atmo });
    const kiteMat = toonMaterial('#e68a68', { rim: 0.32, atmo });
    for (const [px, pz, height] of [[-1.5, 0.5, 2.8], [0, -0.55, 3.5], [1.45, 0.65, 2.55]] as const) {
      const pole = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, height, 6), poleMat));
      pole.position.set(px, height * 0.5 + 0.2, pz);
      group.add(pole);
      const kite = shade(new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), kiteMat), false);
      kite.scale.set(0.85, 1.3, 0.16);
      kite.position.set(px + 0.35, height + 0.35, pz);
      group.add(kite);
      blocks.push({ x: x + px, z: z + pz, r: 0.18 });
    }
  } else if (kind === 'ember_circle') {
    const hearth = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.86, 1.8, 7), toonMaterial('#594536', { rim: 0.18, atmo })));
    hearth.position.y = 0.9;
    group.add(hearth);
    const bowlMat = toonMaterial('#7c6858', { rim: 0.2, atmo });
    const flameMat = emissiveCrystalMaterial('#ffd080', '#ff683d', 2.2);
    const bowls = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.3, 0.24, 0.42, 7), bowlMat, 6);
    const flames = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.19, 0), flameMat, 6);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      const bx = Math.cos(angle) * 2.2;
      const bz = Math.sin(angle) * 2.2;
      dummy.position.set(bx, 0.22, bz);
      dummy.updateMatrix();
      bowls.setMatrixAt(i, dummy.matrix);
      dummy.position.y = 0.62;
      dummy.updateMatrix();
      flames.setMatrixAt(i, dummy.matrix);
      blocks.push({ x: x + bx, z: z + bz, r: 0.32 });
    }
    bowls.instanceMatrix.needsUpdate = true;
    flames.instanceMatrix.needsUpdate = true;
    bowls.castShadow = true;
    group.add(bowls, flames);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.05, 6, 30), emissiveCrystalMaterial('#ffbc71', '#ff623d', 0.9));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.05;
    group.add(ring);
    blocks.push({ x, z, r: 0.75 });
  } else if (kind === 'milkweed_bell') {
    const post = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 2.4, 6), toonMaterial('#c4a15a', { rim: 0.2, atmo })));
    post.position.y = 1.2;
    const bell = shade(new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.48, 8), toonMaterial('#f2d56a', { rim: 0.32, atmo })));
    bell.position.y = 2.15;
    const leafMat = toonMaterial('#8fbf58', { rim: 0.22, atmo });
    for (const [lx, lz] of [[0.7, 0.2], [-0.55, 0.45], [0.15, -0.7]] as const) {
      const leaf = shade(new THREE.Mesh(new THREE.SphereGeometry(0.28, 7, 5), leafMat), false);
      leaf.position.set(lx, 0.7, lz);
      leaf.scale.set(1.3, 0.45, 0.9);
      group.add(leaf);
    }
    group.add(post, bell);
    blocks.push({ x, z, r: 0.28 });
  } else if (kind === 'salt_mirror') {
    const disc = shade(new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.08, 20), toonMaterial('#d8fbff', { rim: 0.4, atmo })), false);
    disc.position.y = 0.9;
    const stand = shade(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.9, 0.7), toonMaterial('#efe8dc', { rim: 0.16, atmo })));
    stand.position.y = 0.45;
    const salt = shade(new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.08, 6, 24), toonMaterial('#f7f1e4', { rim: 0.2, atmo })), false);
    salt.rotation.x = Math.PI / 2;
    salt.position.y = 0.06;
    group.add(disc, stand, salt);
    blocks.push({ x, z, r: 0.4 });
  } else if (kind === 'hush_stones') {
    const moss = toonMaterial('#3f6a4c', { rim: 0.18, atmo });
    const stoneMat = toonMaterial('#6d7a72', { rim: 0.14, atmo });
    const mound = shade(new THREE.Mesh(new THREE.SphereGeometry(0.7, 10, 7), moss), false);
    mound.scale.set(1.2, 0.4, 1);
    mound.position.y = 0.16;
    group.add(mound);
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      const stone = shade(new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), stoneMat));
      stone.position.set(Math.cos(angle) * 1.35, 0.16, Math.sin(angle) * 1.35);
      group.add(stone);
      blocks.push({ x: x + Math.cos(angle) * 1.35, z: z + Math.sin(angle) * 1.35, r: 0.24 });
    }
    blocks.push({ x, z, r: 0.55 });
  }
  scene.add(group);
  selected.push(group);
}

function buildWings(
  scene: THREE.Scene,
  selected: THREE.Object3D[],
  atmo: AtmosphereUniforms,
  seed: number,
  walls: AABB[],
  blocks: Circle[],
  relics: SecretRelic[],
  water: Circle[],
  soft: SoftPatch[],
  gaps: GapCircle[],
  launches: { x: number; z: number }[],
  enemySpawns: EnemySpawn[],
): { veilBarriers: VeilBarrier[]; propLayers: PropLayer[] } {
  const veilBarriers: VeilBarrier[] = [];
  const propLayers: PropLayer[] = [];
  const relicCoreGeo = new THREE.OctahedronGeometry(0.24, 0);
  const relicHaloGeo = new THREE.TorusGeometry(0.32, 0.04, 6, 18);
  const relicCoreMat = emissiveCrystalMaterial('#ffe894', '#ffca44', 3.4);
  const relicHaloMat = emissiveCrystalMaterial('#fff6d1', '#ffd66b', 2.0);
  let relicId = 5;
  let wingIndex = 0;
  for (const zone of ZONES) {
    const link = WING_LINKS[zone.id];
    if (!link) continue;
    const palette = PALETTES[zone.id];
    const floorMat = toonMaterial(palette?.floor ?? WING_FLOOR_COLORS[zone.mood] ?? '#758665', { rim: 0.18, atmo });
    const wallMat = toonMaterial(palette?.wall ?? (zone.mood === 'moonlit' ? '#50566f' : '#9b9d79'), { rim: 0.18, atmo });
    const plinthMat = toonMaterial(palette?.plinth ?? (zone.mood === 'moonlit' ? '#30364c' : '#716c55'), { rim: 0.08, atmo });
    addWingShell(scene, walls, zone, link, floorMat, wallMat, plinthMat);
    veilBarriers.push(...addWingGates(scene, zone, link, atmo, water, soft, gaps, launches));

    const keepOut: ZoneRect[] = [link.corridor];
    for (const gate of WING_GATES) {
      if (gate.zone === zone.id) keepOut.push(around(gate.x, gate.z, gate.r + 1.15));
    }
    for (const spawn of WING_SPAWNS) {
      if (insideRect(spawn.x, spawn.z, zone.rect)) keepOut.push(around(spawn.x, spawn.z, 1.3));
    }
    for (const spawn of CONTENT_SPAWNS) {
      if (insideRect(spawn.x, spawn.z, zone.rect)) keepOut.push(around(spawn.x, spawn.z, 1.3));
    }
    for (const shrine of SHRINES) {
      if (shrine.id === zone.id) keepOut.push(around(shrine.x, shrine.z, 1.9));
    }
    if (zone.secret) keepOut.push(around(zone.secret.x, zone.secret.z, 1.25));

    for (const piece of WING_SETPIECES) {
      if (piece.zone !== zone.id) continue;
      keepOut.push(around(piece.x, piece.z, 3.0));
      buildWingSetPiece(scene, selected, blocks, atmo, piece.kind, piece.x, piece.z);
    }

    if (zone.secret) {
      const relic = new THREE.Group();
      const core = new THREE.Mesh(relicCoreGeo, relicCoreMat);
      core.position.y = 0.58;
      const halo = new THREE.Mesh(relicHaloGeo, relicHaloMat);
      halo.position.y = 0.58;
      relic.add(core, halo);
      relic.position.set(zone.secret.x, 0, zone.secret.z);
      scene.add(relic);
      selected.push(relic);
      relics.push({ id: relicId++, name: `${zone.name} Relic`, x: zone.secret.x, z: zone.secret.z, taken: false, mesh: relic });
    }

    const inset = 0.85;
    const placements = scatter({
      bounds: {
        minX: zone.rect.minX + inset,
        maxX: zone.rect.maxX - inset,
        minZ: zone.rect.minZ + inset,
        maxZ: zone.rect.maxZ - inset,
      },
      keepOut,
      kinds: kitFor(zone.id),
      seed: seed ^ Math.imul(wingIndex + 1, 0x45d9f3b),
    });
    const layer = buildPropLayer(placements, { tint: palette?.propTint ?? WING_PROP_TINTS[zone.mood] ?? 0xffffff, lightBudget: 2 });
    scene.add(layer.group);
    blocks.push(...layer.solids);
    propLayers.push(layer);
    wingIndex++;
  }
  enemySpawns.push(...WING_SPAWNS, ...CONTENT_SPAWNS);
  return { veilBarriers, propLayers };
}

function wingGrassClear(zone: ZoneDef, x: number, z: number): boolean {
  for (const gate of WING_GATES) {
    if (gate.zone === zone.id && Math.hypot(x - gate.x, z - gate.z) < gate.r + 1.15) return false;
  }
  for (const spawn of WING_SPAWNS) {
    if (insideRect(spawn.x, spawn.z, zone.rect) && Math.hypot(x - spawn.x, z - spawn.z) < 1.15) return false;
  }
  for (const spawn of CONTENT_SPAWNS) {
    if (insideRect(spawn.x, spawn.z, zone.rect) && Math.hypot(x - spawn.x, z - spawn.z) < 1.15) return false;
  }
  for (const piece of WING_SETPIECES) {
    if (piece.zone === zone.id && Math.hypot(x - piece.x, z - piece.z) < 2.8) return false;
  }
  for (const shrine of SHRINES) {
    if (shrine.id === zone.id && Math.hypot(x - shrine.x, z - shrine.z) < 1.55) return false;
  }
  if (zone.secret && Math.hypot(x - zone.secret.x, z - zone.secret.z) < 1.1) return false;
  return true;
}

export function buildWorld(
  scene: THREE.Scene,
  selected: THREE.Object3D[],
  atmo: AtmosphereUniforms,
  initialMood: MoodSpec,
  seed: number,
): World {
  const hemi = new THREE.HemisphereLight(initialMood.hemiSky, initialMood.hemiGround, initialMood.hemiIntensity);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(initialMood.sunColor, initialMood.sunIntensity);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.00025;
  sun.shadow.normalBias = 0.038;
  sun.shadow.radius = 2.6;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 56;
  const span = 44;
  sun.shadow.camera.left = -span;
  sun.shadow.camera.right = span;
  sun.shadow.camera.top = span;
  sun.shadow.camera.bottom = -span;
  scene.add(sun);
  scene.add(sun.target);

  const cream = toonMaterial('#f4e8d4', { rim: 0.2, atmo });
  const dark = toonMaterial('#e1d0b6', { rim: 0.2, atmo });
  const moss = toonMaterial('#ccd9bb', { rim: 0.22, atmo });
  const plinthMat = toonMaterial('#dfc9aa', { rim: 0.1, atmo });

  // Diorama tabletop plinths (central ruin + West Charm Grove wing + East Watchtower wing)
  const mainPlinth = shade(new THREE.Mesh(new THREE.BoxGeometry(20.6, 1.35, 42.6), plinthMat), false);
  mainPlinth.position.set(0.2, -0.68, -3.4);
  scene.add(mainPlinth);

  const westPlinth = shade(new THREE.Mesh(new THREE.BoxGeometry(8.6, 1.35, 9.4), plinthMat), false);
  westPlinth.position.set(-12.6, -0.68, 2.8);
  scene.add(westPlinth);

  const eastPlinth = shade(new THREE.Mesh(new THREE.BoxGeometry(8.6, 1.35, 9.4), plinthMat), false);
  eastPlinth.position.set(12.6, -0.68, -5.8);
  scene.add(eastPlinth);

  const alcovePlinth = shade(new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.35, 5.4), plinthMat), false);
  alcovePlinth.position.set(11.1, -0.68, 11.7);
  scene.add(alcovePlinth);

  // Unified painterly diorama ground plane across main + wings
  const groundMat = groundMaterial(atmo);
  const groundMain = shade(new THREE.Mesh(new THREE.PlaneGeometry(19.6, 41.6), groundMat), false);
  groundMain.rotation.x = -Math.PI / 2;
  groundMain.position.set(0.2, 0, -3.4);
  scene.add(groundMain);

  const groundWest = shade(new THREE.Mesh(new THREE.PlaneGeometry(8.0, 8.8), groundMat), false);
  groundWest.rotation.x = -Math.PI / 2;
  groundWest.position.set(-12.6, 0.002, 2.8);
  scene.add(groundWest);

  const groundEast = shade(new THREE.Mesh(new THREE.PlaneGeometry(8.0, 8.8), groundMat), false);
  groundEast.rotation.x = -Math.PI / 2;
  groundEast.position.set(12.6, 0.002, -5.8);
  scene.add(groundEast);

  const groundAlcove = shade(new THREE.Mesh(new THREE.PlaneGeometry(5.0, 4.8), groundMat), false);
  groundAlcove.rotation.x = -Math.PI / 2;
  groundAlcove.position.set(11.1, 0.002, 11.7);
  scene.add(groundAlcove);

  const walls: AABB[] = [];

  // --- OUTER PERIMETER WALLS ---
  // South end wall, split for the Lantern Fen arch. North end wall stays shut.
  addWall(scene, walls, -5.4, 15.85, 7.4, 0.9, 1.35, cream);
  addWall(scene, walls, 5.4, 15.85, 7.4, 0.9, 1.35, cream);
  addArch(scene, 0, 15.85, 0, 3.4, moss);
  // North wall split for the sight door into the Gloam Pocket.
  addWall(scene, walls, -7.15, -22.75, 3.9, 0.9, 1.5, dark);
  addWall(scene, walls, 2.8, -22.75, 12.6, 0.9, 1.5, dark);

  // West spine wall (split at z = 1.4..4.2 for West Charm Grove arch)
  addWall(scene, walls, -8.7, 10.1, 0.9, 12.0, 1.35, cream); // z: 4.1 .. 16.1
  addWall(scene, walls, -8.7, -10.6, 0.9, 24.4, 1.4, dark); // z: -22.8 .. 1.6
  addArch(scene, -8.7, 2.8, Math.PI / 2, 2.8, moss);

  // West Charm Grove perimeter walls (x: -16.0..-8.7, z: -1.1..6.7)
  addWall(scene, walls, -12.4, 6.65, 7.6, 0.8, 1.3, moss);
  addWall(scene, walls, -12.4, -1.05, 7.6, 0.8, 1.25, cream);
  addWall(scene, walls, -16.0, -0.05, 0.85, 2.7, 1.45, dark);
  addWall(scene, walls, -16.0, 5.65, 0.85, 2.7, 1.45, dark);

  // East spine wall:
  // South segment below Blossom Alcove (z: 13.0..16.1)
  addWall(scene, walls, 8.7, 14.55, 0.9, 3.0, 1.15, moss);
  // Middle segment between Blossom Alcove (z=10.3) and East Watchtower arch (z=-4.5)
  addWall(scene, walls, 8.7, 2.9, 0.9, 14.8, 1.3, cream); // z: -4.5 .. 10.3
  // North segment above East Watchtower arch (z=-7.1) to north wall (-22.8)
  addWall(scene, walls, 8.7, -14.95, 0.9, 15.7, 1.35, dark); // z: -22.8 .. -7.1
  addArch(scene, 8.7, -5.8, Math.PI / 2, 2.8, cream);

  // East Blossom Alcove walls (behind secret cracked wall at x=8.7, z=10.3..13.0)
  addWall(scene, walls, 11.1, 9.95, 5.0, 0.75, 1.1, moss);
  addWall(scene, walls, 11.1, 13.45, 5.0, 0.75, 1.15, cream);
  addWall(scene, walls, 13.45, 9.875, 0.75, 0.55, 1.25, dark);
  addWall(scene, walls, 13.45, 13.525, 0.75, 0.55, 1.25, dark);

  // East Watchtower perimeter walls (x: 8.7..16.0, z: -9.7..-1.9)
  addWall(scene, walls, 12.4, -1.95, 7.6, 0.8, 1.25, cream);
  addWall(scene, walls, 12.4, -9.65, 7.6, 0.8, 1.35, dark);
  addWall(scene, walls, 16.0, -8.7, 0.85, 2.6, 1.45, moss);
  addWall(scene, walls, 16.0, -2.9, 0.85, 2.6, 1.45, moss);

  // --- ROOM DIVIDERS WITH ARCHES ---
  addWall(scene, walls, -5.15, 7.25, 6.5, 0.8, 1.2, cream);
  addWall(scene, walls, 5.15, 7.25, 6.5, 0.8, 1.95, dark);
  addArch(scene, 0, 7.25, 0, 3.8, dark);

  addWall(scene, walls, -5.15, -1.45, 6.5, 0.8, 1.5, dark);
  addWall(scene, walls, 5.15, -1.45, 6.5, 0.8, 0.95, moss);
  addArch(scene, 0, -1.45, 0, 3.8, cream);

  // Northern Gate Wall
  addWall(scene, walls, -4.85, -11.25, 7.5, 0.85, 1.75, dark);
  addWall(scene, walls, 4.85, -11.25, 7.5, 0.85, 1.75, dark);
  addArch(scene, 0, -11.25, 0, 2.7, dark);

  // Fallen ruin drum cover in the glade
  const drum = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 2.1, 8), dark));
  drum.rotation.z = Math.PI / 2;
  drum.rotation.y = 0.35;
  drum.position.set(3.65, 0.42, 1.15);
  scene.add(drum);
  walls.push({ minX: 2.55, maxX: 4.75, minZ: 0.55, maxZ: 1.75 });

  // --- WHISPERING POND (TSL CAUSTICS + SHORE FOAM + BOBBING LILY PADS) ---
  const pondX = -2.65;
  const pondZ = 3.6;
  const pondR = 1.66;
  const blocks: Circle[] = [{ x: pondX, z: pondZ, r: 1.48 }];

  // Recessed pond bed underneath transparent caustic water
  const pondBed = new THREE.Mesh(new THREE.CircleGeometry(pondR, 28), toonMaterial('#2d5a66', { rim: 0, atmo }));
  pondBed.rotation.x = -Math.PI / 2;
  pondBed.position.set(pondX, 0.015, pondZ);
  scene.add(pondBed);

  const pondGeo = new THREE.CircleGeometry(pondR, 36);
  pondGeo.rotateX(-Math.PI / 2);
  const pond = new THREE.Mesh(pondGeo, waterMaterial(atmo, pondX, pondZ, pondR));
  pond.position.set(pondX, 0.085, pondZ);
  pond.renderOrder = 1;
  scene.add(pond);

  const rim = shade(new THREE.Mesh(new THREE.TorusGeometry(pondR + 0.08, 0.13, 8, 28), cream), false);
  rim.rotation.x = Math.PI / 2;
  rim.position.set(pondX, 0.08, pondZ);
  scene.add(rim);

  const lilyPads: { mesh: THREE.Mesh; baseY: number; phase: number }[] = [];
  const padMat = toonMaterial('#68b878', { rim: 0.25, atmo });
  const lotusMat = pulseMaterial('#ffbed6', '#ffdce8', 0.45);
  for (const [ox, oz, sc, ph, hasFlower] of [
    [0.52, -0.35, 0.3, 0.4, true],
    [-0.52, 0.38, 0.25, 1.8, false],
    [0.18, 0.62, 0.22, 3.1, true],
    [-0.65, -0.45, 0.19, 4.7, false],
  ] as const) {
    const pad = shade(new THREE.Mesh(new THREE.CylinderGeometry(sc, sc * 0.9, 0.03, 10), padMat), false);
    pad.position.set(pondX + ox, 0.105, pondZ + oz);
    if (hasFlower) {
      const lotus = new THREE.Mesh(new THREE.OctahedronGeometry(sc * 0.38, 0), lotusMat);
      lotus.position.y = 0.06;
      pad.add(lotus);
    }
    scene.add(pad);
    lilyPads.push({ mesh: pad, baseY: 0.105, phase: ph });
  }

  // --- BOSS SANCTUARY COLUMNS ---
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const x = Math.sin(a) * 5.45;
    const z = TUNE.boss.homeZ + Math.cos(a) * 5.45;
    if (z > -14.2) continue;
    const col = new THREE.Group();
    const base = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.56, 0.24, 8), cream));
    base.position.y = 0.12;
    const shaft = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.34, 1.5, 8), cream));
    shaft.position.y = 0.92;
    const cap = shade(new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.2, 0.74), dark));
    cap.position.y = 1.75;
    col.add(base, shaft, cap);
    col.position.set(x, 0, z);
    scene.add(col);
    blocks.push({ x, z, r: 0.52 });
  }

  // --- DECORATIVE OUTER HILLS & LANTERNS ---
  const hillGeo = new THREE.ConeGeometry(1, 1.65, 6);
  hillGeo.translate(0, 0.82, 0);
  const hillMat = toonMaterial('#cde9bd', { rim: 0.18, atmo });
  for (const [hx, hz, hs] of [
    [-10.4, 16.5, 2.5],
    [10.2, 16.2, 2.2],
    [-17.2, 2.8, 2.3],
    [17.2, -5.8, 2.4],
    [-10.4, -22.2, 2.8],
    [10.4, -21.8, 2.3],
    [0, -24.5, 3.2],
  ] as const) {
    const hill = shade(new THREE.Mesh(hillGeo, hillMat), false);
    hill.position.set(hx, 0, hz);
    hill.scale.setScalar(hs);
    scene.add(hill);
  }

  const lanternGlows: THREE.Mesh[] = [];
  const lanternGlowMat = emissiveCrystalMaterial('#fff2c4', '#ffd878', 2.2);
  for (const [lx, lz] of [
    [-2.0, 14.3],
    [2.0, 14.3],
    [-4.5, 4.9],
    [-10.0, 4.7],
    [10.0, -3.9],
    [-2.1, -10.3],
    [2.1, -10.3],
    [-3.5, -13.2],
    [3.5, -13.2],
  ] as const) {
    addLantern(scene, lx, lz, dark, lanternGlowMat, lanternGlows);
  }

  // --- VOLUMETRIC GOD-RAY SUNBEAMS & DRIFTING MIST ---
  const shaftGeo = new THREE.CylinderGeometry(0.48, 1.35, 11.5, 16, 1, true);
  shaftGeo.translate(0, 5.75, 0);
  const shaftMat = volumetricShaftMaterial(atmo);
  const shafts: THREE.Mesh[] = [];
  for (const [sx, sz, scale] of [
    [-3.2, 11.2, 0.95],
    [pondX, pondZ, 1.1],
    [-12.6, 2.8, 0.95],
    [0.0, -7.2, 1.0],
    [12.6, -5.8, 0.95],
    [0.0, -17.4, 1.25],
  ] as const) {
    const beam = new THREE.Mesh(shaftGeo, shaftMat);
    beam.position.set(sx, 0.05, sz);
    beam.scale.set(scale, 1, scale);
    beam.renderOrder = 4;
    scene.add(beam);
    shafts.push(beam);
  }

  const mistGeo = new THREE.PlaneGeometry(7.2, 7.2);
  mistGeo.rotateX(-Math.PI / 2);
  const mistMat = groundMistMaterial(atmo);
  for (const [mx, mz, sc] of [
    [pondX, pondZ, 1.0],
    [-12.6, 2.8, 1.1],
    [12.6, -5.8, 1.1],
    [0.0, -17.4, 1.65],
    [11.2, 11.7, 0.72],
  ] as const) {
    const m = new THREE.Mesh(mistGeo, mistMat);
    m.position.set(mx, 0.14, mz);
    m.scale.setScalar(sc);
    m.renderOrder = 2;
    scene.add(m);
  }

  // --- FOLIAGE & GPU-INSTANCED COMPUTE-DRIVEN INTERACTIVE GRASS ---
  const rand = createRng(seed);
  const bushGeo = new THREE.SphereGeometry(0.54, 8, 6);
  bushGeo.translate(0, 0.38, 0);
  const flowerGeo = new THREE.SphereGeometry(0.15, 6, 5);
  flowerGeo.translate(0, 0.16, 0);
  const canopyGeo = new THREE.ConeGeometry(0.92, 1.58, 7);
  canopyGeo.translate(0, 1.48, 0);
  const trunkGeo = new THREE.CylinderGeometry(0.12, 0.16, 0.78, 6);
  trunkGeo.translate(0, 0.39, 0);

  const inWalkableZone = (x: number, z: number): boolean => {
    const inMain = x > -7.9 && x < 7.9 && z > -21.9 && z < 15.1;
    const inWest = x > -15.2 && x < -9.3 && z > -0.3 && z < 5.9;
    const inEast = x > 9.3 && x < 15.2 && z > -8.9 && z < -2.7;
    const inAlcove = x > 9.3 && x < 12.7 && z > 10.5 && z < 12.9;
    return inMain || inWest || inEast || inAlcove;
  };

  const clearForFoliage = (x: number, z: number, allowPaths = false): boolean => {
    if (!inWalkableZone(x, z)) return false;
    // Keep wall dividers & arch lanes clean
    if (Math.abs(z - 7.25) < 1.15 || Math.abs(z + 1.45) < 1.15 || Math.abs(z + 11.25) < 1.2) return false;
    if (!allowPaths) {
      if (Math.abs(x) < 2.0 && z < 15.2 && z > -12.0) return false;
      if (Math.abs(z - 2.8) < 1.45 && x < -1.0 && x > -13.6) return false;
      if (Math.abs(z + 5.8) < 1.45 && x > 1.0 && x < 13.6) return false;
    }
    // Pond, boss circle, shrines, spawn, plates, drum
    if (Math.hypot(x - pondX, z - pondZ) < 2.25) return false;
    if (Math.hypot(x, z - TUNE.boss.homeZ) < 4.5) return false;
    if (Math.hypot(x + 12.6, z - 2.8) < 2.25) return false;
    if (Math.hypot(x - 12.6, z + 5.8) < 2.25) return false;
    if (Math.hypot(x, z - 12.6) < 1.8) return false;
    if (Math.hypot(x + 3.7, z + 7.8) < 1.45 || Math.hypot(x - 3.8, z + 8.3) < 1.45) return false;
    if (Math.abs(x - 3.65) < 1.45 && Math.abs(z - 1.15) < 1.05) return false;
    if (Math.hypot(x - 10.6, z - 11.7) < 1.2) return false;
    return true;
  };

  // Voronoi clump centers for lush, natural grass meadows
  const clumps: { x: number; z: number; hue: number; scale: number }[] = [];
  for (let i = 0; i < 65; i++) {
    clumps.push({
      x: -15.5 + rand() * 31.0,
      z: -22.0 + rand() * 37.5,
      hue: rand(),
      scale: 0.78 + rand() * 0.58,
    });
  }

  const grassSpots: GrassSpot[] = [];
  for (let n = 0; n < 4800 && grassSpots.length < 1850; n++) {
    const x = -15.2 + rand() * 30.4;
    const z = -21.8 + rand() * 36.8;
    if (!clearForFoliage(x, z, false)) continue;

    let bestD = 999;
    let best = clumps[0];
    for (let c = 0; c < clumps.length; c++) {
      const dx = x - clumps[c].x;
      const dz = z - clumps[c].z;
      const d = dx * dx + dz * dz;
      if (d < bestD) {
        bestD = d;
        best = clumps[c];
      }
    }
    grassSpots.push({
      x,
      z,
      scale: best.scale * (0.78 + rand() * 0.42),
      phase: rand() * Math.PI * 2,
      hue: Math.min(1, Math.max(0, best.hue + (rand() - 0.5) * 0.22)),
    });
  }
  // Separate RNG so the fen meadow does not reshuffle the seeded garden layout.
  const fenRng = createRng(seed ^ 0x51f0e);
  for (let n = 0; n < 280 && grassSpots.length < 1850 + 64; n++) {
    const x = -6.1 + fenRng() * 12.2;
    const z = 16.9 + fenRng() * 8.8;
    if (Math.abs(z - 21.05) < 1.45) continue;
    if (Math.hypot(x + 4.35, z - 17.55) < 1.15) continue;
    if (Math.hypot(x, z - 23.15) < 1.05) continue;
    grassSpots.push({
      x,
      z,
      scale: 0.72 + fenRng() * 0.48,
      phase: fenRng() * Math.PI * 2,
      hue: 0.42 + fenRng() * 0.2,
    });
  }
  let wingGrassIndex = 0;
  for (const zone of ZONES) {
    if (!WING_LINKS[zone.id]) continue;
    const wingRng = createRng(seed ^ Math.imul(wingGrassIndex + 1, 0x27d4eb2d));
    const target = zone.size === 'grand' ? 72 : 56;
    let added = 0;
    for (let n = 0; n < target * 5 && added < target; n++) {
      const x = zone.rect.minX + 1 + wingRng() * (zone.rect.maxX - zone.rect.minX - 2);
      const z = zone.rect.minZ + 1 + wingRng() * (zone.rect.maxZ - zone.rect.minZ - 2);
      if (!wingGrassClear(zone, x, z)) continue;
      grassSpots.push({
        x,
        z,
        scale: 0.68 + wingRng() * 0.48,
        phase: wingRng() * Math.PI * 2,
        hue: (zone.mood === 'moonlit' ? 0.62 : zone.mood === 'dusk' ? 0.2 : 0.4) + wingRng() * 0.18,
      });
      added++;
    }
    wingGrassIndex++;
  }
  const grass = createGrassSystem(scene, grassSpots, atmo);

  const bushes: { x: number; y: number; z: number; s: number; ry: number }[] = [];
  const flowers: { x: number; y: number; z: number; s: number; ry: number }[] = [];
  for (let n = 0; n < 140 && bushes.length < 22; n++) {
    const x = -14.8 + rand() * 29.6;
    const z = -21.0 + rand() * 35.5;
    if (!clearForFoliage(x, z)) continue;
    bushes.push({ x, y: 0, z, s: 0.72 + rand() * 0.65, ry: rand() * 6 });
  }
  for (let n = 0; n < 240 && flowers.length < 68; n++) {
    const x = -15.0 + rand() * 30.0;
    const z = -21.4 + rand() * 36.0;
    if (!clearForFoliage(x, z)) continue;
    flowers.push({ x, y: 0, z, s: 0.72 + rand() * 0.8, ry: rand() * 6 });
  }
  windField(scene, bushGeo, '#63b572', 0.16, bushes, true, atmo);
  windField(
    scene,
    flowerGeo,
    '#f6b2ca',
    0.28,
    flowers.filter((_, i) => i % 3 === 0),
    false,
    atmo,
  );
  windField(
    scene,
    flowerGeo,
    '#ffe296',
    0.26,
    flowers.filter((_, i) => i % 3 === 1),
    false,
    atmo,
  );
  windField(
    scene,
    flowerGeo,
    '#b5e6ff',
    0.25,
    flowers.filter((_, i) => i % 3 === 2),
    false,
    atmo,
  );

  const trees: { x: number; z: number; s: number }[] = [
    { x: -6.4, z: 13.6, s: 1.18 },
    { x: 6.3, z: 12.8, s: 1.02 },
    { x: -6.6, z: 0.2, s: 1.2 },
    { x: -14.6, z: 5.2, s: 1.15 },
    { x: -10.5, z: 0.1, s: 0.95 },
    { x: 6.4, z: -3.2, s: 1.1 },
    { x: 14.5, z: -3.2, s: 1.16 },
    { x: 10.6, z: -8.4, s: 0.96 },
    { x: -6.2, z: -8.6, s: 1.05 },
    { x: 6.4, z: -16.4, s: 1.22 },
    { x: -5.8, z: -19.9, s: 0.98 },
  ];
  const trunkMat = toonMaterial('#c28c62', { rim: 0.2, atmo });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, trees.length);
  const dummy = new THREE.Object3D();
  const canopySpots = trees.map((t, idx) => {
    dummy.position.set(t.x, 0, t.z);
    dummy.scale.setScalar(t.s);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    trunks.setMatrixAt(idx, dummy.matrix);
    return { x: t.x, y: 0.08, z: t.z, s: t.s, ry: t.s * 1.7 };
  });
  trunks.instanceMatrix.needsUpdate = true;
  trunks.castShadow = true;
  trunks.receiveShadow = true;
  scene.add(trunks);
  windField(scene, canopyGeo, '#73c284', 0.2, canopySpots, true, atmo);

  // --- SUN-STONE PLATES + DIEGETIC GLOWING CONDUITS TO GATE ---
  const plates: Plate[] = [];
  for (const [px, pz] of [
    [-3.7, -7.8],
    [3.8, -8.3],
  ] as const) {
    const pMat = toonMaterial('#f7f1e4', { rim: 0.3, atmo });
    const mesh = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.82, 0.18, 18), pMat));
    mesh.position.set(px, 0.1, pz);
    scene.add(mesh);
    selected.push(mesh);

    // Diegetic floor conduit strip visually connecting the sun-stone directly to the barred gate!
    const dx = 0 - px;
    const dz = -11.1 - pz;
    const len = Math.hypot(dx, dz);
    const conduitMat = toonMaterial('#d8ccb8', { rim: 0.15, atmo });
    const conduit = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.035, len), conduitMat);
    conduit.position.set((px + 0) * 0.5, 0.02, (pz - 11.1) * 0.5);
    conduit.rotation.y = Math.atan2(dx, dz);
    scene.add(conduit);

    plates.push({ x: px, z: pz, pressed: false, mesh, conduit, conduitMat });
  }

  // --- NORTHERN BARRED GATE ---
  const bars = new THREE.Group();
  const barMat = toonMaterial('#d9cbb6', { rim: 0.25, atmo });
  for (let i = 0; i < 5; i++) {
    const bar = shade(new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.78, 0.14), barMat));
    bar.position.set(-0.8 + i * 0.4, 0.89, 0);
    bars.add(bar);
  }
  const lintel = shade(new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.2, 0.24), dark));
  lintel.position.y = 1.82;
  bars.add(lintel);
  bars.position.set(0, 0, -11.25);
  scene.add(bars);
  selected.push(bars);

  // --- MANUAL PAGE & HEALING BLOSSOM ---
  const page = new THREE.Group();
  const paper = shade(new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.05, 0.7), pulseMaterial('#fff8ea', '#ffe29a', 0.8)), false);
  const mark = shade(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.02, 0.08), toonMaterial('#e07a6a', { atmo })), false);
  mark.position.set(0, 0.036, -0.12);
  page.add(paper, mark);
  page.position.set(-2.8, 0.22, 11.5);
  scene.add(page);
  selected.push(page);

  const bloom = new THREE.Group();
  const petal = shade(new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), pulseMaterial('#f7b6c8', '#ff9ec2', 0.95)), false);
  petal.scale.set(1.4, 0.72, 1.4);
  petal.position.y = 0.3;
  const heart = shade(new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), toonMaterial('#ffe29a', { atmo })), false);
  heart.position.y = 0.37;
  const stem = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 5), toonMaterial('#6fbf78', { atmo })), false);
  stem.position.y = 0.15;
  bloom.add(petal, heart, stem);
  bloom.position.set(10.45, 0, 11.7);
  scene.add(bloom);
  selected.push(bloom);

  // --- CHARM ALTARS (WEST CHARM GROVE & EAST WATCHTOWER) ---
  const altars: CharmAltar[] = [];
  for (const [idx, ax, az, colHex, glowHex] of [
    [0, -12.6, 2.8, '#8be8ff', '#58d8ff'],
    [1, 12.6, -5.8, '#ffd480', '#ffaa44'],
  ] as const) {
    const g = new THREE.Group();
    const plinth = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.92, 0.36, 8), cream));
    plinth.position.y = 0.18;
    const ped = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.44, 0.52, 8), dark));
    ped.position.y = 0.62;
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), emissiveCrystalMaterial(colHex, glowHex, 2.5));
    crystal.position.y = 1.25;
    g.add(plinth, ped, crystal);
    g.position.set(ax, 0, az);
    scene.add(g);
    selected.push(g);
    altars.push({ id: idx, x: ax, z: az, used: false, mesh: g, crystal });
  }

  // --- 3 HIDDEN SECRET RELICS ---
  const relics: SecretRelic[] = [];
  const relicSpecs = [
    { id: 0, name: 'Sun-Dial Shard', x: 12.15, z: 11.7 },
    { id: 1, name: 'Dewdrop Bell', x: -14.4, z: 0.35 },
    { id: 2, name: 'Fox-Fire Idol', x: 14.4, z: -8.3 },
  ];
  for (const r of relicSpecs) {
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), emissiveCrystalMaterial('#ffe894', '#ffca44', 3.4));
    core.position.y = 0.58;
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.04, 6, 18),
      emissiveCrystalMaterial('#fff6d1', '#ffd66b', 2.0),
    );
    halo.position.y = 0.58;
    g.add(core, halo);
    g.position.set(r.x, 0, r.z);
    scene.add(g);
    selected.push(g);
    relics.push({ ...r, taken: false, mesh: g });
  }

  // --- BREAKABLE CRACKED WALL, BRAMBLE, AND CLAY URNS ---
  const breakables: BreakableProp[] = [];
  let propId = 1;

  // Secret Cracked Wall blocking East Blossom Alcove (x = 8.7, z = 11.7)
  const crackedGroup = new THREE.Group();
  const crackedMat = toonMaterial('#d1c2ab', { rim: 0.3, atmo });
  const crackedGlow = emissiveCrystalMaterial('#ffe08c', '#ffbc42', 3.0);
  const cBlock = shade(new THREE.Mesh(new THREE.BoxGeometry(0.88, 1.3, 2.65), crackedMat));
  cBlock.position.y = 0.65;
  const crack1 = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.72, 0.1), crackedGlow);
  crack1.position.set(0, 0.72, -0.25);
  crack1.rotation.x = 0.35;
  const crack2 = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.55, 0.09), crackedGlow);
  crack2.position.set(0, 0.45, 0.25);
  crack2.rotation.x = -0.45;
  crackedGroup.add(cBlock, crack1, crack2);
  crackedGroup.position.set(8.7, 0, 11.68);
  scene.add(crackedGroup);
  selected.push(crackedGroup);
  breakables.push({
    id: propId++,
    kind: 'cracked_wall',
    x: 8.7,
    z: 11.68,
    r: 1.35,
    hp: 2,
    maxHp: 2,
    broken: false,
    mesh: crackedGroup,
    wallBox: { minX: 8.2, maxX: 9.2, minZ: 10.3, maxZ: 13.05 },
  });

  // Breakable Bramble guarding Relic #2 in West Charm Grove
  const brambleGroup = new THREE.Group();
  const brambleMat = toonMaterial('#5a7d56', { rim: 0.35, atmo });
  for (let i = 0; i < 4; i++) {
    const knot = shade(new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), brambleMat));
    knot.position.set((i - 1.5) * 0.26, 0.35 + (i % 2) * 0.14, ((i % 2) - 0.5) * 0.2);
    brambleGroup.add(knot);
  }
  brambleGroup.position.set(-13.6, 0, 1.15);
  scene.add(brambleGroup);
  selected.push(brambleGroup);
  breakables.push({
    id: propId++,
    kind: 'bramble',
    x: -13.6,
    z: 1.15,
    r: 0.85,
    hp: 1,
    maxHp: 1,
    broken: false,
    mesh: brambleGroup,
  });

  // Breakable Clay Urns (drop Sun Shards, keep combo alive, occasional heal dew!)
  const urnMat = toonMaterial('#d88762', { rim: 0.3, atmo });
  const urnRimMat = toonMaterial('#f0c898', { rim: 0.25, atmo });
  const urnCoords: [number, number][] = [
    [3.8, 12.8],
    [4.6, 12.3],
    [-4.8, 10.6],
    [5.8, 4.4],
    [-11.0, 5.1],
    [-5.8, -4.4],
    [5.6, -9.2],
    [13.6, -7.7],
    [14.2, -7.2],
    [-4.4, -14.2],
  ];
  for (const [ux, uz] of urnCoords) {
    const g = new THREE.Group();
    const pot = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.5, 9), urnMat));
    pot.position.y = 0.25;
    const lip = shade(new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.045, 6, 10), urnRimMat));
    lip.rotation.x = Math.PI / 2;
    lip.position.y = 0.5;
    g.add(pot, lip);
    g.position.set(ux, 0, uz);
    scene.add(g);
    breakables.push({
      id: propId++,
      kind: 'urn',
      x: ux,
      z: uz,
      r: 0.42,
      hp: 1,
      maxHp: 1,
      broken: false,
      mesh: g,
    });
  }

  const fen = buildLanternFen(scene, walls, selected, atmo, shafts, lanternGlows, lilyPads, relics);

  // --- SEEDED ENEMY ENCOUNTER PLACEMENTS ---
  const jitter = () => (rand() - 0.5) * 1.1;
  const enemySpawns: EnemySpawn[] = [
    // Whispering Pond glade: classic splitting slime + a Spore Sprite teaching projectile deflection
    { kind: 'slime', x: 2.8 + jitter() * 0.6, z: 4.1 + jitter() * 0.5 },
    { kind: 'sprite', x: -5.4 + jitter() * 0.4, z: 1.5 + jitter() * 0.5 },
    // West Charm Grove: Armored Bramble Beetle guarding Charm Altar #1
    { kind: 'beetle', x: -11.4, z: 3.1 + jitter() * 0.5 },
    { kind: 'slime', x: -13.2, z: 4.5 },
    // Sun-Stone Puzzle Court: mixed skirmisher + charger + ranged encounter
    { kind: 'slime', x: -3.5 + jitter() * 0.4, z: -5.2 + jitter() * 0.4 },
    { kind: 'beetle', x: 3.2 + jitter() * 0.4, z: -4.8 + jitter() * 0.4 },
    { kind: 'sprite', x: -0.4 + jitter() * 0.8, z: -8.6 },
    // East Watchtower Ruins: Beetle + Sprite guarding Charm Altar #2
    { kind: 'beetle', x: 11.4, z: -5.2 },
    { kind: 'sprite', x: 13.8, z: -4.1 },
    // Lantern Fen far bank, south of the painted pools so they stand on grass
    { kind: 'lurker', x: -4.35, z: 23.5 },
    { kind: 'lurker', x: 4.4, z: 23.55 },
    { kind: 'moth', x: -5.4, z: 18.35 },
    { kind: 'snapper', x: -12.2, z: 21.35 },
    { kind: 'wisp', x: 16.9, z: 18.7 },
    { kind: 'keeper', x: -4.35, z: -25.15 },
    { kind: 'thornling', x: 5.8, z: 3.4 },
    { kind: 'thornling', x: -5.7, z: -5.4 },
    { kind: 'mole', x: 5.6, z: 11.5 },
    { kind: 'mole', x: 5.8, z: -7.8 },
    { kind: 'stag', x: 13.8, z: -7.55 },
    { kind: 'glowcap', x: -10.2, z: 4.4 },
    { kind: 'glowcap', x: 0.8, z: -6.4 },
  ];

  const metro = buildMetro(scene, walls, selected, atmo, relics, fen.motes);
  const wings = buildWings(
    scene,
    selected,
    atmo,
    seed,
    walls,
    blocks,
    relics,
    fen.water,
    metro.soft,
    metro.gaps,
    metro.launches,
    enemySpawns,
  );

  const storyMarkers = buildStoryMarkers(scene, selected, atmo);
  const arenaLocks = buildArenaLocks(scene, atmo);

  const world: World = {
    walls,
    blocks,
    plates,
    gate: { t: 0, bars, announced: false },
    gateBox: { minX: -1.18, maxX: 1.18, minZ: -11.75, maxZ: -10.75 },
    manual: { x: -2.8, z: 11.5, taken: false, mesh: page },
    blossom: { x: 10.45, z: 11.7, taken: false, mesh: bloom },
    altars,
    relics,
    breakables,
    water: fen.water,
    braziers: fen.braziers,
    motes: fen.motes,
    bell: fen.bell,
    keeper: fen.keeper,
    fenGate: fen.fenGate,
    soft: metro.soft,
    gaps: metro.gaps,
    launches: metro.launches,
    shrines: metro.shrines,
    veilBarriers: [
      {
        id: 'gloam',
        x: SIGHT_DOOR.x,
        z: SIGHT_DOOR.z,
        bars: metro.sightBars,
        box: {
          minX: SIGHT_DOOR.x - 0.9,
          maxX: SIGHT_DOOR.x + 0.9,
          minZ: SIGHT_DOOR.z - 0.45,
          maxZ: SIGHT_DOOR.z + 0.45,
        },
        open: false,
      },
      ...wings.veilBarriers,
    ],
    propLayers: wings.propLayers,
    tender: metro.tender,
    galeSwitch: metro.galeSwitch,
    soilMound: metro.soilMound,
    bridgeMesh: metro.bridgeMesh,
    sightBars: metro.sightBars,
    soilOpen: false,
    bridgeOpen: false,
    gloamOpen: false,
    lilyPads,
    shafts,
    lanternGlows,
    grass,
    spawn: { x: 0, z: 12.6 },
    enemySpawns,
    lorePages: storyMarkers.lorePages,
    storyNpcs: storyMarkers.storyNpcs,
    merchant: storyMarkers.merchant,
    arenaLocks,
    bossSpawn: { x: TUNE.boss.homeX, z: TUNE.boss.homeZ },
    sun,
    hemi,
    sunOffset: [...initialMood.sunOffset],
    platesDone: false,
    bossAnnounced: false,
    dressing: buildContentDressing(scene, atmo),
  };

  applyMoodToWorld(scene, world, initialMood);
  return world;
}

export function resetWorld(world: World): void {
  for (const plate of world.plates) {
    plate.pressed = false;
    plate.mesh.position.y = 0.1;
    const mat = plate.mesh.material as THREE.MeshToonNodeMaterial;
    mat.color.set('#f7f1e4');
    mat.emissiveNode = uniform(new THREE.Color('#000000'));
    plate.conduitMat.color.set('#d8ccb8');
    plate.conduitMat.emissiveNode = uniform(new THREE.Color('#000000'));
  }
  world.gate.t = 0;
  world.gate.announced = false;
  world.gate.bars.position.y = 0;
  world.manual.taken = false;
  world.manual.mesh.visible = true;
  world.blossom.taken = false;
  world.blossom.mesh.visible = true;
  for (const altar of world.altars) {
    altar.used = false;
    altar.crystal.visible = true;
  }
  for (const relic of world.relics) {
    relic.taken = false;
    relic.mesh.visible = relic.id !== 3;
  }
  for (const brazier of world.braziers) {
    brazier.lit = false;
    brazier.flame.visible = false;
  }
  for (const mote of world.motes) {
    mote.taken = false;
    mote.revealed = false;
    mote.mesh.visible = !mote.veil;
  }
  world.bell.hits = 0;
  world.bell.cleared = false;
  world.bell.lock = 0;
  world.keeper.greeted = false;
  world.keeper.thanked = false;
  world.fenGate.t = 0;
  world.fenGate.bars.position.y = 0;
  for (const prop of world.breakables) {
    prop.broken = false;
    prop.hp = prop.maxHp;
    prop.mesh.visible = true;
    prop.mesh.scale.setScalar(1);
  }
  for (const lock of Object.values(world.arenaLocks)) {
    lock.open = true;
    lock.bars.visible = false;
  }
  world.platesDone = false;
  world.bossAnnounced = false;
  applyShortcuts(world, { soilOpen: false, bridgeOpen: false, gloamOpen: false });
}

/** Permanent backtracking shortcuts. Called after resetWorld so a loaded save restores them. */
export function applyShortcuts(
  world: World,
  flags: { soilOpen: boolean; bridgeOpen: boolean; gloamOpen: boolean; veilOpen?: readonly string[] },
): void {
  world.soilOpen = flags.soilOpen;
  world.bridgeOpen = flags.bridgeOpen;
  world.gloamOpen = flags.gloamOpen;
  world.soilMound.visible = !flags.soilOpen;
  world.bridgeMesh.visible = flags.bridgeOpen;
  for (const barrier of world.veilBarriers) {
    barrier.open = barrier.id === 'gloam' ? flags.gloamOpen : flags.veilOpen?.includes(`veil-${barrier.id}`) === true;
    barrier.bars.visible = !barrier.open;
  }
}

export function disposeWingProps(world: World): void {
  for (const layer of world.propLayers) {
    layer.group.removeFromParent();
    layer.dispose();
  }
  world.propLayers.length = 0;
}
