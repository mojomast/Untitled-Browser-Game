import * as THREE from 'three/webgpu';
import type { UniformNode } from 'three/webgpu';
import { uniform, vec3 } from 'three/tsl';
import { hits, lineBlocked, slide, wrapAngle, type AABB, type Circle } from './collision';
import { TUNE } from './tune';
import { emissiveCrystalMaterial, shade, slashArcMaterial, toonMaterial } from '../render/materials';
import type { AtmosphereUniforms } from '../render/moods';
import type { BuildState } from './charms';

export interface Target {
  id: number;
  x: number;
  z: number;
  r: number;
  alive: boolean;
  grace: number;
  kind: 'slime' | 'beetle' | 'sprite' | 'boss' | 'lurker' | 'moth' | 'snapper' | 'wisp' | 'keeper' | 'thornling' | 'mole' | 'stag' | 'glowcap' | 'bumble' | 'toad' | 'newt' | 'hare' | 'cricket' | 'hart';
}

export type SwingWeight = 'light' | 'heavy' | 'charged' | 'glide' | 'upper' | 'dash';
export type SwingStyle = 'light' | 'heavy' | 'charged' | 'glide' | 'upper';

export interface SwingHit {
  id: number;
  damage: number;
  dirX: number;
  dirZ: number;
  comboIndex: number;
  isDashStrike: boolean;
  weight: SwingWeight;
  poise: number;
  finisher: boolean;
  knock: number;
  /** Foxfire Sight was held, so the hit marks a weak point. */
  marked: boolean;
}

export type PlayerState = 'free' | 'attack' | 'dodge' | 'pounce' | 'burrow' | 'glide' | 'hop' | 'dead';

interface DustPuff {
  mesh: THREE.Mesh;
  life: number;
  max: number;
  base: number;
}

export interface Player {
  x: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  state: PlayerState;
  stateT: number;
  combo: number;
  /** Route label: L, LL, LLL, LH, LLH, H, HL, HH, CH, GL, UP, DS. */
  string: string;
  follow: 'light' | 'heavy' | null;
  style: SwingStyle;
  /** Seconds RB / H has been held while free. */
  charge: number;
  /** Armed by an attack press during glide or burrow. */
  pending: '' | 'glide' | 'upper';
  isDashStrike: boolean;
  dashStrikeTimer: number;
  iframes: number;
  flash: number;
  parryTimer: number;
  parryGlow: number;
  pounceCd: number;
  /** Run-time gate. The permanent unlock lives in the save. */
  pounceEnabled: boolean;
  burrowCd: number;
  burrowEnabled: boolean;
  glideCd: number;
  glideEnabled: boolean;
  sightEnabled: boolean;
  sightHeld: boolean;
  sightOrb: THREE.Mesh;
  sightLight: THREE.PointLight;
  vx: number;
  vz: number;
  moveSpeed: number;
  dodgeCd: number;
  attackYaw: number;
  dodgeX: number;
  dodgeZ: number;
  hitIds: Set<number>;
  swingPulse: number;
  walkCycle: number;
  blinkTimer: number;
  earFlick: number;
  landSquash: number;
  jumpStretch: number;
  wasAir: boolean;
  hopCd: number;
  hopEnabled: boolean;
  scentEnabled: boolean;
  dust: DustPuff[];
  stepDust: number;
  // Articulated rig nodes
  root: THREE.Group;
  yawPivot: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  headPivot: THREE.Group;
  earL: THREE.Mesh;
  earR: THREE.Mesh;
  eyeL: THREE.Mesh;
  eyeR: THREE.Mesh;
  tailBase: THREE.Group;
  tailMid: THREE.Group;
  scarf: THREE.Group;
  legFL: THREE.Group;
  legFR: THREE.Group;
  legBL: THREE.Group;
  legBR: THREE.Group;
  swordArm: THREE.Group;
  shieldArm: THREE.Group;
  shieldAura: THREE.Mesh;
  swipe: THREE.Mesh;
  bladeGlowU: UniformNode<'color', THREE.Color>;
  flashU: UniformNode<'float', number>;
  age: number;
}

/** Builds a curved ribbon crescent geometry for expressive melee arcs. */
function createSlashArcGeometry(): THREE.BufferGeometry {
  const segs = 18;
  const innerR = 0.52;
  const outerR = 1.65;
  const span = Math.PI * 0.88;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const a = -span * 0.5 + u * span;
    const s = Math.sin(a);
    const c = Math.cos(a);
    positions.push(s * innerR, 0, c * innerR);
    uvs.push(u, 0);
    positions.push(s * outerR, 0, c * outerR);
    uvs.push(u, 1);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function makeLeg(furMat: THREE.Material, pawMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const upper = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.052, 0.24, 7), furMat));
  upper.position.y = -0.11;
  const paw = shade(new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 6), pawMat));
  paw.scale.set(1.0, 0.72, 1.25);
  paw.position.set(0, -0.23, 0.025);
  g.add(upper, paw);
  return g;
}

function createDust(scene: THREE.Scene, selected: THREE.Object3D[]): DustPuff[] {
  const geo = new THREE.SphereGeometry(0.08, 6, 5);
  const puffs: DustPuff[] = [];
  for (let i = 0; i < 8; i++) {
    const material = new THREE.MeshStandardNodeMaterial({
      color: '#efe2cf',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      roughness: 1,
    });
    const mesh = new THREE.Mesh(geo, material);
    mesh.visible = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    scene.add(mesh);
    selected.push(mesh);
    puffs.push({ mesh, life: 0, max: 0.35, base: 0.7 });
  }
  return puffs;
}

function puffDust(player: Player, strength: number): void {
  const puff = player.dust.find((entry) => entry.life <= 0);
  if (!puff) return;
  puff.life = 0.28 + strength * 0.18;
  puff.max = puff.life;
  puff.base = 0.55 + strength * 0.7;
  puff.mesh.visible = true;
  puff.mesh.position.set(player.x + (Math.random() - 0.5) * 0.2, 0.08, player.z + (Math.random() - 0.5) * 0.2);
  puff.mesh.scale.setScalar(puff.base);
  const material = puff.mesh.material as THREE.MeshStandardNodeMaterial;
  material.opacity = 0.42 * Math.min(1, strength);
}

