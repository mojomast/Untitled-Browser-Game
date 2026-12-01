/**
 * Where pixel-art files live, relative to the site base. Engine-neutral: each adapter passes
 * its own base (Vite's BASE_URL on the web, `res://` in a Godot port) so subpath builds keep working.
 */
export function pxPath(base: string, path: string): string {
  return `${base}px/${path}`;
}
