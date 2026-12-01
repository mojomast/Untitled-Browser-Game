import {
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  MeshStandardNodeMaterial,
  Object3D,
  TorusGeometry,
  type BufferGeometry,
} from 'three/webgpu';

export type FoeModel = {
  root: Group;
  update(dt: number, state: string): void;
  dispose(): void;
};

function finishModel(
  root: Group,
  materials: MeshStandardNodeMaterial[],
  update: (dt: number, state: string) => void,
): FoeModel {
  return {
    root,
    update,
    dispose: () => {
      root.removeFromParent();
      root.traverse((object) => {
        if (object instanceof Mesh) object.geometry.dispose();
      });
      for (const material of materials) material.dispose();
      root.clear();
    },
  };
}

function part(geometry: BufferGeometry, material: MeshStandardNodeMaterial): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

function hexerModel(): FoeModel {
  const root = new Group();
  const material = new MeshStandardNodeMaterial({
    color: 0x8b52c7,
    emissive: new Color(0x6b24b8),
    emissiveIntensity: 0.55,
    roughness: 0.42,
    metalness: 0.38,
    flatShading: true,
  });
  const ring = part(new TorusGeometry(0.58, 0.055, 5, 20), material);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 1.62;
  root.add(ring);

  const shards = new InstancedMesh(new IcosahedronGeometry(0.12, 0), material, 4);
  shards.castShadow = false;
  shards.receiveShadow = false;
  root.add(shards);
  const dummy = new Object3D();
  let clock = 0;
  let stateClock = 0;
  let previousState = '';

  return finishModel(root, [material], (dt, state) => {
    clock += dt;
    stateClock = state === previousState ? stateClock + dt : 0;
    previousState = state;
    const active = state === 'tele' || state === 'cast';
    material.emissiveIntensity = active ? 1.45 + Math.sin(stateClock * 24) * 0.3 : 0.55;
    ring.position.y = 1.62 + Math.sin(clock * 2.8) * 0.09;
    ring.rotation.z += dt * (active ? 2.8 : 0.8);
    for (let i = 0; i < 4; i++) {
      const angle = clock * (active ? 3.4 : 1.35) + i * Math.PI * 0.5;
      dummy.position.set(Math.cos(angle) * 0.72, 1.1 + Math.sin(angle * 2) * 0.12, Math.sin(angle) * 0.72);
      dummy.rotation.set(angle * 0.6, angle, angle * 0.35);
      dummy.updateMatrix();
      shards.setMatrixAt(i, dummy.matrix);
    }
    shards.instanceMatrix.needsUpdate = true;
  });
}

function gargoyleModel(): FoeModel {
  const root = new Group();
  const material = new MeshStandardNodeMaterial({
    color: 0x737987,
    emissive: new Color(0x31394c),
    emissiveIntensity: 0.12,
    roughness: 0.94,
    metalness: 0.02,
    flatShading: true,
  });
  const body = part(new IcosahedronGeometry(0.48, 0), material);
  body.scale.set(0.9, 1.25, 0.78);
  body.position.y = 0.88;
  body.castShadow = true;
  root.add(body);

  const leftWing = new Group();
  const rightWing = new Group();
  leftWing.position.set(-0.3, 1.08, -0.08);
  rightWing.position.set(0.3, 1.08, -0.08);
  const leftMesh = part(new BoxGeometry(0.72, 0.12, 0.52), material);
  const rightMesh = part(new BoxGeometry(0.72, 0.12, 0.52), material);
  leftMesh.position.x = -0.34;
  rightMesh.position.x = 0.34;
  leftMesh.rotation.y = -0.28;
  rightMesh.rotation.y = 0.28;
  leftWing.add(leftMesh);
  rightWing.add(rightMesh);
  root.add(leftWing, rightWing);

  const leftHorn = part(new ConeGeometry(0.11, 0.44, 5), material);
  const rightHorn = part(new ConeGeometry(0.11, 0.44, 5), material);
  leftHorn.position.set(-0.22, 1.48, 0.03);
  rightHorn.position.set(0.22, 1.48, 0.03);
  leftHorn.rotation.z = 0.34;
  rightHorn.rotation.z = -0.34;
  root.add(leftHorn, rightHorn);

  let stateClock = 0;
  let previousState = '';
  return finishModel(root, [material], (dt, state) => {
    stateClock = state === previousState ? stateClock + dt : 0;
    previousState = state;
    const active = state === 'tele' || state === 'cast';
    const flare = state === 'sleep' ? 0 : active || state === 'charge' || state === 'slam' ? 1.25 : 0.8;
    const blend = Math.min(1, dt * 9);
    leftWing.rotation.z += (-1.08 + flare * 0.66 - leftWing.rotation.z) * blend;
    rightWing.rotation.z += (1.08 - flare * 0.66 - rightWing.rotation.z) * blend;
    body.rotation.y += dt * (state === 'sleep' ? 0 : 0.3);
    material.emissiveIntensity = active ? 0.8 + Math.sin(stateClock * 20) * 0.2 : 0.12;
  });
}