export function createPlayer(
  scene: THREE.Scene,
  selected: THREE.Object3D[],
  x: number,
  z: number,
  atmo: AtmosphereUniforms,
): Player {
  const flashU = uniform(0);
  const bladeGlowU = uniform(new THREE.Color('#fff2cf'));

  const fur = toonMaterial('#f29142', { flash: flashU, rim: 0.4, atmo });
  const belly = toonMaterial('#fff2df', { flash: flashU, rim: 0.28, atmo });
  const tunic = toonMaterial('#4ca68a', { flash: flashU, rim: 0.32, atmo });
  const scarfMat = toonMaterial('#e46b68', { flash: flashU, rim: 0.35, atmo });
  const ink = toonMaterial('#282030', { flash: flashU, rim: 0.15, atmo });
  const earIn = toonMaterial('#e6827c', { flash: flashU, rim: 0.2, atmo });
  const bladeMat = toonMaterial('#f7f3e9', { rim: 0.45, atmo });
  bladeMat.emissiveNode = bladeGlowU.mul(0.32);
  const hiltMat = toonMaterial('#c88547', { rim: 0.25, atmo });
  const shieldWood = toonMaterial('#d69f68', { rim: 0.3, atmo });

  const root = new THREE.Group();
  const yawPivot = new THREE.Group();
  const hips = new THREE.Group();
  hips.position.y = 0.26;
  const torso = new THREE.Group();
  hips.add(torso);
  yawPivot.add(hips);
  root.add(yawPivot);

  // Sculpted torso + cozy adventurer tunic
  const body = shade(new THREE.Mesh(new THREE.SphereGeometry(0.31, 16, 12), fur));
  body.scale.set(0.96, 0.88, 1.18);
  body.position.set(0, 0.2, -0.02);
  const tunicMesh = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.31, 0.32, 12), tunic));
  tunicMesh.position.set(0, 0.15, 0.02);
  const belt = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.285, 0.29, 0.06, 12), hiltMat));
  belt.position.set(0, 0.1, 0.02);
  const chest = shade(new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), belly));
  chest.scale.set(0.88, 0.82, 0.68);
  chest.position.set(0, 0.22, 0.18);
  torso.add(body, tunicMesh, belt, chest);

  // Expressive head with blinking eyes & independently twitching ears
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.44, 0.16);
  const head = shade(new THREE.Mesh(new THREE.SphereGeometry(0.245, 16, 12), fur));
  head.scale.set(1.06, 0.96, 1.02);
  const cheekL = shade(new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), belly));
  const cheekR = shade(new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), belly));
  cheekL.position.set(-0.15, -0.04, 0.1);
  cheekR.position.set(0.15, -0.04, 0.1);
  const snout = shade(new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), belly));
  snout.scale.set(0.95, 0.78, 1.38);
  snout.position.set(0, -0.05, 0.22);
  const nose = shade(new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 6), ink));
  nose.position.set(0, -0.02, 0.34);

  const eyeGeo = new THREE.SphereGeometry(0.046, 8, 6);
  const eyeL = shade(new THREE.Mesh(eyeGeo, ink));
  const eyeR = shade(new THREE.Mesh(eyeGeo, ink));
  eyeL.position.set(-0.105, 0.05, 0.185);
  eyeR.position.set(0.105, 0.05, 0.185);

  const earGeo = new THREE.ConeGeometry(0.092, 0.3, 6);
  earGeo.translate(0, 0.14, 0);
  const earL = shade(new THREE.Mesh(earGeo, fur));
  const earR = shade(new THREE.Mesh(earGeo, fur));
  earL.position.set(-0.13, 0.16, -0.03);
  earR.position.set(0.13, 0.16, -0.03);
  earL.rotation.z = 0.28;
  earR.rotation.z = -0.28;
  const innerGeo = new THREE.ConeGeometry(0.046, 0.18, 5);
  innerGeo.translate(0, 0.1, 0);
  const inL = shade(new THREE.Mesh(innerGeo, earIn));
  const inR = shade(new THREE.Mesh(innerGeo, earIn));
  inL.position.set(0, 0.02, 0.035);
  inR.position.set(0, 0.02, 0.035);
  earL.add(inL);
  earR.add(inR);
  headPivot.add(head, cheekL, cheekR, snout, nose, eyeL, eyeR, earL, earR);
  torso.add(headPivot);

  // Flowing scarf collar + trailing tail
  const collar = shade(new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.055, 7, 14), scarfMat));
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.33, 0.08);
  torso.add(collar);

  const scarf = new THREE.Group();
  scarf.position.set(0, 0.31, -0.1);
  const scarfTail = shade(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.045, 0.42), scarfMat));
  scarfTail.position.set(0, -0.04, -0.2);
  scarf.add(scarfTail);
  torso.add(scarf);

  // 2-joint articulated fox tail with cream tip
  const tailBase = new THREE.Group();
  tailBase.position.set(0, 0.16, -0.28);
  const tailSeg1 = shade(new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), fur));
  tailSeg1.scale.set(0.95, 0.95, 1.5);
  tailSeg1.position.set(0, 0.05, -0.14);
  tailBase.add(tailSeg1);
  const tailMid = new THREE.Group();
  tailMid.position.set(0, 0.08, -0.26);
  const tailTip = shade(new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), belly));
  tailTip.scale.set(0.9, 0.9, 1.45);
  tailTip.position.set(0, 0.02, -0.12);
  tailMid.add(tailTip);
  tailBase.add(tailMid);
  hips.add(tailBase);

  // 4 articulated fox legs
  const legFL = makeLeg(fur, ink);
  legFL.position.set(-0.15, 0.02, 0.16);
  const legFR = makeLeg(fur, ink);
  legFR.position.set(0.15, 0.02, 0.16);
  const legBL = makeLeg(fur, ink);
  legBL.position.set(-0.15, 0.02, -0.16);
  const legBR = makeLeg(fur, ink);
  legBR.position.set(0.15, 0.02, -0.16);
  hips.add(legFL, legFR, legBL, legBR);

  // Right sword arm + sculpted rune sword
  const swordArm = new THREE.Group();
  swordArm.position.set(0.26, 0.26, 0.12);
  const bladeMesh = shade(new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.05, 0.78), bladeMat));
  bladeMesh.position.set(0.02, 0, 0.42);
  const tipMesh = shade(new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.18, 4), bladeMat));
  tipMesh.rotation.x = Math.PI / 2;
  tipMesh.rotation.y = Math.PI / 4;
  tipMesh.position.set(0.02, 0, 0.88);
  const guard = shade(new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.07, 0.09), hiltMat));
  const grip = shade(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.18), hiltMat));
  grip.position.z = -0.1;
  swordArm.add(bladeMesh, tipMesh, guard, grip);
  torso.add(swordArm);

  // Curved glowing crescent slash arc mounted at root height
  const swipeMat = slashArcMaterial(bladeGlowU);
  const swipe = new THREE.Mesh(createSlashArcGeometry(), swipeMat);
  swipe.position.set(0, 0.56, 0.12);
  swipe.visible = false;
  swipe.renderOrder = 3;
  yawPivot.add(swipe);

  // Left buckler shield arm + shimmering parry aura
  const shieldArm = new THREE.Group();
  shieldArm.position.set(-0.26, 0.25, 0.18);
  const buckler = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 12), shieldWood));
  buckler.rotation.x = Math.PI / 2;
  const boss = shade(new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), hiltMat));
  boss.position.z = 0.03;
  shieldArm.add(buckler, boss);
  torso.add(shieldArm);

  const auraMat = new THREE.MeshStandardNodeMaterial({
    transparent: true,
    depthWrite: false,
    roughness: 1,
    metalness: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  auraMat.colorNode = vec3(0, 0, 0);
  auraMat.emissiveNode = bladeGlowU.mul(1.2);
  auraMat.opacity = 0;
  const shieldAura = new THREE.Mesh(new THREE.CircleGeometry(0.46, 20), auraMat);
  shieldAura.position.set(0, 0.56, 0.5);
  shieldAura.visible = false;
  yawPivot.add(shieldAura);

  const sightOrb = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.11, 0),
    emissiveCrystalMaterial('#fff1c4', '#ffb15a', 2.6),
  );
  sightOrb.position.set(0.22, 0.95, 0.28);
  sightOrb.visible = false;
  yawPivot.add(sightOrb);
  const sightLight = new THREE.PointLight('#ffd7a1', 0, 7.5, 1.6);
  sightLight.position.set(0, 1.05, 0);
  root.add(sightLight);

  root.position.set(x, 0, z);
  scene.add(root);
  selected.push(root);

  return {
    x,
    z,
    yaw: Math.PI,
    hp: TUNE.baseHearts,
    maxHp: TUNE.baseHearts,
    state: 'free',
    stateT: 0,
    combo: 0,
    string: '',
    follow: null,
    style: 'light',
    charge: 0,
    pending: '',
    isDashStrike: false,
    dashStrikeTimer: 0,
    iframes: 0,
    flash: 0,
    parryTimer: 0,
    parryGlow: 0,
    pounceCd: 0,
    pounceEnabled: false,
    burrowCd: 0,
    burrowEnabled: false,
    glideCd: 0,
    glideEnabled: false,
    sightEnabled: false,
    sightHeld: false,
    sightOrb,
    sightLight,
    vx: 0,
    vz: 0,
    moveSpeed: 0,
    dodgeCd: 0,
    attackYaw: Math.PI,
    dodgeX: 0,
    dodgeZ: -1,
    hitIds: new Set(),
    swingPulse: 0,
    walkCycle: 0,
    blinkTimer: 2.5,
    earFlick: 1.8,
    landSquash: 0,
    jumpStretch: 0,
    wasAir: false,
    hopCd: 0,
    hopEnabled: false,
    scentEnabled: false,
    dust: createDust(scene, selected),
    stepDust: 0.2,
    root,
    yawPivot,
    hips,
    torso,
    headPivot,
    earL,
    earR,
    eyeL,
    eyeR,
    tailBase,
    tailMid,
    scarf,
    legFL,
    legFR,
    legBL,
    legBR,
    swordArm,
    shieldArm,
    shieldAura,
    swipe,
    bladeGlowU,
    flashU,
    age: 0,
  };
}

