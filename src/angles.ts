export function wrapAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

/** Shortest signed delta that rotates `from` onto `to`. */
export function angleDiff(from: number, to: number): number {
  return wrapAngle(to - from);
}

export function lerpAngle(from: number, to: number, t: number): number {
  return from + angleDiff(from, to) * t;
}

export function turnToward(from: number, to: number, maxStep: number): number {
  const d = angleDiff(from, to);
  const step = Math.max(-maxStep, Math.min(maxStep, d));
  return wrapAngle(from + step);
}

export function len(x: number, z: number): number {
  return Math.hypot(x, z);
}