function miteModel(): FoeModel {
  const root = new Group();
  const material = new MeshStandardNodeMaterial({
    color: 0xe84d1c,
    emissive: new Color(0xff3c08),
    emissiveIntensity: 1.05,
    roughness: 0.48,
    metalness: 0.12,
    flatShading: true,
  });
  const core = part(new IcosahedronGeometry(0.25, 0), material);
  core.position.y = 0.42;
  root.add(core);

  const spikes = new InstancedMesh(new ConeGeometry(0.075, 0.3, 4), material, 6);
  spikes.castShadow = false;
  spikes.receiveShadow = false;
  const dummy = new Object3D();
  for (let i = 0; i < 6; i++) {
    const angle = i * Math.PI / 3;
    dummy.position.set(Math.cos(angle) * 0.25, 0.43, Math.sin(angle) * 0.25);
    dummy.rotation.set(Math.PI * 0.5, 0, -angle);
    dummy.updateMatrix();
    spikes.setMatrixAt(i, dummy.matrix);
  }
  spikes.instanceMatrix.needsUpdate = true;
  root.add(spikes);

  let clock = 0;
  let stateClock = 0;
  let previousState = '';
  return finishModel(root, [material], (dt, state) => {
    clock += dt;
    stateClock = state === previousState ? stateClock + dt : 0;
    previousState = state;
    const active = state === 'tele' || state === 'cast';
    root.position.y = 0.04 + Math.sin(clock * 8) * 0.045;
    core.rotation.y += dt * (active ? 8 : 3.2);
    const pulse = active ? 1.18 + Math.sin(stateClock * 28) * 0.12 : 1;
    core.scale.setScalar(pulse);
    material.emissiveIntensity = active ? 1.9 : 1.05;
  });
}

function sentinelModel(): FoeModel {
  const root = new Group();
  const prismMaterial = new MeshStandardNodeMaterial({
    color: 0x55a9c7,
    emissive: new Color(0x174c70),
    emissiveIntensity: 0.42,
    roughness: 0.28,
    metalness: 0.52,
    flatShading: true,
  });
  const lensMaterial = new MeshStandardNodeMaterial({
    color: 0xb8f5ff,
    emissive: new Color(0x54dfff),
    emissiveIntensity: 1.4,
    roughness: 0.2,
    metalness: 0.15,
    flatShading: true,
  });
  const base = part(new CylinderGeometry(0.46, 0.58, 0.34, 6), prismMaterial);
  base.position.y = 0.18;
  root.add(base);
  const prism = part(new CylinderGeometry(0.3, 0.3, 0.9, 3), prismMaterial);
  prism.position.y = 0.86;
  root.add(prism);
  const lens = part(new IcosahedronGeometry(0.16, 0), lensMaterial);
  lens.position.set(0, 0.9, 0.4);
  root.add(lens);
  const frontRing = part(new TorusGeometry(0.23, 0.035, 4, 12), lensMaterial);
  frontRing.position.set(0, 0.9, 0.37);
  root.add(frontRing);

  let clock = 0;
  let stateClock = 0;
  let previousState = '';
  return finishModel(root, [prismMaterial, lensMaterial], (dt, state) => {
    clock += dt;
    stateClock = state === previousState ? stateClock + dt : 0;
    previousState = state;
    const active = state === 'tele' || state === 'cast';
    prism.rotation.y += dt * (active ? 2.8 : 0.75);
    prism.position.y = 0.86 + Math.sin(clock * 2.2) * 0.045;
    lens.position.y = prism.position.y;
    frontRing.position.y = prism.position.y;
    const lensScale = active ? 1.15 + Math.sin(stateClock * 25) * 0.18 : 1;
    lens.scale.setScalar(lensScale);
    prismMaterial.emissiveIntensity = active ? 0.85 : 0.42;
    lensMaterial.emissiveIntensity = active ? 2.25 : 1.4;
  });
}