export function resetPlayer(player: Player, x: number, z: number, maxHp: number): void {
  player.x = x;
  player.z = z;
  player.yaw = Math.PI;
  player.maxHp = maxHp;
  player.hp = maxHp;
  player.state = 'free';
  player.stateT = 0;
  player.combo = 0;
  player.string = '';
  player.follow = null;
  player.style = 'light';
  player.charge = 0;
  player.pending = '';
  player.isDashStrike = false;
  player.dashStrikeTimer = 0;
  player.iframes = 0;
  player.flash = 0;
  player.parryTimer = 0;
  player.parryGlow = 0;
  player.pounceCd = 0;
  player.burrowCd = 0;
  player.glideCd = 0;
  player.hopCd = 0;
  player.landSquash = 0;
  player.jumpStretch = 0;
  player.wasAir = false;
  player.earFlick = 1.8;
  player.stepDust = 0.2;
  for (const puff of player.dust) {
    puff.life = 0;
    puff.mesh.visible = false;
  }
  player.sightHeld = false;
  player.sightOrb.visible = false;
  player.sightLight.intensity = 0;
  player.vx = 0;
  player.vz = 0;
  player.moveSpeed = 0;
  player.dodgeCd = 0;
  player.swingPulse = 0;
  player.hitIds.clear();
  player.root.rotation.z = 0;
  player.root.visible = true;
  player.swipe.visible = false;
  player.shieldAura.visible = false;
  player.bladeGlowU.value.set('#fff2cf');
}

export interface PlayerInput {
  moveX: number;
  moveZ: number;
  aimX: number;
  aimZ: number;
  attack: boolean;
  attackHeld: boolean;
  heavy: boolean;
  heavyHeld: boolean;
  /** True when the heavy press is newer than the light press inside the buffer. */
  heavyBeatsLight: boolean;
  dodge: boolean;
  pounce: boolean;
  burrow: boolean;
  glide: boolean;
  sight: boolean;
  block: boolean;
  blockEdge: boolean;
}

export interface PlayerStep {
  hits: SwingHit[];
  attacked: boolean;
  dashStruck: boolean;
  dodged: boolean;
  pounced: boolean;
  pounceLanded: boolean;
  burrowed: boolean;
  glided: boolean;
  glideLanded: boolean;
  swingActive: boolean;
  swingX: number;
  swingZ: number;
}

export interface PlayerModifiers {
  speedMul: number;
  rangeMul: number;
  finisherBonus: number;
  parryWindowMul: number;
  iFrameMul: number;
  bladeColor: string;
}

