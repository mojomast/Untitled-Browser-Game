import { pxPath } from '../../core/assetpath.ts';

/** URL of a pixel-art file for DOM overlays (`<img src>`), safe under the Pages subpath. */
export function pxUrl(path: string): string {
  return pxPath(import.meta.env.BASE_URL, path);
}