function galeModel(kind: string): FoeModel {
  const root = new Group();
  const colors: Record<string, [number, number]> = {
    caster: [0x7ec8ff, 0x1c6ea8],
    charger: [0x8fd0c2, 0x1d4a44],
    swooper: [0x9ad7ff, 0x24557a],
    burrower: [0xc4a06a, 0x5a3d22],
    splitter: [0xd0b0e8, 0x6a3d88],
    harrier: [0x6ec8ff, 0x163e66],
  };
  const pair = colors[kind] ?? [0xffffff, 0x334455];
  const material = new MeshStandardNodeMaterial({
    color: pair[0],
    emissive: new Color(pair[1]),
    emissiveIntensity: 0.55,
    roughness: 0.42,
    metalness: 0.22,
    flatShading: true,
  });
  const body = part(new IcosahedronGeometry(kind === 'harrier' ? 0.46 : 0.3, 0), material);
  body.position.y = kind === 'burrower' ? 0.32 : 0.95;
  body.scale.y = kind === 'burrower' ? 0.55 : 1;
  root.add(body);

  if (kind === 'caster' || kind === 'harrier') {
    const ring = part(new TorusGeometry(kind === 'harrier' ? 0.62 : 0.48, 0.05, 5, 16), material);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = kind === 'harrier' ? 1.7 : 1.45;
    root.add(ring);
  }
  if (kind === 'charger') {
    const shield = part(new BoxGeometry(0.62, 0.78, 0.08), material);
    shield.position.set(0, 0.9, 0.42);
    root.add(shield);
  }
  if (kind === 'swooper' || kind === 'harrier') {
    const left = part(new BoxGeometry(0.7, 0.08, 0.28), material);
    const right = part(new BoxGeometry(0.7, 0.08, 0.28), material);
    left.position.set(-0.55, kind === 'harrier' ? 1.15 : 1.05, 0);
    right.position.set(0.55, kind === 'harrier' ? 1.15 : 1.05, 0);
    left.rotation.z = 0.35;
    right.rotation.z = -0.35;
    root.add(left, right);
  }
  if (kind === 'burrower') {
    const mound = part(new CylinderGeometry(0.46, 0.55, 0.16, 7), material);
    mound.position.y = 0.08;
    root.add(mound);
  }
  if (kind === 'splitter') {
    const twin = part(new IcosahedronGeometry(0.18, 0), material);
    twin.position.set(0.28, 0.7, 0.1);
    root.add(twin);
  }
  if (kind === 'harrier') {
    const crown = part(new ConeGeometry(0.18, 0.42, 5), material);
    crown.position.y = 1.55;
    root.add(crown);
  }

  let clock = 0;
  return finishModel(root, [material], (dt, state) => {
    clock += dt;
    const active = state === 'tele' || state === 'cast' || state === 'charge';
    material.emissiveIntensity = active ? 1.15 : 0.45;
    body.rotation.y += dt * (active ? 2.4 : 0.8);
    if (kind === 'swooper' || (kind === 'harrier' && state !== 'slam' && state !== 'hurt')) {
      root.position.y = Math.sin(clock * 6) * 0.06;
    }
  });
}

export function attachFoeModel(kind: string, parent: Object3D): FoeModel | null {
  const model = kind === 'hexer' ? hexerModel()
    : kind === 'gargoyle' ? gargoyleModel()
      : kind === 'mite' ? miteModel()
        : kind === 'sentinel' ? sentinelModel()
          : kind === 'caster' || kind === 'charger' || kind === 'swooper' || kind === 'burrower' || kind === 'splitter' || kind === 'harrier'
            ? galeModel(kind)
            : null;
  if (model) parent.add(model.root);
  return model;
}