export function updatePlayer(
  player: Player,
  dt: number,
  input: PlayerInput,
  walls: readonly AABB[],
  blocks: readonly Circle[],
  water: readonly Circle[],
  targets: readonly Target[],
  mods: PlayerModifiers,
  build: BuildState,
  soft: readonly Circle[] = [],
  gaps: readonly Circle[] = [],
  launches: readonly { x: number; z: number }[] = [],
  hopCracks: readonly Circle[] = [],
  hopPads: readonly { x: number; z: number }[] = [],
): PlayerStep {
  const hitsOut: SwingHit[] = [];
  let attacked = false;
  let dashStruck = false;
  let dodged = false;
  let pounced = false;
  let pounceLanded = false;
  let burrowed = false;
  let glided = false;
  let glideLanded = false;
  let swingActive = false;

  player.bladeGlowU.value.set(mods.bladeColor);

  if (player.state === 'dead') {
    player.root.rotation.z = THREE.MathUtils.damp(player.root.rotation.z, 1.2, 6, dt);
    sync(player);
    return {
      hits: hitsOut,
      attacked,
      dashStruck,
      dodged,
      pounced,
      pounceLanded,
      burrowed,
      glided,
      glideLanded,
      swingActive: false,
      swingX: player.x,
      swingZ: player.z,
    };
  }

  player.age += dt;
  player.iframes = Math.max(0, player.iframes - dt);
  player.flash = Math.max(0, player.flash - dt * 3.4);
  player.dodgeCd = Math.max(0, player.dodgeCd - dt);
  player.dashStrikeTimer = Math.max(0, player.dashStrikeTimer - dt);
  player.pounceCd = Math.max(0, player.pounceCd - dt);
  player.burrowCd = Math.max(0, player.burrowCd - dt);
  player.glideCd = Math.max(0, player.glideCd - dt);
  player.hopCd = Math.max(0, player.hopCd - dt);
  player.sightHeld = input.sight && player.sightEnabled;
  player.sightOrb.visible = player.sightHeld;
  player.sightLight.intensity = player.sightHeld ? 2.6 : 0;
  player.parryTimer = Math.max(0, player.parryTimer - dt);
  player.parryGlow = Math.max(0, player.parryGlow - dt * 3.2);
  player.swingPulse = Math.max(0, player.swingPulse - dt * 4.5);
  player.flashU.value = player.flash;

  if (input.blockEdge && player.state === 'free') {
    player.parryTimer = TUNE.parryWindow * mods.parryWindowMul;
  }
  if (!input.block) {
    player.parryTimer = Math.min(player.parryTimer, 0.05);
  }

  const aimLen = Math.hypot(input.aimX, input.aimZ);
  if (player.state !== 'dodge' && player.state !== 'attack' && player.state !== 'pounce' && player.state !== 'burrow' && player.state !== 'glide' && player.state !== 'hop' && aimLen > 0.2) {
    player.yaw = Math.atan2(input.aimX, input.aimZ);
  }

  const prevX = player.x;
  const prevZ = player.z;
  const baseSpeed = TUNE.playerSpeed * mods.speedMul;
  const passSoft = player.state === 'burrow';
  const passGap = player.state === 'glide';
  const passWater = player.state === 'pounce' || player.state === 'glide';
  const passHop = player.state === 'hop';
  const groundCircles = blocks.concat(passWater ? [] : water, passSoft ? [] : soft, passGap ? [] : gaps, passHop ? [] : hopCracks);
  const pounceCircles = blocks.concat(soft, gaps);
  const glideCircles = blocks.concat(soft);

  if (player.state === 'dodge') {
    player.stateT += dt;
    const moved = slide(
      player.x,
      player.z,
      TUNE.playerRadius,
      player.dodgeX * TUNE.rollSpeed * mods.speedMul * dt,
      player.dodgeZ * TUNE.rollSpeed * mods.speedMul * dt,
      walls,
      groundCircles,
    );
    player.x = moved.x;
    player.z = moved.z;
    if (player.stateT >= TUNE.rollTime) {
      player.state = 'free';
      player.dashStrikeTimer = TUNE.dashStrikeWindow;
    }
  } else if (player.state === 'pounce') {
    player.stateT += dt;
    const moved = slide(
      player.x,
      player.z,
      TUNE.playerRadius,
      player.dodgeX * TUNE.pounce.speed * dt,
      player.dodgeZ * TUNE.pounce.speed * dt,
      walls,
      pounceCircles,
    );
    player.x = moved.x;
    player.z = moved.z;
    if (player.stateT >= TUNE.pounce.time) {
      player.state = 'free';
      player.stateT = 0;
      pounceLanded = true;
      ejectFromCircles(player, player.dodgeX, player.dodgeZ, walls, blocks.concat(water, soft));
    }
  } else if (player.state === 'burrow') {
    player.stateT += dt;
    const moved = slide(
      player.x,
      player.z,
      TUNE.playerRadius,
      player.dodgeX * TUNE.burrow.speed * dt,
      player.dodgeZ * TUNE.burrow.speed * dt,
      walls,
      blocks.concat(water, gaps),
    );
    player.x = moved.x;
    player.z = moved.z;
    if ((input.attack || input.heavy || input.attackHeld || input.heavyHeld) && player.stateT > 0.18) {
      player.pending = 'upper';
    }
    if (player.stateT >= TUNE.burrow.time) {
      if (player.pending === 'upper') {
        player.string = 'UP';
        player.combo = 0;
        beginAttack(player, false, 'upper', targets, aimLen);
        attacked = true;
      } else {
        player.state = 'free';
        player.stateT = 0;
      }
    }
  } else if (player.state === 'glide') {
    player.stateT += dt;
    const moved = slide(
      player.x,
      player.z,
      TUNE.playerRadius,
      player.dodgeX * TUNE.glide.speed * dt,
      player.dodgeZ * TUNE.glide.speed * dt,
      walls,
      glideCircles,
    );
    player.x = moved.x;
    player.z = moved.z;
    if ((input.attack || input.heavy || input.attackHeld || input.heavyHeld) && player.stateT > 0.16) {
      player.pending = 'glide';
    }
    if (player.stateT >= TUNE.glide.time) {
      glideLanded = true;
      ejectFromCircles(player, player.dodgeX, player.dodgeZ, walls, blocks.concat(gaps));
      if (player.pending === 'glide') {
        player.string = 'GL';
        player.combo = 0;
        beginAttack(player, false, 'glide', targets, aimLen);
        attacked = true;
      } else {
        player.state = 'free';
        player.stateT = 0;
      }
    }
  } else if (player.state === 'hop') {
    player.stateT += dt;
    const moved = slide(
      player.x,
      player.z,
      TUNE.playerRadius,
      player.dodgeX * 8.6 * dt,
      player.dodgeZ * 8.6 * dt,
      walls,
      groundCircles,
    );
    player.x = moved.x;
    player.z = moved.z;
    if (player.stateT >= 0.42) {
      player.state = 'free';
      player.stateT = 0;
      ejectFromCircles(player, player.dodgeX, player.dodgeZ, walls, blocks.concat(water, soft, gaps, hopCracks));
    }
  } else if (player.state === 'attack') {
    const isDash = player.isDashStrike;
    const spec = swingSpec(player);
    player.stateT += dt;
    const u = player.stateT / spec.time;
    const meta = swingMeta(player);

    if (isDash && u < 0.55) {
      const moved = slide(
        player.x,
        player.z,
        TUNE.playerRadius,
        Math.sin(player.attackYaw) * TUNE.dashStrike.lungeSpeed * dt,
        Math.cos(player.attackYaw) * TUNE.dashStrike.lungeSpeed * dt,
        walls,
        groundCircles,
      );
      player.x = moved.x;
      player.z = moved.z;
    } else {
      drift(player, input.moveX, input.moveZ, baseSpeed * TUNE.attackMove * dt, walls, groundCircles);
    }

    if (u >= spec.active[0] && u <= spec.active[1]) {
      swingActive = true;
      player.swingPulse = 1;
      const cyclone = isDash && build.hasSynergy('blossom_cyclone');
      const range = spec.range * mods.rangeMul * (cyclone ? 1.55 : 1);
      const arc = cyclone ? Math.PI * 2 : spec.arc * (build.has('gale') ? 1.18 : 1);
      const dmg = spec.damage + (meta.finisher || isDash ? mods.finisherBonus : 0) + (isDash && build.has('whirlwind') ? 1 : 0);
      collectHits(player, targets, range, arc, dmg, player.combo, isDash, meta, player.sightHeld, walls, groundCircles, hitsOut);
    }

    const canChain =
      !isDash &&
      u >= TUNE.comboQueueStart &&
      ((player.style === 'light' && (player.string === 'L' || player.string === 'LL')) ||
        (player.style === 'heavy' && player.string === 'H'));
    if (canChain) {
      const light = input.attack || input.attackHeld;
      const heavy = input.heavy || input.heavyHeld;
      if (light || heavy) {
        player.follow = heavy && (!light || input.heavyBeatsLight) ? 'heavy' : 'light';
      }
    }
    // Dodge, burrow, and pounce cancel recovery. They beat a buffered attack on the same step.
    if (input.dodge && u >= TUNE.dodgeCancel && player.dodgeCd <= 0) {
      beginDodge(player, input, mods);
      dodged = true;
    } else if (input.burrow && u >= TUNE.dodgeCancel && player.burrowEnabled && player.burrowCd <= 0) {
      beginLeap(player, input, 'burrow', TUNE.burrow.time + TUNE.burrow.cooldown, TUNE.burrow.iframes, mods);
      burrowed = true;
    } else if (input.pounce && u >= TUNE.dodgeCancel && player.pounceEnabled && player.pounceCd <= 0) {
      beginPounce(player, input, mods);
      pounced = true;
    } else if (player.stateT >= spec.time) {
      if (player.follow && !isDash && chainSwing(player, player.follow, targets, aimLen)) {
        attacked = true;
      } else if (player.state === 'attack') {
        endString(player);
      }
    }
  } else {
    const nearLaunch = launches.some((stone) => Math.hypot(player.x - stone.x, player.z - stone.z) < 1.35);
    const nearHop = player.hopEnabled && player.hopCd <= 0 && hopPads.some((pad) => Math.hypot(player.x - pad.x, player.z - pad.z) < 1.25);
    if (input.pounce && player.pounceEnabled && player.pounceCd <= 0) {
      beginPounce(player, input, mods);
      pounced = true;
    } else if (input.burrow && player.burrowEnabled && player.burrowCd <= 0) {
      beginLeap(player, input, 'burrow', TUNE.burrow.time + TUNE.burrow.cooldown, TUNE.burrow.iframes, mods);
      burrowed = true;
    } else if (input.glide && player.glideEnabled && player.glideCd <= 0 && nearLaunch) {
      beginLeap(player, input, 'glide', TUNE.glide.time + TUNE.glide.cooldown, TUNE.glide.iframes, mods);
      glided = true;
    } else if (input.glide && nearHop) {
      beginHop(player, input);
    } else if (input.dodge && player.dodgeCd <= 0) {
      beginDodge(player, input, mods);
      dodged = true;
    } else if (!input.heavyHeld && player.charge > 0) {
      const charged = player.charge >= TUNE.chargeTime;
      player.string = charged ? 'CH' : 'H';
      player.combo = 0;
      beginAttack(player, false, charged ? 'charged' : 'heavy', targets, aimLen);
      attacked = true;
    } else if (input.attack || input.attackHeld) {
      const doDashStrike = player.dashStrikeTimer > 0;
      player.charge = 0;
      player.string = doDashStrike ? 'DS' : 'L';
      player.combo = 0;
      beginAttack(player, doDashStrike, 'light', targets, aimLen);
      attacked = true;
      dashStruck = doDashStrike;
    } else if (input.heavyHeld) {
      player.charge = Math.min(TUNE.chargeAuto, player.charge + dt);
      if (player.charge >= TUNE.chargeAuto) {
        player.string = 'CH';
        player.combo = 0;
        beginAttack(player, false, 'charged', targets, aimLen);
        attacked = true;
      } else {
        const sightMul = player.sightHeld ? TUNE.sightSlow : 1;
        drift(player, input.moveX, input.moveZ, baseSpeed * 0.62 * sightMul * dt, walls, groundCircles);
      }
    } else {
      const sightMul = player.sightHeld ? TUNE.sightSlow : 1;
      const speed = (input.block ? baseSpeed * TUNE.blockMove : baseSpeed) * sightMul;
      drift(player, input.moveX, input.moveZ, speed * dt, walls, groundCircles);
    }
  }

  const knockCircles =
    player.state === 'pounce' ? pounceCircles : player.state === 'glide' ? glideCircles : player.state === 'burrow' ? blocks.concat(water, gaps) : groundCircles;
  knock(player, dt, walls, knockCircles);
  player.moveSpeed = Math.hypot(player.x - prevX, player.z - prevZ) / Math.max(0.001, dt);
  pose(player, dt, input.block && player.state === 'free', build);
  sync(player);

  return {
    hits: hitsOut,
    attacked,
    dashStruck,
    dodged,
    pounced,
    pounceLanded,
    burrowed,
    glided,
    glideLanded,
    swingActive,
    swingX: player.x + Math.sin(player.attackYaw) * 1.1,
    swingZ: player.z + Math.cos(player.attackYaw) * 1.1,
  };
}

