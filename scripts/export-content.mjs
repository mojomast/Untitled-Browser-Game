// Engine-neutral content export for Godot and Unity ports; see docs/pixel-knight/MODULARITY.md section 5.
import { writeFileSync } from 'node:fs';
import { buildContentBundle, validateContent } from '../src/core/contentcheck.ts';

const bundle = buildContentBundle();
const issues = validateContent(bundle);

if (issues.length > 0) {
  for (const issue of issues) console.error(issue);
  process.exitCode = 1;
} else {
  const json = `${JSON.stringify(bundle, null, 2)}\n`;
  const out = process.argv[2];
  if (out) writeFileSync(out, json, 'utf8');
  else process.stdout.write(json);
}
