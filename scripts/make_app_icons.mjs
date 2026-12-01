// Emit the Flutter app's launcher icons from the shared mark (scripts/mark.mjs),
// so the app and the site always carry the identical alpha.
//
//   icon.png             full-bleed teal square + α  → iOS / legacy Android
//   icon_background.png  plain teal gradient         → Android adaptive back layer
//   icon_foreground.png  α alone on transparent      → Android adaptive front layer
//
// Android masks the adaptive foreground to a circle and can crop the outer ~18%
// on each side, so that layer draws the glyph smaller — the lesson from the
// BullDozer app icon, whose full-bleed foreground lost its corners.
//
// Run from the site project (that's where sharp lives):
//   node scripts/make_app_icons.mjs
// then, in the app project: dart run flutter_launcher_icons
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { alphaMark, TEAL_GRADIENT } from './mark.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dirname, '..', '..', 'alfacat_app', 'assets', 'icon');
mkdirSync(OUT, { recursive: true });

const S = 1024;
const svg = (body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">${body}</svg>`;

const files = {
  'icon.png': svg(TEAL_GRADIENT(S) + alphaMark(S, 0.62)),
  'icon_background.png': svg(TEAL_GRADIENT(S)),
  // 0.46 keeps the glyph inside the ~66% safe circle the launcher mask leaves.
  'icon_foreground.png': svg(alphaMark(S, 0.46)),
};

for (const [name, markup] of Object.entries(files)) {
  await sharp(Buffer.from(markup)).resize(S, S).png().toFile(join(OUT, name));
  console.log(`wrote ${name} (${S}px) → alfacat_app/assets/icon/`);
}
