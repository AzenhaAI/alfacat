// The AlfaCat mark — a lowercase Greek alpha, the term the whole product is
// named for ("alpha" = return above the market, cf. the site's tagline).
//
// The outline below is the α glyph from **Inter Black**, the same typeface the
// site header uses, converted to a path once so nothing depends on a font being
// installed — important because favicon.svg is rendered by the visitor's
// browser. Inter is licensed under the SIL Open Font License 1.1, which permits
// derived artwork like this.
//
// Frozen on 2026-07-20 via opentype.js:
//   opentype.parse(interBlack).getPath('α', 0, 0, 1000).toPathData(2)
// Re-extract only if the mark itself should change — otherwise leave it alone,
// so every icon everywhere stays byte-identical.

/** Raw glyph outline, drawn at an em size of 1000 (y grows upward, hence negatives). */
export const ALPHA_PATH =
  'M299.80 11.72Q217.29 11.72 156.74-22.95Q96.19-57.62 63.23-121.09Q30.27-184.57 30.27-271.48' +
  'Q30.27-358.40 63.23-421.39Q96.19-484.37 156.74-518.55Q217.29-552.73 299.80-552.73' +
  'Q360.84-552.73 397.95-535.64Q435.06-518.55 454.83-491.46Q474.61-464.36 483.40-433.59' +
  'Q492.19-402.83 496.58-375.98L557.62-375.98L623.05-274.41L694.34 0L509.77 0L458.01-274.41' +
  'Q451.66-308.11 440.67-332.28Q429.69-356.45 414.31-371.83Q398.93-387.21 379.39-394.78' +
  'Q359.86-402.34 336.43-402.34Q302.25-402.34 278.32-387.21Q254.39-372.07 241.94-343.51' +
  'Q229.49-314.94 229.49-273.44Q229.49-231.93 241.46-202.88Q253.42-173.83 276.61-158.69' +
  'Q299.80-143.55 332.52-143.55Q357.42-143.55 378.17-152.10Q398.93-160.64 414.79-176.76' +
  'Q430.66-192.87 441.65-216.80Q452.64-240.72 458.01-271.48L505.86-545.90L687.50-545.90' +
  'L623.05-271.48L557.62-177.73L492.68-177.73Q488.28-150.88 481.20-118.41' +
  'Q474.12-85.94 456.05-56.15Q437.99-26.37 401.12-7.32Q364.26 11.72 299.80 11.72';

// Bounding box of the outline above, measured at the same em size.
const BB = { x1: 30.27, y1: -552.73, x2: 694.34, y2: 11.72 };
const BW = BB.x2 - BB.x1;
const BH = BB.y2 - BB.y1;

/** Brand teal, split on the diagonal — the same fill the site header uses. */
export const TEAL_GRADIENT = (size) =>
  `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">` +
  `<stop offset="50%" stop-color="#2dd4bf"/><stop offset="50%" stop-color="#14b8a6"/>` +
  `</linearGradient></defs><rect width="${size}" height="${size}" fill="url(#g)"/>`;

/** Ink colour of the mark — dark teal, readable on the gradient. */
export const INK = '#04211d';

/**
 * Places the alpha centred in a square canvas.
 * @param {number} size    canvas edge, in user units
 * @param {number} widthPct how much of the edge the glyph should span (0–1)
 */
export function alphaMark(size, widthPct = 0.62) {
  const scale = (size * widthPct) / BW;
  const tx = size / 2 - (BB.x1 + BW / 2) * scale;
  const ty = size / 2 - (BB.y1 + BH / 2) * scale;
  return `<g transform="translate(${tx.toFixed(2)},${ty.toFixed(2)}) scale(${scale.toFixed(4)})">` +
    `<path d="${ALPHA_PATH}" fill="${INK}"/></g>`;
}

// The site's own mark, for the home-screen icon of the web version (PWA).
// The store app and the saved site sat side by side on a phone with the same
// icon, so the site's alpha is Inter Medium instead of Black and smaller —
// the same letter, plainly not the same app. Frozen on 2026-10-10 from
// Inter 4.1 (SIL OFL 1.1):
//   opentype.loadSync('Inter-Medium.ttf').getPath('α', 0, 0, 1000).toPathData(2)
export const ALPHA_PATH_LIGHT = 'M291.99 11.72L291.99 11.72Q219.73 11.72 164.31-24.17Q108.89-60.06 77.88-123.78Q46.88-187.50 46.88-270.51L46.88-270.51Q46.88-354.98 78.37-418.46Q109.86-481.93 165.77-517.33Q221.68-552.73 295.41-552.73L295.41-552.73Q358.89-552.73 399.41-528.32Q439.94-503.91 462.89-466.31Q485.84-428.71 497.07-389.65L497.07-389.65L529.30-545.90L630.37-545.90L557.62-272.95L637.70 0L536.62 0L498.54-162.11Q486.33-121.58 462.89-81.54Q439.45-41.50 398.44-14.89Q357.42 11.72 291.99 11.72ZM472.66-271.48L472.66-272.95L472.66-274.41Q466.31-301.27 454.83-333.50Q443.36-365.72 424.32-394.78Q405.27-423.83 375.73-442.63Q346.19-461.43 304.20-461.43L304.20-461.43Q235.84-461.43 196.04-410.40Q156.25-359.38 156.25-270.51L156.25-270.51Q156.25-182.62 194.82-131.59Q233.40-80.57 299.32-80.57L299.32-80.57Q340.82-80.57 371.09-99.85Q401.37-119.14 421.88-148.93Q442.38-178.71 454.59-211.43Q466.80-244.14 472.66-271.48L472.66-271.48Z';
const BBL = { x1: 46.875, y1: -552.734375, x2: 637.6953125, y2: 11.71875 };

/** The light alpha centred in a square canvas; see alphaMark. `stroke` (in
 *  font units, Inter's em is 1000) thickens the Medium strokes evenly — Medium
 *  alone read as hairline on a home screen next to the store app. */
export function alphaMarkLight(size, widthPct = 0.44, stroke = 0) {
  const w = BBL.x2 - BBL.x1, h = BBL.y2 - BBL.y1;
  const scale = (size * widthPct) / w;
  const tx = size / 2 - (BBL.x1 + w / 2) * scale;
  const ty = size / 2 - (BBL.y1 + h / 2) * scale;
  return `<g transform="translate(${tx.toFixed(2)},${ty.toFixed(2)}) scale(${scale.toFixed(4)})">` +
    `<path d="${ALPHA_PATH_LIGHT}" fill="${INK}"` +
    (stroke ? ` stroke="${INK}" stroke-width="${stroke}" stroke-linejoin="round"` : '') + `/></g>`;
}