export function hurtPlayer(player: Player, damage: number, dirX: number, dirZ: number, blocked: boolean, iFrameMul = 1): boolean {
  if (player.state === 'dead' || player.iframes > 0) return false;
  if (blocked) return false;
  player.hp -= damage;
  player.iframes = TUNE.hurtIFrames * iFrameMul;
  player.flash = 1;
  player.vx = dirX * 7.2;
  player.vz = dirZ * 7.2;
  if (player.state === 'attack') endString(player);
  if (player.hp <= 0) {
    player.hp = 0;
    player.state = 'dead';
  }
  return true;
}

export function checkBlock(
  player: Player,
  fromX: number,
  fromZ: number,
  blocking: boolean,
): 'none' | 'block' | 'parry' {
  if (!blocking || player.state !== 'free') return 'none';
  const fx = Math.sin(player.yaw);
  const fz = Math.cos(player.yaw);
  const dx = fromX - player.x;
  const dz = fromZ - player.z;
  const len = Math.hypot(dx, dz) || 1;
  const dotVal = fx * (dx / len) + fz * (dz / len);
  if (player.parryTimer > 0 && dotVal > -0.15) {
    player.parryGlow = 1;
    player.parryTimer = 0;
    return 'parry';
  }
  return dotVal > 0.22 ? 'block' : 'none';
}

type SwingSpec = { time: number; active: readonly number[]; range: number; arc: number; damage: number };

function swingSpec(player: Player): SwingSpec {
  if (player.isDashStrike) return TUNE.dashStrike;
  if (player.style === 'charged') return TUNE.charged;
  if (player.style === 'glide') return TUNE.glideStrike;
  if (player.style === 'upper') return TUNE.uppercut;
  if (player.style === 'heavy') {
    if (player.string === 'HH') return TUNE.launcher;
    if (player.string === 'LLH' || player.string === 'LH') return TUNE.tail;
    return TUNE.heavy;
  }
  return TUNE.attacks[player.combo] ?? TUNE.attacks[0];
}

function swingMeta(player: Player): { weight: SwingWeight; poise: number; finisher: boolean; knock: number } {
  if (player.isDashStrike) return { weight: 'dash', poise: 1.6, finisher: false, knock: 1.25 };
  const finisher =
    player.string === 'LLL' ||
    player.string === 'LLH' ||
    player.string === 'LH' ||
    player.string === 'HH' ||
    player.string === 'CH' ||
    player.string === 'GL' ||
    player.string === 'UP';
  if (player.style === 'charged') return { weight: 'charged', poise: 3.6, finisher: true, knock: 1.85 };
  if (player.style === 'glide') return { weight: 'glide', poise: 2.5, finisher: true, knock: 1.35 };
  if (player.style === 'upper') return { weight: 'upper', poise: 2.9, finisher: true, knock: 1.85 };
  if (player.style === 'heavy') {
    const launcher = player.string === 'HH';
    return { weight: 'heavy', poise: launcher ? 2.8 : 2.5, finisher, knock: launcher ? 1.9 : 1.5 };
  }
  return { weight: 'light', poise: finisher ? 2.1 : 1, finisher, knock: finisher ? 1.25 : 1 };
}

