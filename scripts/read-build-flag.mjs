#!/usr/bin/env node
// Reads the `buildExecutable` flag from build.config.json and writes it to $GITHUB_OUTPUT (or stdout).
// Anything other than a literal boolean is rejected so a typo can never silently skip or trigger packaging.
import { appendFileSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const file = process.argv[2] ? resolve(process.argv[2]) : resolve(root, 'build.config.json');

let config;
try {
  config = JSON.parse(readFileSync(file, 'utf8'));
} catch (error) {
  console.error(`read-build-flag: cannot read ${file}: ${error instanceof Error ? error.message : error}`);
  process.exit(1);
}

if (typeof config.buildExecutable !== 'boolean') {
  console.error('read-build-flag: "buildExecutable" must be a boolean (true or false).');
  process.exit(1);
}

const line = `build_executable=${config.buildExecutable}`;
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${line}\n`);
console.log(line);
