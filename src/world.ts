import {
  Color,
  CylinderGeometry,
  Mesh,
  MeshStandardNodeMaterial,
  PlaneGeometry,
  RepeatWrapping,
  BoxGeometry,
  Texture,
  type Scene,
} from 'three/webgpu';
import { texture, uv, vec2, vec3 } from 'three/tsl';
import type { Bank } from './assets';
import type { AABB } from './collision';
import { createBillboard, type SpriteRig } from './billboard';

export type Block = {
  id: 'gate' | 'vault';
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
  spawnX: number;
  spawnZ: number;
};

export type World = {
  solids: AABB[];
  doorSolids: AABB[];
  blocks: Block[];
  doors: { mesh: Mesh; baseX: number; dir: number }[];
  plate: Mesh;
  plateX: number;
  plateZ: number;
  chestClosed: SpriteRig;
  chestOpen: SpriteRig;
  key: SpriteRig;
  props: SpriteRig[];
  torches: { x: number; z: number }[];
};

const BLOCK = 0.72;

/**
 * Node materials in r187 do not reliably apply Texture.repeat, so the tile
 * count is a UV scale in the color node. rx/ry is how many times the sheet
 * wraps across the mesh's 0–1 UV.
 */
function std(map: Texture, rx: number, ry: number, color: number, rough = 0.92): MeshStandardNodeMaterial {
  map.wrapS = RepeatWrapping;
  map.wrapT = RepeatWrapping;
  const tint = new Color(color);
  const mat = new MeshStandardNodeMaterial({ roughness: rough, metalness: 0.02 });
  const sampled = texture(map, uv().mul(vec2(rx, ry)));
  mat.colorNode = sampled.rgb.mul(vec3(tint.r, tint.g, tint.b));
  return mat;
}