/** Bias the swing toward a nearby foe. A strong stick or mouse aim only allows a small correction. */
function softAim(player: Player, targets: readonly Target[], aimLen: number): void {
  const limit = aimLen > 0.55 ? 0.38 : 0.95;
  let best = limit;
  let yaw = player.yaw;
  for (const target of targets) {
    if (!target.alive) continue;
    const dx = target.x - player.x;
    const dz = target.z - player.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 2.55 || dist < 0.05) continue;
    const diff = Math.abs(wrapAngle(Math.atan2(dx, dz) - player.yaw));
    if (diff < best) {
      best = diff;
      yaw = Math.atan2(dx, dz);
    }
  }
  player.yaw = yaw;
  player.attackYaw = yaw;
}

function endString(player: Player): void {
  player.combo = 0;
  player.string = '';
  player.follow = null;
  player.style = 'light';
  player.charge = 0;
  player.pending = '';
  player.isDashStrike = false;
  player.state = 'free';
  player.stateT = 0;
}

function beginAttack(
  player: Player,
  dashStrike: boolean,
  style: SwingStyle,
  targets: readonly Target[],
  aimLen: number,
): void {
  player.state = 'attack';
  player.stateT = 0;
  player.isDashStrike = dashStrike;
  player.style = dashStrike ? 'light' : style;
  player.dashStrikeTimer = 0;
  player.follow = null;
  player.charge = 0;
  player.pending = '';
  player.hitIds.clear();
  softAim(player, targets, aimLen);
}

function chainSwing(
  player: Player,
  follow: 'light' | 'heavy',
  targets: readonly Target[],
  aimLen: number,
): boolean {
  const route = player.string;
  if (follow === 'light') {
    if (route === 'H') {
      player.string = 'HL';
      player.combo = 0;
      beginAttack(player, false, 'light', targets, aimLen);
      return true;
    }
    if (route === 'L') {
      player.string = 'LL';
      player.combo = 1;
      beginAttack(player, false, 'light', targets, aimLen);
      return true;
    }
    if (route === 'LL') {
      player.string = 'LLL';
      player.combo = 2;
      beginAttack(player, false, 'light', targets, aimLen);
      return true;
    }
    endString(player);
    return false;
  }
  if (route === 'L' || route === 'LL') {
    player.string = route === 'LL' ? 'LLH' : 'LH';
    player.combo = 0;
    beginAttack(player, false, 'heavy', targets, aimLen);
    return true;
  }
  if (route === 'H') {
    player.string = 'HH';
    player.combo = 1;
    beginAttack(player, false, 'heavy', targets, aimLen);
    return true;
  }
  endString(player);
  return false;
}

function beginLeap(
  player: Player,
  input: PlayerInput,
  state: 'burrow' | 'glide',
  cooldown: number,
  iframes: number,
  mods: PlayerModifiers,
): void {
  const len = Math.hypot(input.moveX, input.moveZ);
  if (len > 0.1) {
    player.dodgeX = input.moveX / len;
    player.dodgeZ = input.moveZ / len;
  } else {
    player.dodgeX = Math.sin(player.yaw);
    player.dodgeZ = Math.cos(player.yaw);
  }
  player.yaw = Math.atan2(player.dodgeX, player.dodgeZ);
  player.state = state;
  player.stateT = 0;
  if (state === 'burrow') player.burrowCd = cooldown / Math.max(0.8, mods.speedMul);
  else player.glideCd = cooldown / Math.max(0.8, mods.speedMul);
  player.iframes = Math.max(player.iframes, iframes * mods.iFrameMul);
  player.combo = 0;
  player.string = '';
  player.follow = null;
  player.style = 'light';
  player.charge = 0;
  player.pending = '';
  player.isDashStrike = false;
  player.vx = 0;
  player.vz = 0;
}

function beginHop(player: Player, input: PlayerInput): void {
  const len = Math.hypot(input.moveX, input.moveZ);
  if (len > 0.1) {
    player.dodgeX = input.moveX / len;
    player.dodgeZ = input.moveZ / len;
  } else {
    player.dodgeX = Math.sin(player.yaw);
    player.dodgeZ = Math.cos(player.yaw);
  }
  player.yaw = Math.atan2(player.dodgeX, player.dodgeZ);
  player.state = 'hop';
  player.stateT = 0;
  puffDust(player, 0.85);
  player.hopCd = 0.97;
  player.iframes = Math.max(player.iframes, 0.12);
  player.combo = 0;
  player.string = '';
  player.follow = null;
  player.style = 'light';
  player.charge = 0;
  player.pending = '';
  player.isDashStrike = false;
  player.vx = 0;
  player.vz = 0;
}

function beginPounce(player: Player, input: PlayerInput, mods: PlayerModifiers): void {
  const len = Math.hypot(input.moveX, input.moveZ);
  if (len > 0.1) {
    player.dodgeX = input.moveX / len;
    player.dodgeZ = input.moveZ / len;
  } else {
    player.dodgeX = Math.sin(player.yaw);
    player.dodgeZ = Math.cos(player.yaw);
  }
  player.yaw = Math.atan2(player.dodgeX, player.dodgeZ);
  player.state = 'pounce';
  player.stateT = 0;
  player.pounceCd = TUNE.pounce.time + TUNE.pounce.cooldown / Math.max(0.8, mods.speedMul);
  player.iframes = Math.max(player.iframes, TUNE.pounce.iframes * mods.iFrameMul);
  player.combo = 0;
  player.string = '';
  player.follow = null;
  player.style = 'light';
  player.charge = 0;
  player.pending = '';
  player.isDashStrike = false;
  player.vx = 0;
  player.vz = 0;
}

function ejectFromCircles(
  player: Player,
  dirX: number,
  dirZ: number,
  walls: readonly AABB[],
  circles: readonly Circle[],
): void {
  if (!hits(player.x, player.z, TUNE.playerRadius, [], circles)) return;
  const len = Math.hypot(dirX, dirZ) || 1;
  const dx = dirX / len;
  const dz = dirZ / len;
  const clear = (x: number, z: number) => !hits(x, z, TUNE.playerRadius, walls, circles);
  for (let i = 1; i <= 28; i++) {
    const nx = player.x + dx * 0.3 * i;
    const nz = player.z + dz * 0.3 * i;
    if (clear(nx, nz)) {
      player.x = nx;
      player.z = nz;
      return;
    }
  }
  for (let a = 0; a < 16; a++) {
    const ang = (a / 16) * Math.PI * 2;
    for (let i = 1; i <= 18; i++) {
      const nx = player.x + Math.sin(ang) * 0.35 * i;
      const nz = player.z + Math.cos(ang) * 0.35 * i;
      if (clear(nx, nz)) {
        player.x = nx;
        player.z = nz;
        return;
      }
    }
  }
}

