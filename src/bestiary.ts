import { BESTIARY } from './content/foes.ts';
import type { FoeSpec } from './content/foes.ts';

export { BESTIARY } from './content/foes.ts';
export type { FoeRole, FoeSpec } from './content/foes.ts';

export function foeSpec(kind: string): FoeSpec {
  const spec = BESTIARY.find((entry) => entry.kind === kind);
  if (!spec) throw new Error(`Unknown foe kind: ${kind}`);
  return spec;
}
