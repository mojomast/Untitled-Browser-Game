import {
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardNodeMaterial,
  PlaneGeometry,
  PointLight,
  TorusGeometry,
  type BufferGeometry,
  type Scene,
} from 'three/webgpu';
import { AREA_DRESS, AREA_KITS, AREA_SQUADS } from './areadress';
import type { Bank } from './assets';
import { createBillboard, type SpriteRig } from './billboard';
import type { AABB } from './collision';
import { createEnemy, type BossVariant, type Enemy, type EnemyKind } from './enemy';
import { attachFoeModel } from './foemodels';
import { createGodRayShaft, createLavaMaterial, createWaterMaterial, tiledStandard } from './materials';
import type { QualityTier } from './particles';
import { REST_AREAS } from './pacing';
import { buildPropLayer, type PropLayer } from './propkit';
import { areaById, type AreaId } from './region';
import { hashSeed, type SeededRng } from './rng';
import { roomExtent } from './roomsize';
import { kitFor, scatter } from './scatter';
import { createFlipbook, createPortalPad, type Flipbook } from './vfx';

export type RoomKind = 'courtyard' | 'crypt' | 'forge' | 'puzzle' | 'sanctuary' | 'elite' | 'boss' | 'well';

export type RoomRules = {
  swarm: boolean;
  thickShell: boolean;
  ashWarden: boolean;
  foeHp?: number;
  eliteChance?: number;
  remix?: boolean;
  extraFoes?: number;
};

export type RoomReward = 'relic' | 'heal' | 'shards' | 'boss';

export type RoomExit = {
  side: 'west' | 'east' | 'center';
  x: number;
  z: number;
  nextKind: RoomKind;
  nextTitle: string;
  rewardLabel: string;
  reward: RoomReward;
  pad: Mesh;
  gateMesh: Mesh;
  gateBaseX: number;
  gateDir: number;
  solid: AABB;
  dir: 'n' | 'e' | 's' | 'w' | 'legacy';
  gate: string;
  toId: string;
  hint: string;
  gateAxis: 'x' | 'z';
};

export type PushBlock = {
  id: 'vault';
  mesh: Mesh;
  x: number;
  z: number;
  half: number;
  sliding: boolean;
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
  slide: number;
};

export type TorchRig = {
  x: number;
  z: number;
  light: PointLight;
  baseIntensity: number;
  phase: number;
  flame: Flipbook;
};

export type RoomBlueprint = {
  index: number; // 0..4
  total: number;
  kind: RoomKind;
  title: string;
  reward: RoomReward;
  choices: { kind: RoomKind; title: string; reward: RoomReward; rewardLabel: string }[];
  areaId?: string;
  squad?: 'default' | 'empty' | 'seneschal' | 'bulwark' | 'lancer' | 'chanter';
  portals?: { dir: 'n' | 'e' | 's' | 'w'; toId: string; toTitle: string; gate: string; hint: string }[];
};

export type BuiltRoom = {
  group: Group;
  blueprint: RoomBlueprint;
  bounds: AABB;
  solids: AABB[];
  lavaZones: AABB[];
  blocks: PushBlock[];
  plate: Mesh | null;
  plateX: number;
  plateZ: number;
  chestClosed: SpriteRig | null;
  chestOpen: SpriteRig | null;
  altar: SpriteRig | null;
  campfire: SpriteRig | null;
  interactPos: { x: number; z: number; kind: 'altar' | 'campfire' | 'well' } | null;
  extras: { x: number; z: number; kind: 'grant' | 'shrine' | 'secret' | 'upgrade'; verb?: string; secret?: 'health' | 'stamina'; upgrade?: 'dash-strike' | 'charm-slot'; id: string }[];
  wave: number;
  ambush: boolean;
  props: SpriteRig[];
  propLayer: PropLayer | null;
  torches: TorchRig[];
  godRays: Mesh[];
  exits: RoomExit[];
  enemies: Enemy[];
  eliteChance: number;
  foeRandom: () => number;
  spawnX: number;
  spawnZ: number;
  fogHex: number;
  bgHex: number;
  sunHex: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  emberHex: number;
};

export const TOTAL_ROOMS = 5;

export function roomTitle(kind: RoomKind): string {
  switch (kind) {
    case 'courtyard': return 'Sunlit Courtyard';
    case 'crypt': return 'Flooded Cloister';
    case 'forge': return 'Magma Forge';
    case 'puzzle': return 'Vault of the Plate';
    case 'sanctuary': return 'Lantern Sanctuary';
    case 'elite': return 'Obsidian Gauntlet';
    case 'boss': return "Sovereign's Sanctum";
    case 'well': return 'Moonwell';
  }
}

export function roomRewardMeta(kind: RoomKind): { reward: RoomReward; label: string } {
  switch (kind) {
    case 'puzzle': return { reward: 'relic', label: 'Crate Vault · Relic + Heal' };
    case 'sanctuary': return { reward: 'heal', label: 'Campfire · Heal or Relic' };
    case 'forge': return { reward: 'relic', label: 'Magma Arena · Relic + Shards' };
    case 'elite': return { reward: 'relic', label: 'Elite Trial · Relic + 35 Shards' };
    case 'boss': return { reward: 'boss', label: 'Final Boss · Sovereign' };
    case 'well': return { reward: 'relic', label: 'Moonwell · Boon or Ambush' };
    default: return { reward: 'relic', label: 'Combat · Relic Shrine' };
  }
}

/** Generate the next room blueprint & 2 branching exit choices deterministically from the seed. */
export function makeBlueprint(index: number, kind: RoomKind, rng: SeededRng, ashWarden = false): RoomBlueprint {
  const { reward } = roomRewardMeta(kind);
  const choices: RoomBlueprint['choices'] = [];
  const nextIndex = index + 1;

  if (nextIndex === TOTAL_ROOMS - 1) {
    const meta = roomRewardMeta('boss');
    choices.push({
      kind: 'boss',
      title: ashWarden ? 'Ash Warden' : roomTitle('boss'),
      reward: meta.reward,
      rewardLabel: ashWarden ? 'Final Boss · Ash Warden' : meta.label,
    });
  } else if (nextIndex < TOTAL_ROOMS - 1) {
    let pool: RoomKind[];
    if (nextIndex === 1) pool = ['crypt', 'puzzle', 'forge', 'well'];
    else if (nextIndex === 2) pool = ['forge', 'sanctuary', 'crypt', 'well'];
    else pool = ['elite', 'sanctuary', 'forge', 'well'];

    const picked = rng.shuffle(pool).slice(0, 2);
    // Ensure Sanctuary is often offered mid-run for strategic healing
    if (nextIndex === 2 && !picked.includes('sanctuary')) {
      picked[1] = 'sanctuary';
    }
    if (nextIndex === 3 && !picked.includes('elite')) {
      picked[0] = 'elite';
    }
    for (const k of picked) {
      const m = roomRewardMeta(k);
      choices.push({ kind: k, title: roomTitle(k), reward: m.reward, rewardLabel: m.label });
    }
  }

  return {
    index,
    total: TOTAL_ROOMS,
    kind,
    title: roomTitle(kind),
    reward,
    choices,
  };
}

