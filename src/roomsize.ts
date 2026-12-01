export function roomExtent(size: string, kind: string): { halfW: number; halfD: number } {
  const boss = kind === 'boss';
  if (size === 'large') {
    return boss ? { halfW: 16.1, halfD: 13.9 } : { halfW: 15, halfD: 12.6 };
  }
  if (size === 'grand') {
    return boss ? { halfW: 19.8, halfD: 16.8 } : { halfW: 18.5, halfD: 15.2 };
  }
  return boss ? { halfW: 12.2, halfD: 10.8 } : { halfW: 11.4, halfD: 9.8 };
}
