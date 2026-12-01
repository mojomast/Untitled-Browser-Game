#!/usr/bin/env node
// Layer boundary check for Pixel Knight Neon. See docs/pixel-knight/MODULARITY.md.
//
// Every file under src/ belongs to exactly one layer. A layer may only import from the
// layers listed in ALLOWED, and the pure layers (core, content) may not touch three.js,
// browser globals or wall-clock time. Files under src/core/, src/content/, src/ports/ and
// src/adapters/ are classified by folder; older root files are listed in LEGACY_LAYER.
//
// DEBT lists known violations that a planned refactor slice will remove. It is a ratchet:
// a new violation fails, and a DEBT entry that no longer happens also fails, so the list
// only ever shrinks. Run: node scripts/check-boundaries.mjs
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, dirname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

export const LAYERS = ['core', 'content', 'ports', 'render', 'platform', 'ui', 'mixed', 'app'];

// Who may import whom. Engine-neutral layers come first; app is the composition root.
export const ALLOWED = {
  content: ['content'], // plus `import type` from core
  core: ['core', 'content'],
  ports: ['ports', 'core', 'content'],
  render: ['render', 'ports', 'core', 'content'],
  platform: ['platform', 'ports', 'core', 'content'],
  ui: ['ui', 'ports', 'core', 'content'],
  mixed: ['mixed', 'render', 'ports', 'core', 'content'],
  app: LAYERS,
};

// Layers that must stay portable: no three.js, no DOM or browser APIs, no wall clock.
export const PURE = new Set(['core', 'content', 'ports']);

// Folder rules win over this table. Root files are listed by their current role.
export const LEGACY_LAYER = {
  // pure rules and state
  'achievements.ts': 'core', 'areadress.ts': 'core', 'bestiary.ts': 'core', 'codex.ts': 'core',
  'collision.ts': 'core', 'extrasave.ts': 'core', 'gear.ts': 'core', 'mapfog.ts': 'core',
  'meta.ts': 'core', 'pacing.ts': 'core', 'qol.ts': 'core', 'quest.ts': 'core', 'region.ts': 'core',
  'relics.ts': 'core', 'rng.ts': 'core', 'roomsize.ts': 'core', 'runmods.ts': 'core',
  'scatter.ts': 'core', 'setpieces.ts': 'core', 'settings.ts': 'core', 'shop.ts': 'core',
  'sidequests.ts': 'core', 'story.ts': 'core', 'storyflow.ts': 'core', 'travel.ts': 'core',
  'tune.ts': 'core', 'sound/cues.ts': 'core', 'sound/mix.ts': 'core', 'sound/score.ts': 'core',
  // three.js rendering
  'assets.ts': 'render', 'billboard.ts': 'render', 'foemodels.ts': 'render', 'materials.ts': 'render',
  'particles.ts': 'render', 'post.ts': 'render', 'propkit.ts': 'render', 'vfx.ts': 'render',
  // browser devices: keyboard, gamepad, Web Audio
  'input.ts': 'platform', 'pad.ts': 'platform', 'audio.ts': 'platform',
  // DOM overlays
  'hud.ts': 'ui', 'dialogue.ts': 'ui', 'endscreens.ts': 'ui', 'journal.ts': 'ui', 'minimap.ts': 'ui',
  'qolui.ts': 'ui', 'settingsui.ts': 'ui', 'shopui.ts': 'ui', 'coach.ts': 'ui',
  // simulation entities still fused with their three.js view (to be split)
  'player.ts': 'mixed', 'enemy.ts': 'mixed', 'projectiles.ts': 'mixed', 'rooms.ts': 'mixed',
  // composition root
  'game.ts': 'app', 'main.ts': 'app',
};

// Known violations, each owned by a refactor slice in MODULARITY.md. Shrink only.
// Entries match a violation line without its trailing "(...)" note.
export const DEBT = [
  // S2 shared types: type-only imports that point at the wrong layer
  'region.ts -> rooms.ts',
  'meta.ts -> particles.ts',
  'hud.ts -> particles.ts',
  'hud.ts -> post.ts',
  'hud.ts -> pad.ts',
  'hud.ts -> input.ts',
  // S3 storage port: pure modules that read or write localStorage directly
  'meta.ts uses localStorage',
  'runmods.ts uses localStorage',
  // S6 render assets in the UI: the HUD builds pixel-icon URLs from the three.js asset module
  'hud.ts -> assets.ts',
  // S5 clock: enemy AI strafing reads the wall clock instead of sim time
  'enemy.ts uses performance',
];