function beginDodge(player: Player, input: PlayerInput, mods: PlayerModifiers): void {
  const len = Math.hypot(input.moveX, input.moveZ);
  if (len > 0.1) {
    player.dodgeX = input.moveX / len;
    player.dodgeZ = input.moveZ / len;
  } else {
    player.dodgeX = Math.sin(player.yaw);
    player.dodgeZ = Math.cos(player.yaw);
  }
  player.yaw = Math.atan2(player.dodgeX, player.dodgeZ);
  player.state = 'dodge';
  player.stateT = 0;
  puffDust(player, 0.7);
  player.dodgeCd = TUNE.rollCooldown / Math.max(0.8, mods.speedMul);
  player.iframes = Math.max(player.iframes, TUNE.rollIFrames * mods.iFrameMul);
  player.combo = 0;
  player.string = '';
  player.follow = null;
  player.style = 'light';
  player.charge = 0;
  player.pending = '';
  player.isDashStrike = false;
  player.vx = 0;
  player.vz = 0;
}

function drift(player: Player, mx: number, mz: number, scale: number, walls: readonly AABB[], blocks: readonly Circle[]): void {
  const len = Math.hypot(mx, mz);
  if (len < 0.01 || scale <= 0) return;
  const moved = slide(player.x, player.z, TUNE.playerRadius, (mx / len) * scale, (mz / len) * scale, walls, blocks);
  player.x = moved.x;
  player.z = moved.z;
}

function knock(player: Player, dt: number, walls: readonly AABB[], blocks: readonly Circle[]): void {
  if (player.vx === 0 && player.vz === 0) return;
  const moved = slide(player.x, player.z, TUNE.playerRadius, player.vx * dt, player.vz * dt, walls, blocks);
  player.x = moved.x;
  player.z = moved.z;
  const damp = Math.exp(-TUNE.knockDecay * dt);
  player.vx *= damp;
  player.vz *= damp;
  if (Math.hypot(player.vx, player.vz) < 0.05) {
    player.vx = 0;
    player.vz = 0;
  }
}

function collectHits(
  player: Player,
  targets: readonly Target[],
  range: number,
  arc: number,
  damage: number,
  comboIndex: number,
  isDashStrike: boolean,
  meta: { weight: SwingWeight; poise: number; finisher: boolean; knock: number },
  marked: boolean,
  walls: readonly AABB[],
  blocks: readonly Circle[],
  out: SwingHit[],
): void {
  const fx = Math.sin(player.attackYaw);
  const fz = Math.cos(player.attackYaw);
  for (const target of targets) {
    if (!target.alive || target.grace > 0 || player.hitIds.has(target.id)) continue;
    const dx = target.x - player.x;
    const dz = target.z - player.z;
    const dist = Math.hypot(dx, dz);
    if (dist > range + target.r) continue;
    if (dist > 0.05 && lineBlocked(player.x, player.z, target.x, target.z, walls, blocks)) continue;
    // Standing on a foe is a hit. atan2(0, 0) is not a facing.
    if (dist > 0.2 && arc < Math.PI * 1.99) {
      const ang = Math.atan2(dx, dz);
      if (Math.abs(wrapAngle(ang - player.attackYaw)) > arc * 0.5) continue;
    }
    player.hitIds.add(target.id);
    const len = dist || 1;
    out.push({
      id: target.id,
      damage,
      dirX: dist === 0 ? fx : dx / len,
      dirZ: dist === 0 ? fz : dz / len,
      comboIndex,
      isDashStrike,
      weight: meta.weight,
      poise: meta.poise,
      finisher: meta.finisher,
      knock: meta.knock,
      marked,
    });
  }
}

