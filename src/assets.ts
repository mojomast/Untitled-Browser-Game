import { CanvasTexture, ClampToEdgeWrapping, NearestFilter, RepeatWrapping, SRGBColorSpace, Texture } from 'three/webgpu';

const root = import.meta.env.BASE_URL;

function url(path: string): string {
  return `${root}px/${path}`;
}

function loadImage(path: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load ${path}`));
    img.src = url(path);
  });
}

function ctx2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const g = c.getContext('2d');
  if (!g) throw new Error('2d canvas unavailable');
  g.imageSmoothingEnabled = false;
  return g;
}

/** Four-frame scuttle: the source sheets are single poses, so the legs shift a pixel. */
function walkFrames(img: HTMLImageElement, legAt: number): HTMLCanvasElement[] {
  const shifts = [0, 1, 0, -1];
  const split = Math.floor(img.height * legAt);
  return shifts.map((shift) => {
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const g = ctx2d(c);
    g.drawImage(img, 0, 0, img.width, split, 0, 0, img.width, split);
    g.drawImage(img, 0, split, img.width, img.height - split, shift, split, img.width, img.height - split);
    return c;
  });
}

function stillFrames(img: HTMLImageElement, count: number): HTMLCanvasElement[] {
  const frames: HTMLCanvasElement[] = [];
  for (let i = 0; i < count; i++) {
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const g = ctx2d(c);
    g.drawImage(img, i % 2 === 0 ? 0 : 1, 0);
    frames.push(c);
  }
  return frames;
}

/**
 * columns[col][row], row 0 at the top of the sheet.
 * UV math in billboard.ts assumes this packing and flipY = true.
 */
function packSheet(columns: HTMLCanvasElement[][], align: 'bottom' | 'center'): HTMLCanvasElement {
  const cols = columns.length;
  const rows = columns[0].length;
  let fw = 1;
  let fh = 1;
  for (const column of columns) {
    for (const frame of column) {
      fw = Math.max(fw, frame.width);
      fh = Math.max(fh, frame.height);
    }
  }
  const sheet = document.createElement('canvas');
  sheet.width = fw * cols;
  sheet.height = fh * rows;
  const g = ctx2d(sheet);
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      const frame = columns[c][r];
      const dx = c * fw + Math.floor((fw - frame.width) / 2);
      const dy = r * fh + (align === 'bottom' ? fh - frame.height : Math.floor((fh - frame.height) / 2));
      g.drawImage(frame, dx, dy);
    }
  }
  return sheet;
}

/** One row of frames, left to right, for the flipbook shader. */
function rowSheet(imgs: HTMLImageElement[]): HTMLCanvasElement {
  const frames = imgs.map((img) => {
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    ctx2d(c).drawImage(img, 0, 0);
    return [c];
  });
  return packSheet(frames, 'center');
}

function canvasTex(source: HTMLCanvasElement | HTMLImageElement, repeat: boolean): Texture {
  const tex = source instanceof HTMLCanvasElement ? new CanvasTexture(source) : new Texture(source);
  tex.colorSpace = SRGBColorSpace;
  tex.magFilter = NearestFilter;
  tex.minFilter = NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = repeat ? RepeatWrapping : ClampToEdgeWrapping;
  tex.wrapT = repeat ? RepeatWrapping : ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

export type Bank = {
  knight: Texture;
  knightCols: number;
  knightRows: number;
  beetle: Texture;
  beetleCols: number;
  beetleRows: number;
  slash: Texture;
  dust: Texture;
  impact: Texture;
  spark: Texture;
  flame: Texture;
  smoke: Texture;
  key: Texture;
  chestClosed: Texture;
  chestOpen: Texture;
  barrel: Texture;
  sign: Texture;
  bush: Texture;
  rock: Texture;
  grass: Texture;
  cobble: Texture;
  dungeon: Texture;
  stone: Texture;
  moss: Texture;
  wall: Texture;
  wallAlt: Texture;
  wood: Texture;
};

async function frames(prefix: string): Promise<HTMLImageElement[]> {
  return Promise.all([1, 2, 3, 4].map((i) => loadImage(`vfx/${prefix}_${i}.png`)));
}

export async function loadBank(): Promise<Bank> {
  const [
    kFront,
    kBack,
    kSide,
    kThree,
    bFront,
    bSide,
    bAlert,
    slashImgs,
    dustImgs,
    impactImgs,
    sparkImgs,
    flameImgs,
    smokeImgs,
    key,
    chestClosed,
    chestOpen,
    barrel,
    sign,
    bush,
    rock,
    grass,
    cobble,
    dungeon,
    stone,
    moss,
    wall,
    wallAlt,
    wood,
  ] = await Promise.all([
    loadImage('knight_front.png'),
    loadImage('knight_back.png'),
    loadImage('knight_side.png'),
    loadImage('knight_three_quarter.png'),
    loadImage('beetle_front.png'),
    loadImage('beetle_side.png'),
    loadImage('beetle_alert.png'),
    frames('slash'),
    frames('dust'),
    frames('impact'),
    frames('spark'),
    frames('flame'),
    frames('smoke'),
    loadImage('iron_key.png'),
    loadImage('props/chest_closed.png'),
    loadImage('props/chest_open.png'),
    loadImage('props/barrel.png'),
    loadImage('props/signpost.png'),
    loadImage('props/bush.png'),
    loadImage('props/rock.png'),
    loadImage('tiles/grass.png'),
    loadImage('tiles/cobble.png'),
    loadImage('tiles/dungeon.png'),
    loadImage('tiles/stone.png'),
    loadImage('tiles/moss.png'),
    loadImage('tiles/wall.png'),
    loadImage('tiles/wall_b.png'),
    loadImage('tiles/wood.png'),
  ]);

  const knightSheet = packSheet([
    walkFrames(kFront, 0.72),
    walkFrames(kThree, 0.72),
    walkFrames(kSide, 0.72),
    walkFrames(kBack, 0.72),
  ], 'bottom');
  const beetleSheet = packSheet([
    walkFrames(bFront, 0.58),
    walkFrames(bSide, 0.5),
    stillFrames(bAlert, 4),
  ], 'bottom');

  return {
    knight: canvasTex(knightSheet, false),
    knightCols: 4,
    knightRows: 4,
    beetle: canvasTex(beetleSheet, false),
    beetleCols: 3,
    beetleRows: 4,
    slash: canvasTex(rowSheet(slashImgs), false),
    dust: canvasTex(rowSheet(dustImgs), false),
    impact: canvasTex(rowSheet(impactImgs), false),
    spark: canvasTex(rowSheet(sparkImgs), false),
    flame: canvasTex(rowSheet(flameImgs), false),
    smoke: canvasTex(rowSheet(smokeImgs), false),
    key: canvasTex(key, false),
    chestClosed: canvasTex(chestClosed, false),
    chestOpen: canvasTex(chestOpen, false),
    barrel: canvasTex(barrel, false),
    sign: canvasTex(sign, false),
    bush: canvasTex(bush, false),
    rock: canvasTex(rock, false),
    grass: canvasTex(grass, true),
    cobble: canvasTex(cobble, true),
    dungeon: canvasTex(dungeon, true),
    stone: canvasTex(stone, true),
    moss: canvasTex(moss, true),
    wall: canvasTex(wall, true),
    wallAlt: canvasTex(wallAlt, true),
    wood: canvasTex(wood, true),
  };
}
