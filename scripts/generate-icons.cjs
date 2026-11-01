/**
 * Renders the app icons from assets/brand/mark.svg with Chromium (Playwright):
 *   icon.png (1024, iOS + store), android adaptive foreground/background/monochrome,
 *   splash-icon.png (transparent), favicon.png.
 * Usage: NODE_PATH=$(npm root -g) node scripts/generate-icons.cjs
 */
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

// Run from the project folder (npm run icons).
const ROOT = process.cwd();
const ASSETS = path.join(ROOT, 'assets');
const BG = '#0B0B0D';
const svg = fs.readFileSync(path.join(ASSETS, 'brand', 'mark.svg'), 'utf8');
const inner = svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');

/** The mark scaled to `scale` of the canvas, centred, optionally recoloured. */
function page({ size, scale, background, mono }) {
  let body = inner;
  if (mono) body = body.replace(/#C8F04A/g, '#FFFFFF').replace(/fill="#0B0B0D"/g, 'fill="#000000"');
  const offset = (1024 * (1 - scale)) / 2;
  return `<!doctype html><html><body style="margin:0;background:${background ?? 'transparent'}">
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024">
${mono ? '<mask id="m"><rect width="1024" height="1024" fill="black"/>' : ''}
<g transform="translate(${offset} ${offset}) scale(${scale})">${body}</g>
${mono ? '</mask><rect width="1024" height="1024" fill="#FFFFFF" mask="url(#m)"/>' : ''}
</svg></body></html>`;
}

const OUTPUTS = [
  // iOS / store icon: full bleed background, mark at 92 %.
  { file: 'icon.png', size: 1024, scale: 0.92, background: BG },
  // Android adaptive icon: the system masks to a circle/squircle using the inner ~66 %.
  { file: 'android-icon-foreground.png', size: 512, scale: 0.56 },
  { file: 'android-icon-background.png', size: 512, scale: 0, background: BG, empty: true },
  { file: 'android-icon-monochrome.png', size: 432, scale: 0.56, mono: true },
  // Splash: the mark alone on the splash background colour set in app.json.
  { file: 'splash-icon.png', size: 1024, scale: 0.9 },
  { file: 'favicon.png', size: 48, scale: 0.9, background: BG },
];

(async () => {
  const browser = await chromium.launch();
  for (const o of OUTPUTS) {
    const p = await browser.newPage({ viewport: { width: o.size, height: o.size } });
    const html = o.empty
      ? `<!doctype html><body style="margin:0;background:${o.background}"></body>`
      : page(o);
    await p.setContent(html);
    await p.screenshot({
      path: path.join(ASSETS, o.file),
      omitBackground: !o.background,
      clip: { x: 0, y: 0, width: o.size, height: o.size },
    });
    await p.close();
    console.log(`  ✓ ${o.file} (${o.size}×${o.size})`);
  }
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