export function buildWorld(scene: Scene, bank: Bank): World {
  const solids: AABB[] = [];

  const grass = new Mesh(new PlaneGeometry(80, 80), std(bank.grass, 16, 16, 0x6d8a48));
  grass.rotation.x = -Math.PI / 2;
  grass.receiveShadow = true;
  scene.add(grass);

  const floor = (x: number, z: number, w: number, d: number, tex: Texture, tint: number, y: number) => {
    const mesh = new Mesh(new PlaneGeometry(w, d), std(tex, w / 2, d / 2, tint));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    scene.add(mesh);
  };
  // Overlap a little so the grass plane does not show as a stripe in the doorways.
  floor(0, 11.2, 23.6, 10.6, bank.dungeon, 0xf3f0ea, 0.02);
  floor(0, -0.6, 23.6, 16.6, bank.dungeon, 0xffffff, 0.03);
  floor(0, -14, 23.6, 12.4, bank.dungeon, 0xe8e3db, 0.04);
  floor(0, -26.2, 23.6, 13.2, bank.moss, 0xffffff, 0.05);

  let wallFlip = false;
  const wall = (x: number, z: number, w: number, d: number, h = 2.7) => {
    const map = wallFlip ? bank.wallAlt : bank.wall;
    wallFlip = !wallFlip;
    const mesh = new Mesh(new BoxGeometry(w, h, d), std(map, Math.max(1, w / 2), Math.max(1, h / 1.4), 0xffffff, 0.95));
    mesh.position.set(x, h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    solids.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
  };

  // Outer shell. Inner face sits near x = ±11.8 and z = 15.4 / -32.
  wall(0, -32.4, 24.6, 0.8);
  wall(0, 15.8, 24.6, 0.8);
  wall(-12.2, -8.3, 0.8, 48.2);
  wall(12.2, -8.3, 0.8, 48.2);

  // Arch between the yard and the hall.
  wall(-7.15, 7.2, 10.1, 0.7, 2.5);
  wall(7.15, 7.2, 10.1, 0.7, 2.5);

  // Gate the crate has to be pushed through. Gap is x = -0.8..0.8.
  wall(-6.5, -8, 11.4, 0.7, 2.5);
  wall(6.5, -8, 11.4, 0.7, 2.5);

  // Locked door wall. Gap is x = -1.65..1.65, filled by the door solids.
  wall(-7.05, -20, 10.3, 0.75, 2.6);
  wall(7.05, -20, 10.3, 0.75, 2.6);

  // East vault corridor. Walls stay low so the overhead camera can see the puzzle.
  // Interior is about 1.7 wide so a crate blocks it.
  wall(8.1, -13.9, 7.2, 0.5, 1.05);
  wall(6.05, -16.1, 3.1, 0.5, 1.05);
  wall(10.4, -16.1, 2.6, 0.5, 1.05);
  // Nook that opens once the crate sits on the plate.
  wall(7.4, -17.2, 0.4, 2.2, 1.05);
  wall(9.3, -17.2, 0.4, 2.2, 1.05);
  wall(8.4, -18.35, 2.3, 0.45, 1.05);

  const pillarMat = std(bank.wall, 1.5, 2, 0xffffff, 0.9);
  const pillar = (x: number, z: number) => {
    const mesh = new Mesh(new CylinderGeometry(0.55, 0.62, 2.4, 8), pillarMat);
    mesh.position.set(x, 1.2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    solids.push({ minX: x - 0.58, maxX: x + 0.58, minZ: z - 0.58, maxZ: z + 0.58 });
  };
  pillar(-6.4, 4.4);
  pillar(6.1, -0.6);
  pillar(-5.2, -24.2);
  pillar(5.2, -24.2);
  pillar(-5.2, -28.6);
  pillar(5.2, -28.6);

  const wood = std(bank.wood, 2, 2, 0xe0b56a, 0.8);
  const doorWood = std(bank.wood, 1, 2, 0x8d5a32, 0.72);
  const blocks: Block[] = [];
  const addBlock = (id: Block['id'], x: number, z: number) => {
    const mesh = new Mesh(new BoxGeometry(1.44, 1.16, 1.44), wood);
    mesh.position.set(x, 0.58, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    blocks.push({
      id,
      mesh,
      x,
      z,
      half: BLOCK,
      sliding: false,
      fromX: x,
      fromZ: z,
      toX: x,
      toZ: z,
      slide: 1,
      spawnX: x,
      spawnZ: z,
    });
  };
  addBlock('gate', 0, -8);
  addBlock('vault', 6.3, -15);

  const plateMat = new MeshStandardNodeMaterial({ color: 0xf0c14a, roughness: 0.45, metalness: 0.2, emissive: new Color(0xffb040), emissiveIntensity: 0.7 });
  const plate = new Mesh(new CylinderGeometry(0.72, 0.72, 0.08, 20), plateMat);
  plate.position.set(9.95, 0.05, -15);
  plate.receiveShadow = true;
  scene.add(plate);

  const doors: World['doors'] = [];
  const doorSolids: AABB[] = [];
  const addDoor = (x: number, dir: number) => {
    const mesh = new Mesh(new BoxGeometry(1.95, 2.35, 0.28), doorWood);
    mesh.position.set(x, 1.18, -20);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    doors.push({ mesh, baseX: x, dir });
    doorSolids.push({ minX: x - 1, maxX: x + 1, minZ: -20.28, maxZ: -19.72 });
  };
  addDoor(-0.95, -1);
  addDoor(0.95, 1);
  const bar = new Mesh(
    new BoxGeometry(3.3, 0.18, 0.34),
    new MeshStandardNodeMaterial({ color: 0xf2d48a, roughness: 0.4, metalness: 0.35, emissive: new Color(0xc48a2a), emissiveIntensity: 0.35 }),
  );
  bar.position.set(0, 1.7, -20);
  bar.castShadow = true;
  scene.add(bar);
  doors.push({ mesh: bar, baseX: 0, dir: 0 });

  const prop = (map: Texture, x: number, z: number, w: number, h: number, list: SpriteRig[]) => {
    const rig = createBillboard(map, 1, 1, w, h);
    rig.mesh.position.set(x, 0, z);
    scene.add(rig.mesh);
    list.push(rig);
    return rig;
  };

  const props: SpriteRig[] = [];
  prop(bank.sign, -3.3, 14.1, 0.9, 1.5, props);
  prop(bank.barrel, 8.2, 13.1, 0.95, 1.15, props);
  prop(bank.barrel, -8.4, 9.6, 0.95, 1.15, props);
  solids.push({ minX: 7.7, maxX: 8.7, minZ: 12.6, maxZ: 13.6 });
  solids.push({ minX: -8.9, maxX: -7.9, minZ: 9.1, maxZ: 10.1 });
  prop(bank.bush, -9.2, 17.6, 1.3, 1.1, props);
  prop(bank.bush, 8.4, 17.8, 1.4, 1.15, props);
  prop(bank.bush, -14.2, 4, 1.25, 1.05, props);
  prop(bank.rock, 14.4, -6, 0.9, 0.8, props);
  prop(bank.rock, -14.5, -18, 1, 0.85, props);

  const chestClosed = prop(bank.chestClosed, 8.4, -17.45, 1.15, 1.05, props);
  const chestOpen = prop(bank.chestOpen, 8.4, -17.45, 1.15, 1.05, props);
  chestOpen.mesh.visible = false;
  const key = prop(bank.key, 8.4, -17.45, 0.55, 0.55, props);
  key.mesh.visible = false;

  const stickMat = std(bank.wood, 1, 2, 0x6b442c, 0.85);
  const torches = [
    { x: -9.4, z: 12.4 },
    { x: 9.3, z: 2.6 },
    { x: -9.2, z: -13.2 },
    { x: 0, z: -30.2 },
  ];
  for (const torch of torches) {
    const stick = new Mesh(new CylinderGeometry(0.1, 0.14, 1.05, 6), stickMat);
    stick.position.set(torch.x, 0.52, torch.z);
    stick.castShadow = true;
    scene.add(stick);
  }

  return {
    solids,
    doorSolids,
    blocks,
    doors,
    plate,
    plateX: 9.95,
    plateZ: -15,
    chestClosed,
    chestOpen,
    key,
    props,
    torches,
  };
}

export function resetBlocks(world: World): void {
  for (const b of world.blocks) {
    b.x = b.spawnX;
    b.z = b.spawnZ;
    b.sliding = false;
    b.slide = 1;
    b.mesh.position.set(b.x, 0.58, b.z);
  }
  for (const door of world.doors) {
    door.mesh.position.x = door.baseX;
    door.mesh.position.y = door.dir === 0 ? 1.7 : 1.18;
  }
}