const FOLDER_LAYER = [['core/', 'core'], ['content/', 'content'], ['ports/', 'ports'], ['adapters/three/', 'render'], ['adapters/dom/', 'ui'], ['adapters/', 'platform']];
const BROWSER = ['window', 'document', 'localStorage', 'sessionStorage', 'navigator', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'HTMLElement', 'AudioContext', 'fetch', 'location'];

export function layerOf(rel) {
  for (const [prefix, layer] of FOLDER_LAYER) if (rel.startsWith(prefix)) return layer;
  return LEGACY_LAYER[rel] ?? null;
}

// Drop comments and string/template contents so words like "document" in prose don't count.
export function stripCode(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:\\])\/\/.*$/gm, '$1')
    .replace(/`(?:\\[\s\S]|\$\{[^}]*\}|[^`\\])*`/g, '``')
    .replace(/'(?:\\.|[^'\\\n])*'/g, "''")
    .replace(/"(?:\\.|[^"\\\n])*"/g, '""');
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.ts$/.test(name) && !/\.d\.ts$/.test(name)) out.push(p);
  }
  return out;
}

export function scan(root) {
  const srcDir = join(root, 'src');
  const files = walk(srcDir).map((p) => relative(srcDir, p).split('\\').join('/')).sort();
  const found = [];
  const unclassified = [];
  for (const rel of files) {
    const layer = layerOf(rel);
    if (!layer) { unclassified.push(rel); continue; }
    const raw = readFileSync(join(srcDir, rel), 'utf8');
    const specs = [...raw.matchAll(/(?:^|\n)\s*(import|export)(\s+type)?\s[^;]*?from\s+['"]([^'"]+)['"]/g)].map((m) => [m[3], !!m[2]])
      .concat([...raw.matchAll(/import\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => [m[1], false]));
    for (const [spec, typeOnly] of specs) {
      if (spec === 'three' || spec.startsWith('three/')) {
        if (PURE.has(layer)) found.push(`${rel} imports three (${layer} must stay engine-neutral)`);
        continue;
      }
      if (!spec.startsWith('.')) continue;
      let target = normalize(join(dirname(rel), spec)).split('\\').join('/');
      if (!target.endsWith('.ts')) target += '.ts';
      const tl = layerOf(target);
      if (!tl) continue;
      // Content may borrow a type from core (erased at runtime), never a value.
      if (layer === 'content' && tl === 'core' && typeOnly) continue;
      if (!ALLOWED[layer].includes(tl)) found.push(`${rel} -> ${target} (${layer} imports ${tl}${typeOnly ? ', type-only' : ''})`);
    }
    if (PURE.has(layer)) {
      const code = stripCode(raw);
      // Randomness in rules must come from a seeded SeededRng so runs replay; rng.ts owns the one seed source.
      if (rel !== 'rng.ts' && /\bMath\s*\.\s*random\b/.test(code)) found.push(`${rel} uses Math.random`);
      for (const g of BROWSER) {
        if (new RegExp(`(?<![\\w$.])${g}\\b`).test(code)) found.push(`${rel} uses ${g}`);
      }
    }
    if (layer === 'mixed' || layer === 'render') {
      // Simulation timing must come from the frame dt, not the wall clock.
      if (/(?<![\w$.])performance\s*\.\s*now\b/.test(stripCode(raw))) found.push(`${rel} uses performance`);
    }
  }
  const bare = (v) => v.replace(/ \([^)]*\)$/, '');
  const debt = new Set(DEBT);
  const violations = found.filter((v) => !debt.has(bare(v)));
  const stale = DEBT.filter((d) => !found.some((v) => bare(v) === d));
  return { files, unclassified, found, violations, stale };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === normalize(process.argv[1])) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  if (!existsSync(join(root, 'src'))) { console.error('no src/ folder'); process.exit(2); }
  const r = scan(root);
  for (const u of r.unclassified) console.log(`UNCLASSIFIED ${u}  (add it to LEGACY_LAYER or put it in a layer folder)`);
  for (const v of r.violations) console.log(`VIOLATION    ${v}`);
  for (const s of r.stale) console.log(`STALE DEBT   ${s}  (fixed: delete it from DEBT)`);
  console.log(`${r.files.length} files, ${r.found.length - r.violations.length} known debt, ${r.violations.length} violations, ${r.unclassified.length} unclassified, ${r.stale.length} stale`);
  process.exit(r.violations.length || r.unclassified.length || r.stale.length ? 1 : 0);
}