type LandmarkSet = { group: Group; half: number };

function buildLandmark(label: string, accentHex: number, scale: number): LandmarkSet {
  const text = label.toLowerCase();
  const kind = /tower|spire|bell/.test(text) ? 'tower'
    : /statue|knight/.test(text) ? 'statue'
      : /tree/.test(text) ? 'tree'
        : /forge|anvil|cinder/.test(text) ? 'furnace'
          : /pool|well|water|drowned/.test(text) ? 'pool'
            : 'obelisk';
  const group = new Group();
  group.name = `landmark:${label}`;
  const stone = new MeshStandardNodeMaterial({ color: 0x858894, roughness: 0.9, flatShading: true });
  const dark = new MeshStandardNodeMaterial({ color: 0x3c414d, roughness: 0.94, flatShading: true });
  const metal = new MeshStandardNodeMaterial({ color: 0xb3924f, roughness: 0.46, metalness: 0.58, flatShading: true });
  const wood = new MeshStandardNodeMaterial({ color: 0x594233, roughness: 0.96, flatShading: true });
  const glow = new MeshStandardNodeMaterial({
    color: accentHex,
    emissive: new Color(accentHex),
    emissiveIntensity: 1.35,
    roughness: 0.42,
    flatShading: true,
  });
  const addPart = (geometry: BufferGeometry, material: MeshStandardNodeMaterial, x: number, y: number, z: number): Mesh => {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  if (kind === 'tower') {
    addPart(new CylinderGeometry(1.6, 1.85, 0.6, 8), dark, 0, 0.3, 0);
    addPart(new CylinderGeometry(1.15, 1.45, 4.2, 8), stone, 0, 2.5, 0);
    addPart(new BoxGeometry(0.24, 1.4, 0.24), stone, -1.05, 5.2, 0);
    addPart(new BoxGeometry(0.24, 1.4, 0.24), stone, 1.05, 5.2, 0);
    addPart(new CylinderGeometry(1.55, 1.55, 0.45, 8), dark, 0, 5.95, 0);
    addPart(new CylinderGeometry(0.42, 0.7, 0.85, 12), metal, 0, 5.15, 0);
    addPart(new ConeGeometry(2, 2.1, 8), dark, 0, 7.25, 0);
  } else if (kind === 'statue') {
    addPart(new BoxGeometry(3, 0.5, 2.4), dark, 0, 0.25, 0);
    addPart(new BoxGeometry(0.42, 1.4, 0.5), stone, -0.45, 1.2, 0);
    addPart(new BoxGeometry(0.42, 1.4, 0.5), stone, 0.45, 1.2, 0);
    addPart(new BoxGeometry(1.5, 1.65, 0.85), stone, 0, 2.45, 0);
    addPart(new BoxGeometry(2, 0.35, 1), dark, 0, 3.15, 0);
    addPart(new CylinderGeometry(0.46, 0.52, 0.75, 8), stone, 0, 3.75, 0);
    addPart(new BoxGeometry(0.16, 2.7, 0.16), metal, 1.05, 2.05, 0.55);
    addPart(new BoxGeometry(0.65, 0.16, 0.22), metal, 1.05, 1.45, 0.55);
  } else if (kind === 'tree') {
    addPart(new CylinderGeometry(0.95, 1.1, 0.35, 7), dark, 0, 0.18, 0);
    addPart(new CylinderGeometry(0.48, 0.85, 4.8, 7), wood, 0, 2.4, 0);
    const left = addPart(new CylinderGeometry(0.18, 0.32, 3.3, 6), wood, -0.9, 4.25, 0);
    left.rotation.z = -0.75;
    const right = addPart(new CylinderGeometry(0.16, 0.3, 3.1, 6), wood, 0.95, 3.75, 0.2);
    right.rotation.z = 0.85;
    right.rotation.x = 0.25;
    const back = addPart(new CylinderGeometry(0.13, 0.25, 2.7, 6), wood, 0, 4.5, -0.75);
    back.rotation.x = -0.8;
  } else if (kind === 'furnace') {
    addPart(new BoxGeometry(3.8, 0.5, 3), dark, 0, 0.25, 0);
    addPart(new BoxGeometry(3.4, 3.3, 2.5), stone, 0, 2, 0);
    addPart(new BoxGeometry(1.3, 2.6, 1.3), dark, 0, 4.8, -0.3);
    addPart(new BoxGeometry(1.8, 1.25, 0.12), glow, 0, 1.55, 1.31);
    addPart(new BoxGeometry(2.25, 0.2, 0.28), metal, 0, 2.28, 1.31);
    const hood = addPart(new ConeGeometry(2.2, 1.4, 4), dark, 0, 3.9, 0);
    hood.rotation.y = Math.PI / 4;
  } else if (kind === 'pool') {
    addPart(new CylinderGeometry(2.35, 2.5, 0.35, 24), dark, 0, 0.18, 0);
    addPart(new CylinderGeometry(1.92, 1.92, 0.16, 24), glow, 0, 0.38, 0);
    const ring = addPart(new TorusGeometry(2.15, 0.24, 8, 32), stone, 0, 0.47, 0);
    ring.rotation.x = Math.PI / 2;
  } else {
    addPart(new BoxGeometry(2.4, 0.45, 2.4), dark, 0, 0.23, 0);
    addPart(new BoxGeometry(1.75, 0.45, 1.75), stone, 0, 0.68, 0);
    addPart(new CylinderGeometry(0.48, 0.78, 4.2, 4), stone, 0, 2.93, 0);
    addPart(new ConeGeometry(0.65, 1.1, 4), dark, 0, 5.55, 0);
    addPart(new BoxGeometry(0.11, 1.25, 0.06), glow, 0, 3.05, 0.61);
    addPart(new BoxGeometry(0.65, 0.11, 0.06), glow, 0, 3.28, 0.61);
    addPart(new BoxGeometry(0.42, 0.09, 0.06), glow, 0, 2.73, 0.61);
  }

  group.scale.setScalar(scale);
  const half = (kind === 'pool' ? 2.5 : kind === 'furnace' || kind === 'tree' ? 2.2 : kind === 'tower' ? 2 : kind === 'statue' ? 1.65 : 1.35) * scale;
  return { group, half };
}

export function disposeRoom(scene: Scene, room: BuiltRoom | null): void {
  if (!room) return;
  scene.remove(room.group);
  room.propLayer?.dispose();
  room.propLayer = null;
  for (const e of room.enemies) {
    e.model?.dispose();
    e.model = null;
    scene.remove(e.rig.mesh);
    scene.remove(e.lane.mesh);
    scene.remove(e.disc.mesh);
  }
  for (const t of room.torches) {
    scene.remove(t.flame.mesh);
  }
}

export function updateRoomProps(room: BuiltRoom | null, t: number): void {
  room?.propLayer?.update(t);
}

const NEUTRAL_RULES: RoomRules = { swarm: false, thickShell: false, ashWarden: false };

export type FoeRoom = {
  bounds: AABB;
  enemies: Enemy[];
  blueprint: { index: number };
  eliteChance?: number;
  foeRandom?: () => number;
};

/** Spawn one foe into a live room. Used by room build, swarm waves, and the Moonwell ambush. */
export function spawnFoe(
  scene: Scene,
  bank: Bank,
  room: FoeRoom,
  kind: EnemyKind,
  x: number,
  z: number,
  opts?: { elite?: boolean; hpScale?: number; variant?: BossVariant },
): Enemy {
  const variant = opts?.variant ?? 'sovereign';
  const tex =
    kind === 'caster' || kind === 'swooper' || kind === 'harrier' ? bank.wisp
      : kind === 'burrower' ? bank.golem
        : kind === 'charger' || kind === 'splitter' ? bank.beetle
          : kind === 'skeleton' || kind === 'shade' || kind === 'lancer' || kind === 'hexer' ? bank.skeleton
            : kind === 'wisp' || kind === 'moth' || kind === 'chanter' || kind === 'sentinel' ? bank.wisp
              : kind === 'golem' || kind === 'seneschal' || kind === 'gargoyle' || (kind === 'boss' && variant === 'warden') ? bank.golem
                : bank.beetle;
  const w = kind === 'harrier' ? 1.9
    : kind === 'charger' ? 1.55
      : kind === 'swooper' ? 1.2
        : kind === 'burrower' ? 1.35
          : kind === 'splitter' ? 1.22
            : kind === 'caster' ? 1.08
              : kind === 'boss' ? (variant === 'warden' ? 2.2 : 2.35)
    : kind === 'seneschal' ? 2.05
      : kind === 'gargoyle' ? 1.62
        : kind === 'golem' || kind === 'bulwark' ? 1.72
          : kind === 'shade' ? 1.16
            : kind === 'skeleton' || kind === 'lancer' || kind === 'hexer' ? 1.12
              : kind === 'sentinel' ? 1.1
                : kind === 'moth' ? 1.08
                  : kind === 'wisp' || kind === 'chanter' ? 1.05
                    : kind === 'mite' ? 0.68
                      : 1.24;
  const h = kind === 'harrier' ? 2.15
    : kind === 'charger' ? 1.7
      : kind === 'swooper' ? 1.05
        : kind === 'burrower' ? 1.15
          : kind === 'splitter' ? 1.35
            : kind === 'caster' ? 1.4
              : kind === 'boss' ? (variant === 'warden' ? 2.55 : 2.4)
    : kind === 'seneschal' ? 2.35
      : kind === 'gargoyle' ? 1.82
        : kind === 'golem' || kind === 'bulwark' ? 1.92
          : kind === 'shade' ? 1.58
            : kind === 'skeleton' || kind === 'lancer' || kind === 'hexer' ? 1.52
              : kind === 'sentinel' ? 1.35
                : kind === 'moth' ? 1.22
                  : kind === 'wisp' || kind === 'chanter' ? 1.28
                    : kind === 'mite' ? 0.72
                      : 1.26;
  const rig = createBillboard(tex, 3, 4, w, h, {
    roughness: kind === 'gargoyle' ? 0.94 : kind === 'sentinel' ? 0.28 : kind === 'mite' ? 0.45 : kind === 'golem' || variant === 'warden' ? 0.9 : 0.65,
    metalness: kind === 'sentinel' ? 0.5 : kind === 'beetle' || kind === 'boss' ? 0.25 : 0.08,
  });
  rig.mesh.position.set(x, 0, z);
  scene.add(rig.mesh);
  const hpScale = opts?.hpScale ?? (1 + room.blueprint.index * 0.14);
  const eliteChance = room.eliteChance ?? 0;
  const remixed = kind !== 'boss' && eliteChance > 0
    && (room.foeRandom?.() ?? Math.random()) < eliteChance;
  const enemy = createEnemy(kind, x, z, rig, room.bounds, (opts?.elite ?? false) || remixed, hpScale, variant);
  enemy.model = attachFoeModel(kind, rig.mesh);
  scene.add(enemy.lane.mesh);
  scene.add(enemy.disc.mesh);
  room.enemies.push(enemy);
  return enemy;
}

export function buildRoom(
  scene: Scene,
  bank: Bank,
  blueprint: RoomBlueprint,
  rng: SeededRng,
  quality: QualityTier,
  rules: RoomRules = NEUTRAL_RULES,
): BuiltRoom {
  const group = new Group();
  scene.add(group);

  const kind = blueprint.kind;
  const area = blueprint.areaId ? areaById(blueprint.areaId as AreaId) : null;
  const extent = roomExtent(area?.size ?? 'normal', kind);
  const halfW = extent.halfW;
  const halfD = extent.halfD;
  const baseHalfW = kind === 'boss' ? 12.2 : 11.4;
  const baseHalfD = kind === 'boss' ? 10.8 : 9.8;
  const spawnScaleX = halfW / baseHalfW;
  const spawnScaleZ = halfD / baseHalfD;
  const bounds: AABB = { minX: -halfW + 0.8, maxX: halfW - 0.8, minZ: -halfD + 0.8, maxZ: halfD - 0.8 };

  const solids: AABB[] = [];
  const reserved: AABB[] = [];
  const reserve = (x: number, z: number, halfX: number, halfZ = halfX): void => {
    reserved.push({ minX: x - halfX, maxX: x + halfX, minZ: z - halfZ, maxZ: z + halfZ });
  };
  const lavaZones: AABB[] = [];
  const blocks: PushBlock[] = [];
  const props: SpriteRig[] = [];
  const torches: TorchRig[] = [];
  const godRays: Mesh[] = [];
  const exits: RoomExit[] = [];
  const enemies: Enemy[] = [];
  const eliteChance = rules.remix ? (rules.eliteChance ?? 0) : 0;
  const foeRandom = (): number => rng.next();

  // Theme lighting & atmosphere palette per room type (Octopath HD-2D color contrast!)
  const themes: Record<RoomKind, {
    bg: number; fog: number; sun: number; sunInt: number;
    hemiSky: number; hemiGround: number; ember: number; shaftHex: number;
  }> = {
    courtyard: { bg: 0x1b2738, fog: 0x1f2d42, sun: 0xffe4b5, sunInt: 2.9, hemiSky: 0x9fc2f0, hemiGround: 0x3b2f24, ember: 0xffa64a, shaftHex: 0xffe8b0 },
    crypt: { bg: 0x101c2c, fog: 0x132236, sun: 0xb8d8ff, sunInt: 2.2, hemiSky: 0x6ea0dc, hemiGround: 0x1d2530, ember: 0x5ce0ff, shaftHex: 0xaad8ff },
    forge: { bg: 0x22100d, fog: 0x2a1410, sun: 0xffb37a, sunInt: 2.1, hemiSky: 0xd98a66, hemiGround: 0x381510, ember: 0xff5e1e, shaftHex: 0xffb86a },
    puzzle: { bg: 0x1c1928, fog: 0x221e30, sun: 0xffe2a8, sunInt: 2.6, hemiSky: 0x9aa8d8, hemiGround: 0x332722, ember: 0xffc855, shaftHex: 0xffe69c },
    sanctuary: { bg: 0x112228, fog: 0x162c32, sun: 0xffdf9e, sunInt: 2.5, hemiSky: 0x8ccfb8, hemiGround: 0x27332a, ember: 0x8cffb8, shaftHex: 0xcfffe0 },
    elite: { bg: 0x1a1026, fog: 0x221533, sun: 0xdcb8ff, sunInt: 2.3, hemiSky: 0x9e7ee0, hemiGround: 0x241830, ember: 0xd966ff, shaftHex: 0xd8b0ff },
    boss: { bg: 0x1c0d12, fog: 0x261218, sun: 0xffc288, sunInt: 2.4, hemiSky: 0xb87a82, hemiGround: 0x2c1414, ember: 0xff5a22, shaftHex: 0xffcc7a },
    well: { bg: 0x101628, fog: 0x141a30, sun: 0xc9d6ff, sunInt: 2.15, hemiSky: 0x7ea0e8, hemiGround: 0x1a2030, ember: 0x8eb6ff, shaftHex: 0xc4d4ff },
  };
  const dressed = area ? AREA_DRESS[area.id] : undefined;
  const theme = dressed
    ? {
      bg: dressed.bg,
      fog: dressed.fog,
      sun: dressed.sun,
      sunInt: dressed.sunInt,
      hemiSky: dressed.hemiSky,
      hemiGround: dressed.hemiGround,
      ember: dressed.ember,
      shaftHex: dressed.shaftHex,
    }
    : themes[kind];

  // Outer surround floor (only clean seamless tiles: grass & moss)
  const outerTex = kind === 'courtyard' || kind === 'sanctuary' ? bank.grass : bank.moss;
  const outerTint = dressed?.outer ?? (kind === 'courtyard' || kind === 'sanctuary' ? 0x5c7d42 : kind === 'well' ? 0x243044 : 0x2c323e);
  const surround = new Mesh(new PlaneGeometry(90, 90), tiledStandard(outerTex, 18, 18, outerTint, 0.94));
  surround.rotation.x = -Math.PI / 2;
  surround.position.y = -0.02;
  surround.receiveShadow = true;
  group.add(surround);

  // Main chamber floor (clean seamless tiles tinted per biome)
  const floorTex =
    kind === 'forge' || kind === 'boss' ? bank.brick
      : kind === 'sanctuary' ? bank.moss
        : bank.dungeon;
  const floorTint = dressed?.floor ?? (
    kind === 'forge' ? 0xd0a898
      : kind === 'boss' ? 0xc49a96
        : kind === 'crypt' ? 0xbad0e6
          : kind === 'elite' ? 0xd2bce8
            : kind === 'courtyard' ? 0xeee5d4
              : kind === 'well' ? 0xc5d0ea
                : 0xe6dfd2);

  const mainFloor = new Mesh(
    new PlaneGeometry(halfW * 2, halfD * 2),
    tiledStandard(floorTex, halfW, halfD, floorTint, 0.86, 0.06, 1.05),
  );
  mainFloor.rotation.x = -Math.PI / 2;
  mainFloor.position.y = 0.01;
  mainFloor.receiveShadow = true;
  group.add(mainFloor);

  // Wall builder helper
  let wallFlip = false;
  const addWall = (x: number, z: number, w: number, d: number, h = 2.75) => {
    const tex = wallFlip ? bank.wallAlt : bank.wall;
    wallFlip = !wallFlip;
    const mat = tiledStandard(tex, Math.max(1, w / 2), Math.max(1, h / 1.4), 0xece8e2, 0.92, 0.05, 1.15);
    const mesh = new Mesh(new BoxGeometry(w, h, d), mat);
    mesh.position.set(x, h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    solids.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
  };

  const portalOf = (dir: 'n' | 'e' | 's' | 'w') => blueprint.portals?.find((p) => p.dir === dir);

  const addGapWall = (dir: 'n' | 'e' | 's' | 'w') => {
    const gap = portalOf(dir);
    const gapW = 2.8;
    if (dir === 'n' || dir === 's') {
      const z = dir === 'n' ? -halfD - 0.4 : halfD + 0.4;
      if (!gap) {
        addWall(0, z, halfW * 2 + 1.6, 0.8);
        return;
      }
      const seg = (halfW * 2 + 1.6 - gapW) / 2;
      addWall(-(gapW / 2 + seg / 2), z, seg, 0.8);
      addWall(gapW / 2 + seg / 2, z, seg, 0.8);
    } else {
      const x = dir === 'e' ? halfW + 0.4 : -halfW - 0.4;
      if (!gap) {
        addWall(x, 0, 0.8, halfD * 2 + 1.6);
        return;
      }
      const seg = (halfD * 2 + 1.6 - gapW) / 2;
      addWall(x, -(gapW / 2 + seg / 2), 0.8, seg);
      addWall(x, gapW / 2 + seg / 2, 0.8, seg);
    }
  };

  const addPortal = (dir: 'n' | 'e' | 's' | 'w') => {
    const spec = portalOf(dir);
    if (!spec) return;
    const alongX = dir === 'n' || dir === 's';
    const doorX = dir === 'e' ? halfW - 1.55 : dir === 'w' ? -halfW + 1.55 : 0;
    const doorZ = dir === 'n' ? -halfD + 1.55 : dir === 's' ? halfD - 1.55 : 0;
    const hex = spec.gate === 'phase' ? 0x7cefff
      : spec.gate === 'climb' ? 0xb6f59a
        : spec.gate === 'grapple' ? 0xffc56a
          : spec.gate === 'shortcut' ? 0xb388ff
            : 0xffd978;
    const gateMat = new MeshStandardNodeMaterial({
      color: hex,
      roughness: 0.55,
      metalness: 0.12,
      emissive: new Color(hex),
      emissiveIntensity: spec.gate === 'open' ? 0.15 : 0.55,
    });
    const gateMesh = new Mesh(new BoxGeometry(alongX ? 2.5 : 0.34, 2.35, alongX ? 0.34 : 2.5), gateMat);
    const wallZ = dir === 'n' ? -halfD - 0.15 : dir === 's' ? halfD + 0.15 : 0;
    const wallX = dir === 'e' ? halfW + 0.15 : dir === 'w' ? -halfW - 0.15 : 0;
    gateMesh.position.set(alongX ? 0 : wallX, 1.18, alongX ? wallZ : 0);
    gateMesh.castShadow = true;
    group.add(gateMesh);
    const pad = createPortalPad(hex, 1.15);
    pad.position.set(doorX, 0.07, doorZ);
    pad.visible = false;
    group.add(pad);
    const solid: AABB = alongX
      ? { minX: -1.3, maxX: 1.3, minZ: wallZ - 0.28, maxZ: wallZ + 0.28 }
      : { minX: wallX - 0.28, maxX: wallX + 0.28, minZ: -1.3, maxZ: 1.3 };
    exits.push({
      side: dir === 'w' ? 'west' : dir === 'e' ? 'east' : 'center',
      x: doorX,
      z: doorZ,
      nextKind: 'courtyard',
      nextTitle: spec.toTitle,
      rewardLabel: spec.hint,
      reward: 'relic',
      pad,
      gateMesh,
      gateBaseX: alongX ? 0 : wallX,
      gateDir: dir === 'w' || dir === 'n' ? -1 : 1,
      solid,
      dir,
      gate: spec.gate,
      toId: spec.toId,
      hint: spec.hint,
      gateAxis: alongX ? 'x' : 'z',
    });
  };

  if (blueprint.portals) {
    addGapWall('n');
    addGapWall('e');
    addGapWall('s');
    addGapWall('w');
    addPortal('n');
    addPortal('e');
    addPortal('s');
    addPortal('w');
  } else {
  // South, West, East outer walls
  addWall(0, halfD + 0.4, halfW * 2 + 1.6, 0.8);
  addWall(-halfW - 0.4, 0, 0.8, halfD * 2 + 1.6);
  addWall(halfW + 0.4, 0, 0.8, halfD * 2 + 1.6);

  // North wall with 0, 1, or 2 exit doorways
  const doorWood = tiledStandard(bank.wood, 1, 2, 0x8d5a32, 0.72, 0.08, 0.8);
  const addExitDoor = (side: RoomExit['side'], doorX: number, choice: RoomBlueprint['choices'][number]) => {
    const gateW = 2.6;
    const gateMesh = new Mesh(new BoxGeometry(gateW, 2.35, 0.34), doorWood);
    gateMesh.position.set(doorX, 1.18, -halfD - 0.1);
    gateMesh.castShadow = true;
    gateMesh.receiveShadow = true;
    group.add(gateMesh);

    const padHex =
      choice.reward === 'boss' ? 0xff4428
        : choice.reward === 'heal' ? 0x44f0a8
          : choice.kind === 'elite' ? 0xd268ff
            : 0xffc844;
    const pad = createPortalPad(padHex, 1.25);
    pad.position.set(doorX, 0.07, -halfD + 0.95);
    pad.visible = false;
    group.add(pad);

    exits.push({
      side,
      x: doorX,
      z: -halfD + 0.7,
      nextKind: choice.kind,
      nextTitle: choice.title,
      rewardLabel: choice.rewardLabel,
      reward: choice.reward,
      pad,
      gateMesh,
      gateBaseX: doorX,
      gateDir: side === 'west' ? -1 : 1,
      solid: { minX: doorX - gateW / 2, maxX: doorX + gateW / 2, minZ: -halfD - 0.55, maxZ: -halfD + 0.35 },
      dir: 'legacy',
      gate: 'open',
      toId: '',
      hint: choice.rewardLabel,
      gateAxis: 'x',
    });
  };

  if (blueprint.choices.length === 0) {
    // Boss room: solid north wall
    addWall(0, -halfD - 0.4, halfW * 2 + 1.6, 0.8);
  } else if (blueprint.choices.length === 1) {
    const gap = 1.4;
    const segW = halfW - gap + 0.8;
    addWall(-(gap + segW / 2), -halfD - 0.4, segW, 0.8);
    addWall(gap + segW / 2, -halfD - 0.4, segW, 0.8);
    addExitDoor('center', 0, blueprint.choices[0]);
  } else {
    // Two north doorways at x = -5.2 and x = +5.2 (gap width 2.8 each)
    const d1 = -5.2;
    const d2 = 5.2;
    const gapH = 1.4;
    const leftW = halfW + d1 - gapH + 0.8;
    addWall(-halfW - 0.8 + leftW / 2, -halfD - 0.4, leftW, 0.8);
    const midW = (d2 - gapH) - (d1 + gapH);
    addWall(0, -halfD - 0.4, midW, 0.8);
    const rightW = halfW - d2 - gapH + 0.8;
    addWall(halfW + 0.8 - rightW / 2, -halfD - 0.4, rightW, 0.8);
    addExitDoor('west', d1, blueprint.choices[0]);
    addExitDoor('east', d2, blueprint.choices[1]);
  }
  }

  // Helpers for pillars, water pools, lava channels, props, torches, god-rays
  const pillarMat = tiledStandard(bank.wall, 1.5, 2, 0xe8e4dc, 0.88, 0.06, 1.0);
  const addPillar = (x: number, z: number, h = 2.6) => {
    const mesh = new Mesh(new CylinderGeometry(0.54, 0.62, h, 8), pillarMat);
    mesh.position.set(x, h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    solids.push({ minX: x - 0.6, maxX: x + 0.6, minZ: z - 0.6, maxZ: z + 0.6 });
  };

  const addWaterPool = (x: number, z: number, w: number, d: number, blocking = false) => {
    reserve(x, z, w / 2, d / 2);
    const mat = createWaterMaterial(Math.max(1, w / 2), Math.max(1, d / 2));
    const mesh = new Mesh(new PlaneGeometry(w, d), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.035, z);
    mesh.receiveShadow = true;
    group.add(mesh);
    if (blocking) {
      solids.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
    }
  };

  const addLavaChannel = (x: number, z: number, w: number, d: number) => {
    reserve(x, z, w / 2, d / 2);
    const mat = createLavaMaterial(Math.max(1, w / 2), Math.max(1, d / 2));
    const mesh = new Mesh(new PlaneGeometry(w, d), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.04, z);
    group.add(mesh);
    lavaZones.push({ minX: x - w / 2 + 0.15, maxX: x + w / 2 - 0.15, minZ: z - d / 2 + 0.15, maxZ: z + d / 2 - 0.15 });
  };

  const addProp = (
    tex: Bank['barrel'],
    x: number,
    z: number,
    w: number,
    h: number,
    opts?: { solid?: number; sway?: number; emissive?: [number, number, number] },
  ) => {
    const rig = createBillboard(tex, 1, 1, w, h, {
      sway: opts?.sway ?? 0,
      emissive: opts?.emissive,
    });
    rig.mesh.position.set(x, 0, z);
    group.add(rig.mesh);
    props.push(rig);
    reserve(x, z, Math.max(0.45, w * 0.5));
    if (opts?.solid) {
      const r = opts.solid;
      solids.push({ minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r });
    }
    return rig;
  };

  const stickMat = tiledStandard(bank.wood, 1, 2, 0x6b442c, 0.85);
  let shadowTorchCount = 0;
  const maxShadowTorches = quality === 'low' ? 0 : quality === 'medium' ? 1 : 2;

  const addTorch = (x: number, z: number, hex = 0xff8c38, intensity = 11) => {
    reserve(x, z, 0.55);
    const stick = new Mesh(new CylinderGeometry(0.11, 0.15, 1.15, 6), stickMat);
    stick.position.set(x, 0.58, z);
    stick.castShadow = true;
    group.add(stick);

    const light = new PointLight(hex, intensity, 13.5, 1.85);
    light.position.set(x, 1.95, z);
    if (shadowTorchCount < maxShadowTorches) {
      light.castShadow = true;
      light.shadow.mapSize.set(512, 512);
      light.shadow.bias = -0.0012;
      shadowTorchCount += 1;
    }
    group.add(light);

    const flame = createFlipbook(bank.flame, 4, 0.72, 0.9, true, 'feet', 1.8);
    flame.mesh.position.set(x, 1.12, z);
    scene.add(flame.mesh);

    torches.push({
      x,
      z,
      light,
      baseIntensity: intensity,
      phase: rng.range(0, 6.28),
      flame,
    });
  };

  const addShaft = (x: number, z: number, rTop = 0.55, rBot = 1.65, h = 8.5, hex = theme.shaftHex, op = 0.17) => {
    if (quality === 'low') return;
    const shaft = createGodRayShaft(rTop, rBot, h, hex, op);
    shaft.position.set(x, h * 0.44, z);
    shaft.rotation.z = -0.34;
    shaft.rotation.x = 0.08;
    group.add(shaft);
    godRays.push(shaft);
  };

  // Standard corner torches
  addTorch(-halfW + 1.4, halfD - 1.5, kind === 'crypt' ? 0x5cc4ff : 0xff8c38, 12);
  addTorch(halfW - 1.4, -halfD + 1.6, kind === 'elite' ? 0xd178ff : 0xff8c38, 12);
  addTorch(-halfW + 1.4, -halfD + 1.6, 0xff8c38, 10);
  addTorch(halfW - 1.4, halfD - 1.5, 0xff8c38, 10);
  if (area?.size === 'large' || area?.size === 'grand') {
    addTorch(-halfW + 1.4, -halfD * 0.12, kind === 'crypt' ? 0x5cc4ff : 0xff8c38, 10);
    addTorch(halfW - 1.4, halfD * 0.12, kind === 'elite' ? 0xd178ff : 0xff8c38, 10);
  }
  if (area?.size === 'grand') {
    addTorch(-halfW * 0.45, -halfD + 1.6, 0xff8c38, 10);
    addTorch(halfW * 0.45, halfD - 1.5, kind === 'crypt' ? 0x5cc4ff : 0xff8c38, 10);
  }

  // Interactive room features
  let plate: Mesh | null = null;
  let plateX = 0;
  let plateZ = 0;
  let chestClosed: SpriteRig | null = null;
  let chestOpen: SpriteRig | null = null;
  let altar: SpriteRig | null = null;
  let campfire: SpriteRig | null = null;
  let interactPos: BuiltRoom['interactPos'] = null;

  // Room-specific architecture, hazards, swaying foliage, volumetric rays & enemy squads
  const spawnEnemy = (ek: EnemyKind, x: number, z: number, isElite = false) => {
    const hpScale = (1 + blueprint.index * 0.14) * (rules.thickShell ? 1.35 : 1) * (rules.foeHp ?? 1);
    spawnFoe(scene, bank, { bounds, enemies, blueprint, eliteChance, foeRandom }, ek, x * spawnScaleX, z * spawnScaleZ, {
      elite: isElite,
      hpScale,
      variant: ek === 'boss' && rules.ashWarden ? 'warden' : 'sovereign',
    });
  };
  const spawnMitePack = (cx: number, cz: number) => {
    const count = 3 + Math.floor(rng.next() * 3);
    for (let i = 0; i < count; i++) {
      const angle = i * Math.PI * 2 / count;
      spawnEnemy('mite', cx + Math.cos(angle) * 0.8, cz + Math.sin(angle) * 0.8);
    }
  };

  if (kind === 'courtyard') {
    addWaterPool(-6.8, 0.5, 3.4, 5.2, false);
    addWaterPool(6.8, 0.5, 3.4, 5.2, false);
    addPillar(-4.2, -3.2);
    addPillar(4.2, -3.2);
    addProp(bank.oakTree, -13.4, 5.5, 2.7, 3.2, { sway: 0.11 });
    addProp(bank.oakTree, 13.4, 4.2, 2.7, 3.2, { sway: 0.11 });
    addProp(bank.lanternTree, -13.4, -5.5, 2.5, 3.1, { sway: 0.09, emissive: [0.35, 0.24, 0.05] });
    addProp(bank.lanternTree, 13.4, -5.5, 2.5, 3.1, { sway: 0.09, emissive: [0.35, 0.24, 0.05] });
    addProp(bank.bush, -9.2, 7.6, 1.35, 1.15, { sway: 0.08 });
    addProp(bank.berryBush, 9.2, 7.4, 1.4, 1.15, { sway: 0.08 });
    addProp(bank.sign, -2.8, 6.2, 0.9, 1.45);
    addProp(bank.barrel, 8.8, 4.8, 0.95, 1.15, { solid: 0.45 });
    addShaft(-2.2, -3.4, 0.55, 1.85, 9.0, 0xffe8b2, 0.19);
    addShaft(3.6, -2.4, 0.5, 1.6, 8.8, 0xffe8b2, 0.15);

    // Gentle onboarding skirmish: 1 beetle + 1 skeleton framed in view
    spawnEnemy('beetle', -3.2, -0.4);
    spawnEnemy('skeleton', 3.1, -0.8);
    spawnEnemy('gargoyle', -9.4, -4.8);
    spawnMitePack(0, -4.8);
  } else if (kind === 'crypt') {
    addWaterPool(0, -0.5, 4.4, 6.2, false);
    addPillar(-5.4, 2.2);
    addPillar(5.4, 2.2);
    addPillar(-5.4, -3.6);
    addPillar(5.4, -3.6);
    addProp(bank.crystalProp, -9.4, 0.2, 1.25, 1.55, { solid: 0.5, emissive: [0.15, 0.55, 0.85] });
    addProp(bank.crystalProp, 9.4, -1.2, 1.25, 1.55, { solid: 0.5, emissive: [0.15, 0.55, 0.85] });
    addProp(bank.bush, -8.8, -7.2, 1.3, 1.1, { sway: 0.07 });
    addShaft(0, -0.5, 1.1, 3.0, 11.5, 0xa8dcff, 0.2);

    spawnEnemy('skeleton', -5.6, -0.6);
    spawnEnemy('skeleton', 5.6, -0.6);
    spawnEnemy('wisp', 0, -5.2);
    spawnEnemy('hexer', 0, -7.2);
    if (blueprint.index >= 2) spawnEnemy('beetle', 3.6, -4.4);
  } else if (kind === 'forge') {
    // Glowing TSL lava trenches flanking the central bridge
    addLavaChannel(-6.2, -0.5, 3.6, 8.2);
    addLavaChannel(6.2, -0.5, 3.6, 8.2);
    addPillar(-3.2, -4.4);
    addPillar(3.2, -4.4);
    addProp(bank.rock, -9.6, 5.2, 1.15, 0.95, { solid: 0.5 });
    addProp(bank.rock, 9.6, 5.2, 1.15, 0.95, { solid: 0.5 });
    addShaft(0, -1.8, 0.95, 2.8, 11.5, 0xffb866, 0.18);

    // Extra warm lava glow light in the center
    const magmaLight = new PointLight(0xff4a12, 9, 14, 1.8);
    magmaLight.position.set(0, 1.2, -0.5);
    group.add(magmaLight);

    spawnEnemy('beetle', -1.8, -2.5);
    spawnEnemy('wisp', -2.8, -5.8);
    spawnEnemy('wisp', 2.8, -5.8);
    spawnEnemy('gargoyle', -9.2, -6.5);
    spawnMitePack(0, 1.8);
    if (blueprint.index >= 2) spawnEnemy('golem', 0, -4.2);
  } else if (kind === 'puzzle') {
    // Classic Pilot E push-crate vault room + small guard squad
    addPillar(-6.2, 2.8);
    addPillar(-6.2, -3.5);
    addWaterPool(-8.2, -0.5, 2.4, 5.0, false);
    addProp(bank.lamppost, 8.6, 3.8, 0.95, 2.0, { emissive: [0.55, 0.4, 0.1] });
    addShaft(4.5, -2.0, 0.9, 2.5, 11.5, 0xffe49a, 0.22);

    // Low alcove walls guiding the crate push onto the golden rune plate
    addWall(4.8, 1.2, 5.8, 0.45, 1.1);
    addWall(4.8, -1.6, 5.8, 0.45, 1.1);

    const woodMat = tiledStandard(bank.wood, 2, 2, 0xe0b56a, 0.78, 0.05, 0.85);
    const crateMesh = new Mesh(new BoxGeometry(1.44, 1.16, 1.44), woodMat);
    crateMesh.position.set(3.2, 0.58, -0.2);
    crateMesh.castShadow = true;
    crateMesh.receiveShadow = true;
    group.add(crateMesh);
    blocks.push({
      id: 'vault',
      mesh: crateMesh,
      x: 3.2,
      z: -0.2,
      half: 0.72,
      sliding: false,
      fromX: 3.2,
      fromZ: -0.2,
      toX: 3.2,
      toZ: -0.2,
      slide: 1,
    });

    plateX = 7.2;
    plateZ = -0.2;
    const plateMat = new MeshStandardNodeMaterial({
      color: 0xf0c14a,
      roughness: 0.4,
      metalness: 0.3,
      emissive: new Color(0xffb838),
      emissiveIntensity: 0.75,
    });
    plate = new Mesh(new CylinderGeometry(0.75, 0.75, 0.09, 20), plateMat);
    plate.position.set(plateX, 0.05, plateZ);
    plate.receiveShadow = true;
    group.add(plate);

    chestClosed = addProp(bank.chestClosed, 7.2, -4.4, 1.25, 1.12);
    chestOpen = addProp(bank.chestOpen, 7.2, -4.4, 1.25, 1.12, { emissive: [0.4, 0.3, 0.08] });
    chestOpen.mesh.visible = false;

    spawnEnemy('beetle', -3.2, -1.2);
    spawnEnemy('skeleton', -1.8, -4.8);
    spawnEnemy('sentinel', -8.2, -6.4);
  } else if (kind === 'sanctuary') {
    // Calm breather room: glowing campfire, swaying lantern trees, sacred altar
    addWaterPool(-7.4, -2.5, 3.6, 5.2, false);
    addWaterPool(7.4, -2.5, 3.6, 5.2, false);
    addProp(bank.lanternTree, -8.5, 4.4, 2.3, 2.9, { sway: 0.09, emissive: [0.3, 0.45, 0.25] });
    addProp(bank.lanternTree, 8.5, 4.4, 2.3, 2.9, { sway: 0.09, emissive: [0.3, 0.45, 0.25] });
    addProp(bank.berryBush, -5.2, 6.2, 1.35, 1.1, { sway: 0.08 });
    addProp(bank.berryBush, 5.2, 6.2, 1.35, 1.1, { sway: 0.08 });
    addShaft(0, -1.5, 1.2, 3.2, 12, 0xcfffe0, 0.24);

    campfire = addProp(bank.campfire, -2.4, -1.2, 1.25, 1.25, { emissive: [0.85, 0.42, 0.12] });
    altar = addProp(bank.altar, 2.4, -1.2, 1.35, 1.5, { emissive: [0.22, 0.55, 0.65] });
    const campLight = new PointLight(0xff9c44, 13, 14, 1.7);
    campLight.position.set(-2.4, 1.5, -1.2);
    group.add(campLight);
    interactPos = { x: 0, z: -1.2, kind: 'campfire' };
  } else if (kind === 'elite') {
    addLavaChannel(-8.4, -1.0, 2.2, 6.4);
    addLavaChannel(8.4, -1.0, 2.2, 6.4);
    addPillar(-4.4, 1.8);
    addPillar(4.4, 1.8);
    addPillar(-4.4, -4.4);
    addPillar(4.4, -4.4);
    addProp(bank.crystalProp, 0, -7.8, 1.5, 1.85, { solid: 0.6, emissive: [0.65, 0.2, 0.95] });
    addShaft(0, -2.2, 1.15, 3.0, 12, 0xd8a8ff, 0.22);

    spawnEnemy('golem', 0, -2.6, true);
    spawnEnemy('wisp', -4.2, -6.2);
    spawnEnemy('wisp', 4.2, -6.2);
    spawnEnemy('hexer', -6.3, -1.8);
    spawnEnemy('sentinel', 6.3, -1.8);
  } else if (kind === 'boss') {
    // Grand Sovereign's Sanctum: lava corners + four arena pillars + volumetric gold shafts
    addLavaChannel(-9.6, -7.8, 3.6, 4.2);
    addLavaChannel(9.6, -7.8, 3.6, 4.2);
    addLavaChannel(-9.6, 7.2, 3.6, 4.2);
    addLavaChannel(9.6, 7.2, 3.6, 4.2);
    addPillar(-5.8, -3.8);
    addPillar(5.8, -3.8);
    addPillar(-5.8, 3.4);
    addPillar(5.8, 3.4);
    addShaft(0, -2.5, 1.4, 3.8, 13, 0xffd080, 0.25);
    addShaft(-5.5, -1.0, 0.85, 2.2, 12, 0xffb866, 0.16);
    addShaft(5.5, -1.0, 0.85, 2.2, 12, 0xffb866, 0.16);

    spawnEnemy('boss', 0, -3.2, false);
  } else if (kind === 'well') {
    // Quiet risk room: drink a pact, or break the seal and fight a clean reward.
    addWaterPool(-7.2, 1.4, 3.2, 4.4, false);
    addWaterPool(7.2, 1.4, 3.2, 4.4, false);
    addProp(bank.crystalProp, 0, -1.6, 1.7, 2.15, { emissive: [0.25, 0.45, 0.95] });
    addProp(bank.lanternTree, -8.6, 4.6, 2.2, 2.8, { sway: 0.08, emissive: [0.2, 0.35, 0.7] });
    addProp(bank.lanternTree, 8.6, 4.6, 2.2, 2.8, { sway: 0.08, emissive: [0.2, 0.35, 0.7] });
    addShaft(0, -1.6, 1.15, 3.1, 12, 0xc9dcff, 0.22);
    const wellLight = new PointLight(0x88b4ff, 11, 14, 1.7);
    wellLight.position.set(0, 1.6, -1.6);
    group.add(wellLight);
    interactPos = { x: 0, z: -1.6, kind: 'well' };
  }

  if (area?.id === 'gale-aerie') {
    addProp(bank.lanternTree, -11.2, 3.6, 2.4, 3.0, { sway: 0.14, emissive: [0.15, 0.55, 0.85] });
    addProp(bank.lanternTree, 11.2, 3.2, 2.4, 3.0, { sway: 0.12, emissive: [0.2, 0.45, 0.9] });
    addProp(bank.crystalProp, 0, 4.2, 1.3, 1.7, { emissive: [0.25, 0.7, 1] });
    addShaft(0, -1.2, 1.2, 3.2, 12, 0x9af6ff, 0.22);
  } else if (area?.id === 'gale-loft') {
    addProp(bank.lanternTree, -8.2, 3.4, 2.1, 2.6, { sway: 0.08, emissive: [0.55, 0.4, 0.12] });
    addProp(bank.altar, 2.2, 2.4, 1.2, 1.35, { emissive: [0.45, 0.35, 0.1] });
    addShaft(1.2, -1.5, 0.9, 2.6, 11, 0xfff1c4, 0.2);
  } else if (area?.id === 'saltglass-cache') {
    addProp(bank.crystalProp, -6.4, -2.2, 1.35, 1.7, { solid: 0.45, emissive: [0.55, 0.2, 0.85] });
    addProp(bank.crystalProp, 6.2, -2.6, 1.2, 1.55, { solid: 0.45, emissive: [0.7, 0.35, 0.9] });
    addProp(bank.rock, 0, 3.4, 1.2, 0.9, { solid: 0.5 });
    addShaft(0, 0.4, 0.8, 2.4, 10, 0xf0c0ff, 0.18);
  }

  if (area?.size === 'grand' && (kind === 'courtyard' || kind === 'forge')) {
    spawnMitePack(5.4, 2.6);
  }

  if (blueprint.squad === 'seneschal' || blueprint.squad === 'empty') {
    for (const foe of enemies.splice(0, enemies.length)) {
      foe.model?.dispose();
      foe.model = null;
      scene.remove(foe.rig.mesh);
      scene.remove(foe.lane.mesh);
      scene.remove(foe.disc.mesh);
    }
  }
  if (blueprint.squad === 'seneschal') spawnEnemy('seneschal', 0, -2.2);
  if (blueprint.squad === 'bulwark') spawnEnemy('bulwark', -2.2, -3.2);
  if (blueprint.squad === 'lancer') spawnEnemy('lancer', 1.6, -3.4);
  if (blueprint.squad === 'chanter') spawnEnemy('chanter', 0.2, -5.2);

  if (rules.swarm && (kind === 'courtyard' || kind === 'crypt' || kind === 'forge' || kind === 'elite')) {
    const extra: EnemyKind = rng.next() < 0.5 ? 'shade' : 'moth';
    spawnEnemy(extra, rng.range(-2.2, 2.2), -6.1, kind === 'elite');
  }

  if (area && REST_AREAS.includes(area.id)) {
    for (const foe of enemies.splice(0, enemies.length)) {
      foe.model?.dispose();
      foe.model = null;
      scene.remove(foe.rig.mesh);
      scene.remove(foe.lane.mesh);
      scene.remove(foe.disc.mesh);
    }
  } else if (area) {
    const extraFoes = Math.max(0, Math.floor(rules.extraFoes ?? 0));
    const fodder: readonly EnemyKind[] = ['skeleton', 'mite'];
    for (let i = 0; i < extraFoes; i += 1) {
      const side = i % 2 === 0 ? -1 : 1;
      const row = Math.floor(i / 2);
      spawnEnemy(fodder[i % fodder.length]!, side * (2.4 + (row % 3) * 1.2), -1.8 - (row % 2) * 2.2);
    }
  }

  const squad = area ? AREA_SQUADS[area.id] : undefined;
  if (squad) {
    for (const foe of enemies.splice(0, enemies.length)) {
      foe.model?.dispose();
      foe.model = null;
      scene.remove(foe.rig.mesh);
      scene.remove(foe.lane.mesh);
      scene.remove(foe.disc.mesh);
    }
    const spots: readonly (readonly [number, number])[] = [[0, -2.2], [-3.4, -5.4], [3.4, -5.2], [0.2, -6.8]];
    squad.forEach((ek, index) => {
      const spot = spots[index] ?? spots[0]!;
      spawnEnemy(ek as EnemyKind, spot[0], spot[1]);
    });
  }

  if (area) {
    const landmarkScale = area.size === 'grand' ? 1.22 : area.size === 'large' ? 1.1 : 1;
    const landmark = buildLandmark(area.landmark, theme.ember, landmarkScale);
    let landmarkX = halfW * 0.55;
    if (exits.some((ex) => ex.z < 0 && Math.abs(ex.x - landmarkX) < landmark.half + 1.8)) {
      landmarkX = -halfW * 0.55;
    }
    const landmarkZ = -halfD + 1.2 + landmark.half;
    landmark.group.position.set(landmarkX, 0, landmarkZ);
    group.add(landmark.group);
    solids.push({
      minX: landmarkX - landmark.half,
      maxX: landmarkX + landmark.half,
      minZ: landmarkZ - landmark.half,
      maxZ: landmarkZ + landmark.half,
    });
  }

  reserve(0, halfD - 4, 2);
  reserve(-6.4, 5.4, 1.6);
  reserve(0.2, 6.1, 1.6);
  reserve(6.6, 5.2, 1.6);
  if (kind === 'puzzle') {
    reserve(5.2, -0.2, 3.5, 1.8);
    reserve(7.2, -4.4, 1.4);
  } else if (kind === 'sanctuary') {
    reserve(0, -1.2, 3.7, 1.8);
  } else if (kind === 'well') {
    reserve(0, -1.6, 2.2);
  }
  for (const enemy of enemies) reserve(enemy.x, enemy.z, Math.max(0.8, enemy.r + 0.45));
  for (const ex of exits) {
    if (ex.dir === 'e' || ex.dir === 'w') {
      reserve(ex.x / 2, ex.z, Math.abs(ex.x) / 2, 1.5);
      reserve(0, ex.z / 2, 1.5, Math.abs(ex.z) / 2);
    } else {
      reserve(ex.x, ex.z / 2, 1.5, Math.abs(ex.z) / 2);
      reserve(ex.x / 2, 0, Math.abs(ex.x) / 2, 1.5);
    }
  }

  const dressingId = area?.id ?? `legacy:${blueprint.index}:${kind}`;
  const dressingSeed = hashSeed(`${dressingId}:${rng.next()}`);
  const placements = scatter({
    bounds: { minX: -halfW + 1.2, maxX: halfW - 1.2, minZ: -halfD + 1.2, maxZ: halfD - 1.2 },
    keepOut: [...reserved, ...solids],
    kinds: (area && AREA_KITS[area.id] ? [...AREA_KITS[area.id]] : kitFor(kind)),
    seed: dressingSeed,
    edgeBias: 0.58,
  });
  const propLayer = buildPropLayer(placements, { tint: floorTint, quality });
  group.add(propLayer.group);
  solids.push(...propLayer.solids);

  return {
    group,
    blueprint,
    bounds,
    solids,
    lavaZones,
    blocks,
    plate,
    plateX,
    plateZ,
    chestClosed,
    chestOpen,
    altar,
    campfire,
    interactPos,
    extras: [],
    wave: 0,
    ambush: false,
    props,
    propLayer,
    torches,
    godRays,
    exits,
    enemies,
    eliteChance,
    foeRandom,
    spawnX: 0,
    spawnZ: halfD - 4.0,
    fogHex: theme.fog,
    bgHex: theme.bg,
    sunHex: theme.sun,
    sunIntensity: theme.sunInt,
    hemiSky: theme.hemiSky,
    hemiGround: theme.hemiGround,
    emberHex: theme.ember,
  };
}
