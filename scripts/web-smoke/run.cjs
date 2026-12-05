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
 * the seeded database, a unit change persists across reloads, a full workout can be logged,
 * survives a reload and finishes with a correct summary, the plate calculator works, and no
 * console errors.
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
    await page.getByTestId('profile-about').click();
    await page.getByText('684', { exact: true }).waitFor({ timeout: 15000 });
    check(true, 'Profile → About shows the 684 seeded exercises');

    await page.goto(`http://localhost:${PORT}/settings/units`, { waitUntil: 'networkidle' });
    await page.getByRole('radio', { name: 'Pounds (lb)' }).click();
    await page.waitForTimeout(500);
    for (let i = 0; i < 3; i++) {
      await page.reload({ waitUntil: 'networkidle' });
      await page.getByText('Default weight unit').waitFor({ timeout: 15000 });
      const lb = await page
        .getByRole('radio', { name: 'Pounds (lb)' })
        .getAttribute('aria-checked');
      if (lb !== 'true') throw new Error(`unit not persisted on reload ${i}`);
    }
    check(true, 'unit preference persists across 3 reloads');
    if (shots) await page.screenshot({ path: path.join(shots, 'profile.png') });
    await page.getByRole('radio', { name: 'Kilograms (kg)' }).click();
    await page.waitForTimeout(500);

    // ---- Phase 3: a full workout ----
    await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
    await page.getByTestId('home-start-empty').click();
    await page.getByTestId('active-workout').waitFor({ timeout: 15000 });
    check(true, 'starts an empty workout');
    await page.getByTestId('add-exercises').click();
    await page.getByTestId('exercise-search').fill('barbell bench press');
    await page.getByTestId('exercise-row-Barbell Bench Press').click();
    await page.getByTestId('pick-confirm').click();
    await page.getByTestId('exercise-card-Barbell Bench Press').waitFor({ timeout: 15000 });
    check(true, 'adds an exercise from the picker');

    const row0 = page.getByTestId('set-row-0');
    await row0.getByTestId('cell-weight').click();
    const keypad = page.getByTestId('keypad');
    for (const k of ['1', '0', '0']) await keypad.getByLabel(k, { exact: true }).click();
    await page.getByLabel('Next field').click();
    await keypad.getByLabel('5', { exact: true }).click();
    await page.getByTestId('keypad-done').click();
    await row0.getByTestId('complete-0').click();
    await page.getByTestId('rest-timer-running').waitFor({ timeout: 10000 });
    await page.waitForFunction(
      () =>
        document
          .querySelector('[data-testid="set-row-0"] [data-testid="complete-0"]')
          ?.getAttribute('aria-checked') === 'true',
      null,
      { timeout: 5000 },
    );
    check(
      (await row0.getByTestId('complete-0').getAttribute('aria-checked')) === 'true',
      'logs 100 × 5 with the keypad, completes the set, rest timer starts',
    );
    if (shots) await page.screenshot({ path: path.join(shots, 'workout.png') });

    // Let the browser database finish saving (a reload in the same instant as completing a
    // set can lose the write still in progress, on any storage).
    await page.waitForTimeout(800);
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByTestId('exercise-card-Barbell Bench Press').waitFor({ timeout: 20000 });
    const after = page.getByTestId('set-row-0');
    check(
      (await after.getByTestId('complete-0').getAttribute('aria-checked')) === 'true' &&
        (await after.getByTestId('cell-weight').innerText()).includes('100'),
      'the workout and its completed set survive a reload',
    );
    check(
      await page
        .getByTestId('rest-timer-running')
        .waitFor({ timeout: 10000 })
        .then(() => true)
        .catch(() => false),
      'the rest timer survives a reload',
    );

    await page.getByTestId('finish-workout').click();
    await page.getByTestId('confirm-ok').click();
    await page.getByTestId('workout-summary').waitFor({ timeout: 15000 });
    // The summary loads its data after navigation; wait for the volume tile to fill in.
    await page.getByText('Volume').first().waitFor({ timeout: 10000 });
    await page.waitForTimeout(500);
    const summary = await page.locator('body').innerText();
    if (!/\b500\b/.test(summary))
      console.log('SUMMARY TEXT:', summary.replace(/\n+/g, ' | ').slice(0, 600));
    check(
      /Workout complete/.test(summary) && /\b500\b/.test(summary),
      'finishes and shows the summary (500 kg volume)',
    );
    if (shots) await page.screenshot({ path: path.join(shots, 'summary.png') });

    await page.goto(`http://localhost:${PORT}/tools/plates`, { waitUntil: 'networkidle' });
    await page.getByTestId('plates-target').fill('100');
    await page.getByText('1 × 25 kg').waitFor({ timeout: 10000 });
    check(true, 'plate calculator: 100 kg = 25 + 15 per side');
    if (shots) await page.screenshot({ path: path.join(shots, 'plates.png') });

    // ---- Phase 4: history, progress, records, body ----
    await page.goto(`http://localhost:${PORT}/history`, { waitUntil: 'networkidle' });
    const row = page.locator('[data-testid^="history-row-"]').first();
    await row.waitFor({ timeout: 15000 });
    check(true, 'History lists the finished workout');
    await row.click();
    await page.getByTestId('history-detail').waitFor({ timeout: 15000 });
    check(
      /100 kg × 5/.test(await page.locator('body').innerText()),
      'History detail shows the logged set',
    );
    if (shots) await page.screenshot({ path: path.join(shots, 'history-detail.png') });

    await page.goto(`http://localhost:${PORT}/history`, { waitUntil: 'networkidle' });
    await page.getByTestId('history-mode-calendar').click();
    await page.getByTestId('history-calendar').waitFor({ timeout: 10000 });
    check(true, 'History calendar renders');
    if (shots) await page.screenshot({ path: path.join(shots, 'calendar.png') });

    await page.goto(`http://localhost:${PORT}/progress`, { waitUntil: 'networkidle' });
    await page.getByLabel('Workouts: 1').waitFor({ timeout: 15000 });
    await page.getByTestId('chart-weekly-volume').waitFor();
    check(true, 'Progress shows totals and charts');
    if (shots) await page.screenshot({ path: path.join(shots, 'progress.png') });

    // ---- Feedback round: customizable Progress, week overview, Custom exercises ----
    await page.getByTestId('progress-customize').click();
    await page.getByTestId('customize-progress').waitFor({ timeout: 10000 });
    await page.getByTestId('customize-toggle-volumePerPeriod').click();
    await page.getByTestId('customize-done').click();
    await page.getByTestId('chart-weekly-volume').waitFor({ state: 'detached', timeout: 10000 });
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByLabel('Workouts: 1').waitFor({ timeout: 15000 });
    check(
      (await page.getByTestId('chart-weekly-volume').count()) === 0,
      'Progress: a hidden chart stays hidden after a reload',
    );
    await page.getByTestId('progress-customize').click();
    await page.getByTestId('customize-reset').click();
    await page.getByTestId('customize-done').click();
    await page.getByTestId('chart-weekly-volume').waitFor({ timeout: 10000 });
    check(true, 'Progress: Reset shows every section again');

    await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
    await page.getByTestId('week-activity-open').click();
    await page.getByTestId('week-overview').waitFor({ timeout: 15000 });
    await page.locator('[data-testid^="history-row-"]').first().waitFor({ timeout: 10000 });
    await page.getByLabel(/^Workouts: 1 on 1 day$/).waitFor({ timeout: 10000 });
    check(true, 'Home "This week" opens the week overview with the workout');
    if (shots) await page.screenshot({ path: path.join(shots, 'week.png'), fullPage: true });
    await page.getByTestId('week-prev').click();
    await page.getByText('No workouts this week').waitFor({ timeout: 10000 });
    check(true, 'Week overview browses to the previous week');

    await page.goto(`http://localhost:${PORT}/exercises`, { waitUntil: 'networkidle' });
    await page.getByTestId('filter-custom').click();
    await page.getByText('No custom exercises yet').waitFor({ timeout: 10000 });
    check(true, 'Exercise library has a Custom category');

    await page.goto(`http://localhost:${PORT}/records`, { waitUntil: 'networkidle' });
    await page.getByTestId('badge-first_workout').waitFor({ timeout: 15000 });
    check(
      /earned/.test(
        (await page.getByTestId('badge-first_workout').getAttribute('aria-label')) ?? '',
      ),
      'Records: "First workout" badge earned',
    );
    if (shots) await page.screenshot({ path: path.join(shots, 'records.png') });

    await page.goto(`http://localhost:${PORT}/body`, { waitUntil: 'networkidle' });
    await page.getByTestId('metric-Body Weight').click();
    await page.getByTestId('metric-add').click();
    await page.getByTestId('prompt-input').fill('81.5');
    await page.getByTestId('prompt-confirm').click();
    await page.waitForFunction(() => document.body.innerText.includes('81.5 kg'), null, {
      timeout: 10000,
    });
    check(true, 'Body weight can be logged');

    // ---- Phase 5: export, restore, reminders, account (no cloud configured in this build) ----
    await page.goto(`http://localhost:${PORT}/settings/account`, { waitUntil: 'networkidle' });
    await page.getByText('Cloud backup is not set up in this build').waitFor({ timeout: 15000 });
    check(true, 'Account page explains that cloud backup is not configured');
    await page.goto(`http://localhost:${PORT}/settings/data`, { waitUntil: 'networkidle' });
    const [csvDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('export-workouts').click(),
    ]);
    const csv = fs.readFileSync(await csvDownload.path(), 'utf8');
    check(
      /^nyastrength-workouts-\d{4}-\d{2}-\d{2}\.csv$/.test(csvDownload.suggestedFilename()) &&
        /Barbell Bench Press,1,working,100,5/.test(csv),
      'exports workouts as a CSV download',
    );
    const [backupDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('export-backup').click(),
    ]);
    const backupPath = await backupDownload.path();
    const backup = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
    check(
      backup.format === 'nyastrength-backup' && backup.tables.workout_sessions.length === 1,
      'exports a JSON backup download',
    );
    const backupFile = path.join(path.dirname(backupPath), 'backup.json');
    fs.copyFileSync(backupPath, backupFile);
    // Log a second workout, then restore the backup: only the first remains.
    await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
    await page.getByTestId('home-start-empty').click();
    await page.getByTestId('active-workout').waitFor({ timeout: 15000 });
    await page.getByTestId('finish-workout').click();
    await page
      .getByTestId('confirm-ok')
      .click()
      .catch(() => {});
    await page.goto(`http://localhost:${PORT}/settings/data`, { waitUntil: 'networkidle' });
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByTestId('restore-backup').click(),
    ]);
    await chooser.setFiles(backupFile);
    await page.getByText('Replace all data on this device?').waitFor({ timeout: 10000 });
    await page.getByTestId('confirm-ok').click();
    await page.getByText('Restored 1 workout').waitFor({ timeout: 15000 });
    await page.goto(`http://localhost:${PORT}/history`, { waitUntil: 'networkidle' });
    await page.locator('[data-testid^="history-row-"]').first().waitFor({ timeout: 15000 });
    check(
      (await page.locator('[data-testid^="history-row-"]').count()) === 1,
      'restores the backup through the browser file picker',
    );
    if (shots) await page.screenshot({ path: path.join(shots, 'history-restored.png') });

    await page.goto(`http://localhost:${PORT}/reminders`, { waitUntil: 'networkidle' });
    await page.getByText(/set them up in the iOS or Android app/).waitFor({ timeout: 10000 });
    check(true, 'Reminders screen explains they are phone notifications');
    await page.goto(`http://localhost:${PORT}/settings/data`, { waitUntil: 'networkidle' });
    await page.getByTestId('data-card').waitFor({ timeout: 10000 });
    if (shots) await page.screenshot({ path: path.join(shots, 'profile-p5.png'), fullPage: true });

    check(
      errors.length === 0,
      `no console errors${errors.length ? `: ${errors.join(' | ')}` : ''}`,
    );
    console.log('WEB SMOKE PASSED');
  } catch (error) {
    console.error(error.message);
    if (shots) await page.screenshot({ path: path.join(shots, 'failure.png') }).catch(() => {});
    const body = await page
      .locator('body')
      .innerText()
      .catch(() => '');
    console.error('PAGE TEXT:', body.replace(/\n+/g, ' | ').slice(0, 800));
    if (errors.length) console.error('Console errors:', errors);
    process.exitCode = 1;
  } finally {
    await browser.close();
    server.close();
  }
})();
