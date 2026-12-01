#!/usr/bin/env node
/**
 * Check that repo paths cited by the Pixel Knight docs exist on disk.
 *
 * Scans docs/pixel-knight markdown and the root AGENTS.md.
 * A citation is either a markdown link to a relative path, or a backtick
 * token that is a repo-root file (README.md, src/game.ts, public/px/...).
 * http(s) links are left alone. Exits 1 when any cited path is missing.
 *
 *   node docs/pixel-knight/check-links.mjs
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');

const ROOT_FILE = /^(?:AGENTS|README|SPEC|CREDITS|CLAUDE)\.md$|^(?:package|package-lock)\.json$|^tsconfig\.json$|^index\.html$|^vite\.config\.ts$/;
const REPO_PATH = /^(?:src|tests|docs|public|assets-src|\.github)\/[A-Za-z0-9_./-]+$/;

function walk(dir) {
  const out = [];
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walk(path));
    else if (ent.name.endsWith('.md')) out.push(path);
  }
  return out;
}

function citations(text) {
  const found = [];
  for (const match of text.matchAll(/`([^`\n]+)`/g)) {
    let token = match[1].trim();
    if (token.includes(' ') || token.includes('*') || token.includes('$') || token.includes('(')) continue;
    token = token.split('#')[0].split('?')[0];
    if (token.endsWith('/')) token = token.slice(0, -1);
    if (token.endsWith('.')) token = token.slice(0, -1);
    if (REPO_PATH.test(token) || ROOT_FILE.test(token)) found.push({ kind: 'root', path: token });
  }
  for (const match of text.matchAll(/\[[^\]]*\]\(([^)\s]+)\)/g)) {
    const href = match[1];
    if (/^(?:https?:|mailto:|#)/.test(href)) continue;
    const path = href.split('#')[0].split('?')[0];
    if (path.length > 0) found.push({ kind: 'link', path });
  }
  return found;
}

function insideRoot(abs) {
  const rel = relative(root, abs);
  return rel === '' || (!rel.startsWith(`..${sep}`) && rel !== '..' && !rel.includes(`..${sep}`));
}

const docs = [...walk(join(root, 'docs/pixel-knight')), join(root, 'AGENTS.md')];
const missing = [];
const seen = new Set();

for (const file of docs) {
  const text = readFileSync(file, 'utf8');
  const from = relative(root, file);
  for (const cite of citations(text)) {
    const abs = cite.kind === 'root' ? resolve(root, cite.path) : resolve(dirname(file), cite.path);
    if (!insideRoot(abs)) {
      missing.push(`${from}: path escapes the repo (${cite.path})`);
      continue;
    }
    if (seen.has(abs)) continue;
    seen.add(abs);
    if (!existsSync(abs)) missing.push(`${from}: missing ${cite.path}`);
  }
}

if (missing.length > 0) {
  console.error(`check-links: ${missing.length} missing, ${seen.size} unique paths checked`);
  for (const line of missing) console.error(`  ${line}`);
  process.exit(1);
}

console.log(`check-links: ok, ${seen.size} unique paths exist`);
