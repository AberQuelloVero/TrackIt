import { build } from 'esbuild';
import { rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));

await rm(path('../dist'), { recursive: true, force: true });

await build({
  entryPoints: [path('../src/main.ts')],
  outfile: path('../dist/main.js'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node24',
  sourcemap: true,
  // Runtime dependencies stay external (installed with the app); the shared core is bundled in.
  external: ['fastify', '@fastify/cors'],
  logLevel: 'info',
});
