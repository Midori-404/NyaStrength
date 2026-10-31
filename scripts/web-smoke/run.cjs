/**
 * Web smoke test: serves a static web export with the cross-origin isolation headers that
 * expo-sqlite needs on web, then drives it with Playwright.
 *
 * Usage:
 *   npx expo export --platform web --output-dir dist
 *   node scripts/web-smoke/run.cjs dist [screenshotDir]
 *
 * Requires `playwright` (with Chromium) to be resolvable, e.g. installed globally and exposed
 * via NODE_PATH=$(npm root -g). Checks: app boots, all tabs render, the Profile screen reads
 * the seeded database, a unit change persists across a reload (x5), and no console errors.
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(process.argv[2] || 'dist');
const shots = process.argv[3] ? path.resolve(process.argv[3]) : null;
const PORT = 8090;
const TYPES = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.wasm': 'application/wasm',
  '.json': 'application/json',
  '.png': 'image/png',
  '.ttf': 'font/ttf',
  '.ico': 'image/x-icon',
};

function serve() {
  return http
    .createServer((req, res) => {
      const pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      let file = path.join(root, pathname);
      if (!file.startsWith(root)) return res.writeHead(403).end();
      if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        const html = path.join(root, `${pathname.replace(/\/$/, '')}.html`);
        file = fs.existsSync(html) ? html : path.join(root, 'index.html');
      }
      res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
      res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
      res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream');
      fs.createReadStream(file).pipe(res);
    })
    .listen(PORT);
}

function check(condition, message) {
  if (!condition) throw new Error(`SMOKE CHECK FAILED: ${message}`);
  console.log(`  ✓ ${message}`);
}

(async () => {
  const server = serve();
  const browser = await chromium.launch();
  const page = await (
    await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
  ).newPage();
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
    await page.getByText('No workouts yet').waitFor({ timeout: 30000 });
    check(true, 'app boots to Home');
    if (shots) await page.screenshot({ path: path.join(shots, 'home.png') });

    for (const tab of ['Workout', 'Progress', 'History']) {
      await page.getByRole('tab', { name: new RegExp(tab) }).click();
      await page.getByText(tab, { exact: true }).first().waitFor();
    }
    check(true, 'Workout, Progress and History tabs render');

    await page.getByRole('tab', { name: /Profile/ }).click();
    await page.getByText('Built-in exercises').waitFor({ timeout: 15000 });
    const text = await page.locator('body').innerText();
    check(/Built-in exercises\s*\n?\s*6\d\d/.test(text), 'Profile shows seeded exercise count');

    await page.getByRole('radio', { name: 'Pounds (lb)' }).click();
    await page.waitForTimeout(500);
    for (let i = 0; i < 5; i++) {
      await page.reload({ waitUntil: 'networkidle' });
      await page.getByText('Built-in exercises').waitFor({ timeout: 15000 });
      const lb = await page
        .getByRole('radio', { name: 'Pounds (lb)' })
        .getAttribute('aria-checked');
      if (lb !== 'true') throw new Error(`unit not persisted on reload ${i}`);
    }
    check(true, 'unit preference persists across 5 reloads');
    if (shots) await page.screenshot({ path: path.join(shots, 'profile.png') });

    check(
      errors.length === 0,
      `no console errors${errors.length ? `: ${errors.join(' | ')}` : ''}`,
    );
    console.log('WEB SMOKE PASSED');
  } catch (error) {
    console.error(error.message);
    if (errors.length) console.error('Console errors:', errors);
    process.exitCode = 1;
  } finally {
    await browser.close();
    server.close();
  }
})();
