#!/usr/bin/env node
// Guards the "zero CDN" requirement: no external resources in sources or in the built web app.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];

const URL_RE = /https?:\/\/[^\s"'`)<>\\]+/g;
const ALLOWED_HOST_RE = /^(www\.w3\.org|localhost|127\.0\.0\.1|(?:[\w-]+\.)?example\.(?:com|org|net|test))$/i;
const CDN_HOST_RE =
  /(cdn\.|cdnjs|jsdelivr|unpkg\.com|googleapis\.com|gstatic\.com|fontawesome|bootstrapcdn|cloudflare|fonts\.|jspm\.io|esm\.sh|skypack)/i;
// External resources loaded at runtime from JS bundles (library error-message URLs are not flagged).
const JS_RESOURCE_RE =
  /(?:\bsrc\s*=|\bhref\s*=|\bimport\s*\(|importScripts\s*\(|\bfrom\s*)\s*["'`]https?:\/\/[^"'`]+/g;

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist' || name.startsWith('.')) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

function hostOf(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

const TEXT_EXT = new Set(['.ts', '.tsx', '.js', '.mjs', '.css', '.html', '.svg', '.json', '.webmanifest']);

function checkSources() {
  const files = [];
  const webDir = join(root, 'apps', 'web');
  walk(join(webDir, 'src'), files);
  walk(join(webDir, 'public'), files);
  files.push(join(webDir, 'index.html'));
  for (const file of files) {
    if (!existsSync(file) || !TEXT_EXT.has(extname(file))) continue;
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(URL_RE)) {
      const host = hostOf(match[0]);
      if (!ALLOWED_HOST_RE.test(host)) {
        failures.push(`${relative(root, file)}: external URL ${match[0]}`);
      }
    }
  }
}

function checkBuild() {
  const dist = join(root, 'apps', 'web', 'dist');
  if (!existsSync(dist)) {
    console.log('check-no-cdn: apps/web/dist not found, skipping build output check.');
    return;
  }
  for (const file of walk(dist)) {
    const ext = extname(file);
    if (!TEXT_EXT.has(ext)) continue;
    const text = readFileSync(file, 'utf8');
    const rel = relative(root, file);
    if (ext === '.js') {
      for (const match of text.matchAll(JS_RESOURCE_RE)) {
        const url = match[0].match(/https?:\/\/[^"'`]+/)?.[0] ?? match[0];
        if (!ALLOWED_HOST_RE.test(hostOf(url))) failures.push(`${rel}: runtime resource ${url}`);
      }
      for (const match of text.matchAll(URL_RE)) {
        if (CDN_HOST_RE.test(hostOf(match[0]))) failures.push(`${rel}: CDN host ${match[0]}`);
      }
      continue;
    }
    for (const match of text.matchAll(URL_RE)) {
      const host = hostOf(match[0]);
      if (!ALLOWED_HOST_RE.test(host)) failures.push(`${rel}: external URL ${match[0]}`);
    }
  }
}

checkSources();
checkBuild();

if (failures.length > 0) {
  console.error('check-no-cdn: found external resources:');
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log('check-no-cdn: OK (no external CDN or remote asset references).');
