// Emit the AlfaCat site icons from the shared mark (scripts/mark.mjs):
//
//   favicon.svg           rounded badge, drawn by the browser in the tab
//   apple-touch-icon.png  iOS home-screen shortcut (180px)
//   icon-192 / icon-512   PWA / Android manifest icons
//
// The PNGs are full-bleed squares — iOS and Android apply their own mask, and
// the glyph sits well inside it. favicon.svg rounds itself, since nothing masks
// a tab icon.
//
// Usage: node scripts/make_icons.mjs
import sharp from 'sharp';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { alphaMark, alphaMarkLight, TEAL_GRADIENT } from './mark.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PUB = join(__dirname, '..', 'public');

const SIZE = 512;
// Home-screen icons carry the light alpha: the store app has the bold one,
// and a phone with both installed must tell them apart at a glance.
const square = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">
  ${TEAL_GRADIENT(SIZE)}
  ${alphaMarkLight(SIZE, 0.46, 30)}
</svg>`;

// Tab icon: same mark on a rounded badge (27% radius, matching the header chip).
const badge = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="50%" stop-color="#2dd4bf"/><stop offset="50%" stop-color="#14b8a6"/>
  </linearGradient></defs>
  <rect width="${SIZE}" height="${SIZE}" rx="138" ry="138" fill="url(#g)"/>
  ${alphaMark(SIZE, 0.60)}
</svg>`;

writeFileSync(join(PUB, 'favicon.svg'), badge + '\n');
console.log('wrote favicon.svg (rounded badge)');

const sizes = { 'apple-touch-icon.png': 180, 'icon-192.png': 192, 'icon-512.png': 512 };
for (const [name, size] of Object.entries(sizes)) {
  await sharp(Buffer.from(square)).resize(size, size).png().toFile(join(PUB, name));
  console.log(`wrote ${name} (${size}px)`);
}
