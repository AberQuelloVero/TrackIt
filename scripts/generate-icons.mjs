/**
 * Renders the app icons (PNG) without any external tool or asset.
 * Pure Node: signed-distance shapes, 3x3 supersampling, zlib for the PNG container.
 *
 *   npm run icons
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const OUT = fileURLToPath(new URL('../apps/web/public/icons/', import.meta.url));
mkdirSync(OUT, { recursive: true });

const TOP = [0x4c, 0x9a, 0x84];
const BOTTOM = [0x2f, 0x6f, 0x5e];

// Distance to a rounded rectangle (negative inside).
function sdRoundRect(px, py, x, y, w, h, r) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const qx = Math.abs(px - cx) - (w / 2 - r);
  const qy = Math.abs(py - cy) - (h / 2 - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

/** `scale` shrinks the artwork towards the centre (maskable icons need a safe zone). */
function render(size, { rounded, scale }) {
  const pixels = Buffer.alloc(size * size * 4);
  const bars = [
    { x: 14, y: 36, w: 10, h: 14 },
    { x: 27, y: 26, w: 10, h: 24 },
    { x: 40, y: 15, w: 10, h: 35 },
  ];
  const u = size / 64;
  const SS = 3;

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const x = (px + (sx + 0.5) / SS) / u; // back to the 64x64 design grid
          const y = (py + (sy + 0.5) / SS) / u;
          const insideBg = rounded ? sdRoundRect(x, y, 0, 0, 64, 64, 15) <= 0 : true;
          if (!insideBg) continue;
          const t = y / 64;
          let color = TOP.map((c, i) => c + (BOTTOM[i] - c) * t);
          const gx = (x - 32) / scale + 32;
          const gy = (y - 32) / scale + 32;
          if (bars.some((bar) => sdRoundRect(gx, gy, bar.x, bar.y, bar.w, bar.h, 3) <= 0)) color = [255, 255, 255];
          r += color[0]; g += color[1]; b += color[2]; a += 255;
        }
      }
      const n = SS * SS;
      const i = (py * size + px) * 4;
      pixels[i] = Math.round(r / Math.max(1, a / 255));
      pixels[i + 1] = Math.round(g / Math.max(1, a / 255));
      pixels[i + 2] = Math.round(b / Math.max(1, a / 255));
      pixels[i + 3] = Math.round(a / n);
    }
  }
  return pixels;
}

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function png(size, rgba) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bit depth
  header[9] = 6; // RGBA
  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y++) rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const icons = [
  ['icon-192.png', 192, { rounded: true, scale: 1 }],
  ['icon-512.png', 512, { rounded: true, scale: 1 }],
  ['apple-touch-icon.png', 180, { rounded: false, scale: 0.9 }],
  ['maskable-512.png', 512, { rounded: false, scale: 0.68 }],
];

for (const [name, size, options] of icons) {
  writeFileSync(OUT + name, png(size, render(size, options)));
  console.log(`wrote ${name} (${size}x${size})`);
}
