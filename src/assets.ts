import {
  CanvasTexture,
  ClampToEdgeWrapping,
  NearestFilter,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  Texture,
} from 'three/webgpu';
import { pxPath } from './core/assetpath.ts';

export function pxUrl(path: string): string {
  return pxPath(import.meta.env.BASE_URL, path);
}

function loadImage(path: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load ${path}`));
    img.src = pxUrl(path);
  });
}

function ctx2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) throw new Error('2d canvas unavailable');
  g.imageSmoothingEnabled = false;
  return g;
}

/** Four-frame scuttle/walk: the source sheets are single poses, so the lower half shifts a pixel. */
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

function floatFrames(img: HTMLImageElement): HTMLCanvasElement[] {
  const dy = [0, -1, -2, -1];
  return dy.map((offset) => {
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    ctx2d(c).drawImage(img, 0, offset);
    return c;
  });
}

function stillFrames(img: HTMLImageElement, count: number): HTMLCanvasElement[] {
  const frames: HTMLCanvasElement[] = [];
  for (let i = 0; i < count; i++) {
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    ctx2d(c).drawImage(img, i % 2 === 0 ? 0 : 1, 0);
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

function toCanvas(src: HTMLCanvasElement | HTMLImageElement): HTMLCanvasElement {
  if (src instanceof HTMLCanvasElement) return src;
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  ctx2d(c).drawImage(src, 0, 0);
  return c;
}

/**
 * Derive a pixel-exact tangent-space normal map from a pixel-art sprite or tile:
 * - For sprites (`pillow > 0`): computes an inward silhouette distance field ("pillow")
 *   so dynamic point lights and directional sun wrap smoothly across the character body.
 * - Combines with a 3x3 Sobel luminance gradient (`detail`) so painted armor ridges,
 *   cobblestones, and bricks catch grazing torchlight.
 */
function buildNormalCanvas(
  source: HTMLCanvasElement | HTMLImageElement,
  repeat: boolean,
  pillowWeight: number,
  detailWeight: number,
): HTMLCanvasElement {
  const src = toCanvas(source);
  const w = src.width;
  const h = src.height;
  const data = ctx2d(src).getImageData(0, 0, w, h).data;
  const n = w * h;
  const lum = new Float32Array(n);
  const alpha = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const a = data[i * 4 + 3];
    alpha[i] = a > 90 ? 1 : 0;
    lum[i] = (0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]) / 255;
  }

  // Fast two-pass Chamfer distance transform for silhouette pillow inflation
  const dist = new Float32Array(n);
  if (pillowWeight > 0) {
    const INF = 1e4;
    for (let i = 0; i < n; i++) dist[i] = alpha[i] ? INF : 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        let d = dist[idx];
        if (d === 0) continue;
        if (x > 0) d = Math.min(d, dist[idx - 1] + 1);
        if (y > 0) d = Math.min(d, dist[idx - w] + 1);
        if (x > 0 && y > 0) d = Math.min(d, dist[idx - w - 1] + 1.414);
        if (x + 1 < w && y > 0) d = Math.min(d, dist[idx - w + 1] + 1.414);
        dist[idx] = d;
      }
    }
    for (let y = h - 1; y >= 0; y--) {
      for (let x = w - 1; x >= 0; x--) {
        const idx = y * w + x;
        let d = dist[idx];
        if (d === 0) continue;
        if (x + 1 < w) d = Math.min(d, dist[idx + 1] + 1);
        if (y + 1 < h) d = Math.min(d, dist[idx + w] + 1);
        if (x + 1 < w && y + 1 < h) d = Math.min(d, dist[idx + w + 1] + 1.414);
        if (x > 0 && y + 1 < h) d = Math.min(d, dist[idx + w - 1] + 1.414);
        dist[idx] = Math.min(d, 7);
      }
    }
  }

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const og = ctx2d(out);
  const imgData = og.createImageData(w, h);
  const px = imgData.data;

  const sampleIdx = (x: number, y: number): number => {
    const sx = repeat ? ((x % w) + w) % w : Math.max(0, Math.min(w - 1, x));
    const sy = repeat ? ((y % h) + h) % h : Math.max(0, Math.min(h - 1, y));
    return sy * w + sx;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const o = idx * 4;
      if (!repeat && !alpha[idx]) {
        px[o] = 128;
        px[o + 1] = 128;
        px[o + 2] = 255;
        px[o + 3] = 255;
        continue;
      }

      // Sobel luminance height gradient
      const tl = lum[sampleIdx(x - 1, y - 1)];
      const t = lum[sampleIdx(x, y - 1)];
      const tr = lum[sampleIdx(x + 1, y - 1)];
      const l = lum[sampleIdx(x - 1, y)];
      const r = lum[sampleIdx(x + 1, y)];
      const bl = lum[sampleIdx(x - 1, y + 1)];
      const b = lum[sampleIdx(x, y + 1)];
      const br = lum[sampleIdx(x + 1, y + 1)];

      let nx = -((tr + 2 * r + br) - (tl + 2 * l + bl)) * detailWeight;
      // OpenGL tangent-space convention: +Y is UP (invert canvas row direction)
      let ny = ((bl + 2 * b + br) - (tl + 2 * t + tr)) * detailWeight;

      if (pillowWeight > 0) {
        const dL = dist[sampleIdx(x - 1, y)];
        const dR = dist[sampleIdx(x + 1, y)];
        const dT = dist[sampleIdx(x, y - 1)];
        const dB = dist[sampleIdx(x, y + 1)];
        // Smooth bevel curve: steepest near silhouette edges, flatter toward center
        const bevel = Math.max(0.15, 1 - dist[idx] / 7.5);
        nx += -(dR - dL) * 0.24 * pillowWeight * bevel;
        ny += (dB - dT) * 0.24 * pillowWeight * bevel;
      }

      const nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      px[o] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      px[o + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      px[o + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      px[o + 3] = 255;
    }
  }
  og.putImageData(imgData, 0, 0);
  return out;
}

function colorTex(source: HTMLCanvasElement | HTMLImageElement, repeat: boolean): Texture {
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

function normalTex(
  source: HTMLCanvasElement | HTMLImageElement,
  repeat: boolean,
  pillowWeight: number,
  detailWeight: number,
): Texture {
  const canvas = buildNormalCanvas(source, repeat, pillowWeight, detailWeight);
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = NoColorSpace;
  tex.magFilter = NearestFilter;
  tex.minFilter = NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = repeat ? RepeatWrapping : ClampToEdgeWrapping;
  tex.wrapT = repeat ? RepeatWrapping : ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

export type LitTex = {
  map: Texture;
  normal: Texture;
};

function litSprite(source: HTMLCanvasElement | HTMLImageElement, pillow = 1.0, detail = 0.65): LitTex {
  return {
    map: colorTex(source, false),
    normal: normalTex(source, false, pillow, detail),
  };
}

function litTile(source: HTMLImageElement, detail = 0.85): LitTex {
  return {
    map: colorTex(source, true),
    normal: normalTex(source, true, 0, detail),
  };
}

export type Bank = {
  knight: LitTex;
  knightCols: number;
  knightRows: number;
  beetle: LitTex;
  beetleCols: number;
  beetleRows: number;
  skeleton: LitTex;
  skeletonCols: number;
  skeletonRows: number;
  wisp: LitTex;
  wispCols: number;
  wispRows: number;
  golem: LitTex;
  golemCols: number;
  golemRows: number;

  slash: Texture;
  dust: Texture;
  impact: Texture;
  spark: Texture;
  flame: Texture;
  smoke: Texture;
  bolt: Texture;
  ice: Texture;
  heal: Texture;

  key: LitTex;
  chestClosed: LitTex;
  chestOpen: LitTex;
  barrel: LitTex;
  sign: LitTex;
  bush: LitTex;
  berryBush: LitTex;
  rock: LitTex;
  altar: LitTex;
  campfire: LitTex;
  crystalProp: LitTex;
  lamppost: LitTex;
  oakTree: LitTex;
  lanternTree: LitTex;

  grass: LitTex;
  dungeon: LitTex;
  moss: LitTex;
  brick: LitTex;
  wall: LitTex;
  wallAlt: LitTex;
  wood: LitTex;
};

async function frames(prefix: string): Promise<HTMLImageElement[]> {
  return Promise.all([1, 2, 3, 4].map((i) => loadImage(`vfx/${prefix}_${i}.png`)));
}

export async function loadBank(): Promise<Bank> {
  const [
    kFront, kBack, kSide, kThree,
    bFront, bSide, bAlert,
    skFront, skSide, skAlert,
    wFront, wSide, wAlert,
    gFront, gSide, gAlert,
    slashImgs, dustImgs, impactImgs, sparkImgs, flameImgs, smokeImgs, boltImgs, iceImgs, healImgs,
    key, chestClosed, chestOpen, barrel, sign, bush, berryBush, rock,
    altar, campfire, crystalProp, lamppost, oakTree, lanternTree,
    grass, dungeon, moss, brick, wall, wallAlt, wood,
  ] = await Promise.all([
    loadImage('knight_front.png'),
    loadImage('knight_back.png'),
    loadImage('knight_side.png'),
    loadImage('knight_three_quarter.png'),
    loadImage('beetle_front.png'),
    loadImage('beetle_side.png'),
    loadImage('beetle_alert.png'),
    loadImage('skeleton_front.png'),
    loadImage('skeleton_side.png'),
    loadImage('skeleton_alert.png'),
    loadImage('wisp_front.png'),
    loadImage('wisp_side.png'),
    loadImage('wisp_alert.png'),
    loadImage('golem_front.png'),
    loadImage('golem_side.png'),
    loadImage('golem_alert.png'),
    frames('slash'),
    frames('dust'),
    frames('impact'),
    frames('spark'),
    frames('flame'),
    frames('smoke'),
    frames('bolt'),
    frames('ice'),
    frames('heal'),
    loadImage('iron_key.png'),
    loadImage('props/chest_closed.png'),
    loadImage('props/chest_open.png'),
    loadImage('props/barrel.png'),
    loadImage('props/signpost.png'),
    loadImage('props/bush.png'),
    loadImage('props/berry_bush.png'),
    loadImage('props/rock.png'),
    loadImage('props/altar.png'),
    loadImage('props/campfire.png'),
    loadImage('props/crystal.png'),
    loadImage('props/lamppost.png'),
    loadImage('props/oak_tree.png'),
    loadImage('props/lantern_tree.png'),
    loadImage('tiles/grass.png'),
    loadImage('tiles/dungeon.png'),
    loadImage('tiles/moss.png'),
    loadImage('tiles/brick.png'),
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

  const skeletonSheet = packSheet([
    walkFrames(skFront, 0.68),
    walkFrames(skSide, 0.66),
    stillFrames(skAlert, 4),
  ], 'bottom');

  const wispSheet = packSheet([
    floatFrames(wFront),
    floatFrames(wSide),
    stillFrames(wAlert, 4),
  ], 'bottom');

  const golemSheet = packSheet([
    walkFrames(gFront, 0.65),
    walkFrames(gSide, 0.62),
    stillFrames(gAlert, 4),
  ], 'bottom');

  return {
    knight: litSprite(knightSheet, 1.1, 0.75),
    knightCols: 4,
    knightRows: 4,
    beetle: litSprite(beetleSheet, 1.15, 0.8),
    beetleCols: 3,
    beetleRows: 4,
    skeleton: litSprite(skeletonSheet, 0.95, 0.75),
    skeletonCols: 3,
    skeletonRows: 4,
    wisp: litSprite(wispSheet, 0.85, 0.5),
    wispCols: 3,
    wispRows: 4,
    golem: litSprite(golemSheet, 1.25, 0.95),
    golemCols: 3,
    golemRows: 4,

    slash: colorTex(rowSheet(slashImgs), false),
    dust: colorTex(rowSheet(dustImgs), false),
    impact: colorTex(rowSheet(impactImgs), false),
    spark: colorTex(rowSheet(sparkImgs), false),
    flame: colorTex(rowSheet(flameImgs), false),
    smoke: colorTex(rowSheet(smokeImgs), false),
    bolt: colorTex(rowSheet(boltImgs), false),
    ice: colorTex(rowSheet(iceImgs), false),
    heal: colorTex(rowSheet(healImgs), false),

    key: litSprite(key, 0.8, 0.6),
    chestClosed: litSprite(chestClosed, 0.95, 0.8),
    chestOpen: litSprite(chestOpen, 0.95, 0.8),
    barrel: litSprite(barrel, 1.1, 0.75),
    sign: litSprite(sign, 0.7, 0.65),
    bush: litSprite(bush, 0.95, 0.7),
    berryBush: litSprite(berryBush, 0.95, 0.7),
    rock: litSprite(rock, 1.1, 0.9),
    altar: litSprite(altar, 0.9, 0.9),
    campfire: litSprite(campfire, 0.8, 0.6),
    crystalProp: litSprite(crystalProp, 0.9, 0.95),
    lamppost: litSprite(lamppost, 0.75, 0.7),
    oakTree: litSprite(oakTree, 1.0, 0.8),
    lanternTree: litSprite(lanternTree, 1.0, 0.8),

    grass: litTile(grass, 0.7),
    dungeon: litTile(dungeon, 1.0),
    moss: litTile(moss, 0.95),
    brick: litTile(brick, 1.1),
    wall: litTile(wall, 1.15),
    wallAlt: litTile(wallAlt, 1.15),
    wood: litTile(wood, 0.85),
  };
}