function pose(player: Player, dt: number, blocking: boolean, build: BuildState): void {
  const runRatio = Math.min(1, player.moveSpeed / TUNE.playerSpeed);
  player.walkCycle += dt * (2.6 + runRatio * 12.5);

  // Expressive eye blink
  player.blinkTimer -= dt;
  if (player.blinkTimer <= -0.11) player.blinkTimer = 2.6 + Math.random() * 2.8;
  const eyeScaleY = player.blinkTimer < 0 ? 0.16 : 1;
  player.eyeL.scale.y = eyeScaleY;
  player.eyeR.scale.y = eyeScaleY;

  // Ear perk, plus a quick flick every few seconds
  player.earFlick -= dt;
  if (player.earFlick < -0.14) player.earFlick = 2.2 + Math.random() * 3.2;
  const flick = player.earFlick < 0 ? Math.sin((-player.earFlick / 0.14) * Math.PI) * 0.7 : 0;
  const earTwitch = Math.sin(player.age * 3.1) * 0.05;
  player.earL.rotation.x = -runRatio * 0.25 + earTwitch;
  player.earR.rotation.x = -runRatio * 0.25 - earTwitch * 0.6;
  player.earL.rotation.z = 0.28 + flick;
  player.earR.rotation.z = -0.28 - flick * 0.4;

  // 4-leg articulated trot/gallop cycle
  const stride = Math.sin(player.walkCycle) * 0.62 * runRatio;
  const opp = Math.sin(player.walkCycle + Math.PI) * 0.62 * runRatio;
  player.legFL.rotation.x = stride;
  player.legBR.rotation.x = stride;
  player.legFR.rotation.x = opp;
  player.legBL.rotation.x = opp;

  // Tail sway: a slow sweep with a quicker tip, plus the trot wag
  const sway = Math.sin(player.age * (1.7 + runRatio * 1.4));
  const wagFreq = 4.2 + runRatio * 6.0;
  player.tailBase.rotation.y = sway * (0.34 + runRatio * 0.42) + Math.sin(player.age * wagFreq) * 0.1;
  player.tailBase.rotation.x = 0.22 - runRatio * 0.16 + Math.sin(player.age * 2.2) * 0.06;
  player.tailBase.rotation.z = Math.sin(player.age * 1.9 + 0.4) * 0.1;
  player.tailMid.rotation.y = Math.sin(player.age * (1.7 + runRatio * 1.4) - 0.75) * (0.38 + runRatio * 0.2);
  player.tailMid.rotation.x = Math.sin(player.age * 3.1) * 0.07;

  // Billowing scarf trails with speed
  player.scarf.rotation.x = 0.15 + runRatio * 0.55 + Math.sin(player.age * 7.5) * 0.1;
  player.scarf.rotation.y = Math.cos(player.age * 5.2) * (0.12 + runRatio * 0.18);

  // Breathing & stride bounce
  const breath = Math.sin(player.age * 3.2) * 0.03;
  player.torso.scale.set(1 - breath * 0.5, 1 + breath, 1);

  if (player.state === 'attack') {
    const spec = swingSpec(player);
    const u = Math.min(1, player.stateT / spec.time);
    const swingEase = 1 - Math.pow(1 - Math.min(1, u * 1.45), 3);
    const side = player.combo % 2 === 0 ? 1 : -1;

    if (player.isDashStrike) {
      player.torso.rotation.x = 0.28;
      player.torso.rotation.y = 0;
      player.swordArm.rotation.set(0, 0, 0);
      player.swordArm.position.set(0.18, 0.26, 0.26 + Math.sin(u * Math.PI) * 0.32);
      const cyclone = build.hasSynergy('blossom_cyclone');
      player.swipe.scale.setScalar(cyclone ? 1.55 : 1.05);
      player.swipe.rotation.y = cyclone ? u * Math.PI * 2 : 0;
    } else if (player.style !== 'light') {
      const wind = player.style === 'charged' ? 1.25 : player.style === 'upper' ? 0.7 : 1;
      player.torso.rotation.y = Math.sin(u * Math.PI) * 1.35 * wind;
      player.torso.rotation.x = player.style === 'upper' ? -0.55 : 0.32 * wind;
      player.swordArm.rotation.y = (u - 0.2) * 2.4;
      player.swordArm.position.set(0.22, 0.26, 0.2);
      player.tailBase.rotation.y = Math.sin(u * Math.PI) * 0.9;
      player.swipe.scale.setScalar(player.style === 'charged' ? 1.5 : 1.28);
      player.swipe.rotation.y = u * 1.6;
    } else if (player.combo === 2) {
      // 3rd hit spinning cleave
      const spin = u * Math.PI * 2;
      player.torso.rotation.y = spin;
      player.torso.rotation.x = 0.14;
      player.swordArm.rotation.y = 0.35;
      player.swordArm.position.set(0.28, 0.26, 0.16);
      player.swipe.scale.setScalar(build.has('gale') ? 1.35 : 1.16);
      player.swipe.rotation.y = spin;
    } else {
      const ang = side * (-1.35 + 2.75 * swingEase);
      player.torso.rotation.y = ang * 0.42;
      player.torso.rotation.x = 0.12;
      player.swordArm.rotation.y = ang;
      player.swordArm.position.set(0.24, 0.26, 0.16);
      player.swipe.scale.setScalar(build.has('gale') ? 1.2 : 1.0);
      player.swipe.rotation.y = ang * 0.4;
    }
    player.swipe.visible = u >= spec.active[0] && u <= spec.active[1];
  } else {
    player.torso.rotation.y = THREE.MathUtils.damp(player.torso.rotation.y, 0, 12, dt);
    player.torso.rotation.x = THREE.MathUtils.damp(player.torso.rotation.x, runRatio * 0.16, 10, dt);
    player.swordArm.position.set(0.26, 0.26 + Math.sin(player.age * 3.2) * 0.015, 0.12);
    player.swordArm.rotation.set(player.charge > 0.05 ? -0.7 : 0, 0.2 + Math.sin(player.walkCycle) * 0.12 * runRatio, 0);
    if (player.charge > 0.05) player.torso.rotation.x = 0.4;
    player.swipe.visible = false;
  }

  // Shield & parry stance
  const shieldRaise = blocking ? 1 : 0;
  player.shieldArm.position.x = THREE.MathUtils.lerp(-0.26, -0.06, shieldRaise);
  player.shieldArm.position.z = THREE.MathUtils.lerp(0.16, 0.34, shieldRaise);
  player.shieldArm.rotation.y = THREE.MathUtils.lerp(-0.35, 0.05, shieldRaise);

  const showAura = blocking || player.parryGlow > 0.05;
  player.shieldAura.visible = showAura;
  const auraMat = player.shieldAura.material as THREE.MeshStandardNodeMaterial;
  auraMat.opacity = player.parryGlow > 0.05 ? 0.8 : blocking ? (player.parryTimer > 0 ? 0.58 : 0.36) : 0;
  player.shieldAura.scale.setScalar(1 + player.parryGlow * 0.45);

  // Dodge tuck & somersault, or a higher foxfire arc
  if (player.state === 'dodge') {
    const u = player.stateT / TUNE.rollTime;
    player.hips.rotation.x = u * Math.PI * 2;
    player.hips.position.y = 0.28 + Math.sin(u * Math.PI) * 0.24;
  } else if (player.state === 'pounce') {
    const u = Math.min(1, player.stateT / TUNE.pounce.time);
    player.hips.rotation.x = -0.55 + Math.sin(u * Math.PI) * 0.35;
    player.hips.position.y = 0.42 + Math.sin(u * Math.PI) * 0.72;
    player.scarf.rotation.x = 1.05;
  } else if (player.state === 'burrow') {
    const u = Math.min(1, player.stateT / TUNE.burrow.time);
    player.hips.position.y = 0.08 + Math.sin(u * Math.PI) * 0.05;
    player.hips.rotation.x = 0.4;
    player.scarf.rotation.x = 0.2;
  } else if (player.state === 'glide') {
    const u = Math.min(1, player.stateT / TUNE.glide.time);
    player.hips.position.y = 0.7 + Math.sin(u * Math.PI) * 0.35;
    player.hips.rotation.x = -0.35;
    player.scarf.rotation.x = 1.25;
  } else if (player.state === 'hop') {
    const u = Math.min(1, player.stateT / 0.42);
    player.hips.position.y = 0.34 + Math.sin(u * Math.PI) * 0.82;
    player.hips.rotation.x = -0.42;
    player.scarf.rotation.x = 0.95;
  } else {
    player.hips.rotation.x = 0;
    const strideBob = Math.abs(Math.sin(player.walkCycle)) * 0.08 * runRatio;
    player.hips.position.y = 0.26 + strideBob;
    if (runRatio > 0.55) {
      player.stepDust -= dt;
      if (player.stepDust <= 0) {
        player.stepDust = 0.24;
        puffDust(player, 0.4);
      }
    }
  }

  const airborne = player.state === 'pounce' || player.state === 'glide' || player.state === 'hop';
  if (airborne && !player.wasAir) player.jumpStretch = 1;
  if (!airborne && player.wasAir) {
    player.landSquash = 1;
    puffDust(player, 1);
  }
  player.wasAir = airborne;
  if (!airborne) player.jumpStretch = Math.max(0, player.jumpStretch - dt * 3.4);
  else player.jumpStretch = Math.max(0.5, player.jumpStretch - dt * 1.6);
  player.landSquash = Math.max(0, player.landSquash - dt * 4.2);
  const stretch = player.jumpStretch;
  const squash = player.landSquash;
  player.hips.scale.set(1 + squash * 0.22 - stretch * 0.1, 1 - squash * 0.28 + stretch * 0.24, 1 + squash * 0.18 - stretch * 0.08);

  for (const puff of player.dust) {
    if (puff.life <= 0) {
      puff.mesh.visible = false;
      continue;
    }
    puff.life -= dt;
    puff.mesh.position.y += dt * 0.7;
    const u = 1 - Math.max(0, puff.life) / puff.max;
    puff.mesh.scale.setScalar(puff.base * (1 + u * 0.85));
    const material = puff.mesh.material as THREE.MeshStandardNodeMaterial;
    material.opacity = Math.max(0, 1 - u) * 0.4;
  }
}

function sync(player: Player): void {
  player.root.position.set(player.x, 0, player.z);
  player.yawPivot.rotation.y = player.yaw;
}
