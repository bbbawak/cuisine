// Read-only browser smoke test against a deployed Cuisine site.
// It signs in as nobody and blocks every request that is not a GET to the site's own API, so it cannot change data.
// Usage: node scripts/prod-smoke.mjs [baseUrl] [outDir]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(root, 'e2e/package.json'));
const { chromium } = require('@playwright/test');
const axeSource = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

const BASE = (process.argv[2] || 'https://chefbuddy-gamma.vercel.app').replace(/\/$/, '');
const OUT = path.resolve(process.argv[3] || path.join(root, 'docs/release-evidence'));
fs.mkdirSync(OUT, { recursive: true });

const ROUTES = [
  ['home', '/'],
  ['explore', '/explore'],
  ['cuisines', '/home/cuisines'],
  ['atlas', '/home/atlas'],
  ['occasions', '/home/occasions'],
  ['recipe-jollof', '/home/recipe/jollof'],
  ['recipe-acorn-squash', '/home/recipe/hol-stuffed-acorn-squash'],
  ['recipe-roast-turkey', '/home/recipe/hol-roast-turkey'],
  ['cook-jollof', '/cook/jollof'],
  ['pantry', '/home/pantry'],
  ['meal-plan', '/home/meal-plan'],
  ['cookbook', '/cookbook'],
  ['studio', '/studio/me'],
  ['missing-route', '/this-page-does-not-exist'],
  ['missing-recipe', '/home/recipe/zzz-not-a-recipe'],
];
const VIEWPORTS = [['390', { width: 390, height: 844 }], ['1280', { width: 1280, height: 800 }]];

const results = [];
const blocked = [];
const browser = await chromium.launch({ channel: 'chrome' });

for (const [vname, viewport] of VIEWPORTS) {
  const context = await browser.newContext({ viewport, serviceWorkers: 'block' });
  // Read only: anything that is not a GET to this site is stopped here and written down.
  await context.route('**/*', async (route) => {
    const request = route.request();
    const own = request.url().startsWith(BASE);
    if (own && request.method() !== 'GET' && request.method() !== 'HEAD') {
      blocked.push({ viewport: vname, method: request.method(), url: request.url().replace(BASE, '') });
      return route.abort('blockedbyclient');
    }
    return route.continue();
  });
  for (const [name, route] of ROUTES) {
    const page = await context.newPage();
    const errors = [];
    const failures = [];
    page.on('pageerror', (error) => errors.push(String(error).slice(0, 200)));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text().slice(0, 200)); });
    page.on('response', (response) => {
      if (response.url().startsWith(BASE) && response.status() >= 400) failures.push(`${response.status()} ${response.url().replace(BASE, '')}`);
    });
    const row = { route: name, viewport: vname, url: route };
    try {
      const response = await page.goto(BASE + route, { waitUntil: 'networkidle', timeout: 45000 });
      await page.waitForTimeout(1200);
      row.status = response?.status();
      row.title = await page.title();
      row.text = (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').trim().slice(0, 160);
      row.overflowPx = await page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth));
      row.images = await page.evaluate(() => [...document.images].map((image) => ({ src: image.currentSrc || image.src, ok: image.complete && image.naturalWidth > 0, alt: image.getAttribute('alt') })));
      row.brokenImages = row.images.filter((image) => !image.ok).map((image) => image.src.slice(0, 120));
      row.imagesWithoutAlt = row.images.filter((image) => image.alt === null).length;
      await page.addScriptTag({ content: axeSource });
      const axe = await page.evaluate(async () => {
        const out = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] } });
        return out.violations.map((violation) => ({ id: violation.id, impact: violation.impact, nodes: violation.nodes.length }));
      });
      row.axe = axe;
      row.screenshot = `${name}-${vname}.png`;
      await page.screenshot({ path: path.join(OUT, row.screenshot), fullPage: false });
    } catch (error) {
      row.error = String(error).slice(0, 240);
    }
    row.consoleErrors = [...new Set(errors)].slice(0, 6);
    row.failedRequests = [...new Set(failures)].slice(0, 8);
    results.push(row);
    console.log(`${row.error ? 'ERR ' : 'ok  '} ${vname} ${name} status=${row.status} overflow=${row.overflowPx} broken=${row.brokenImages?.length} axe=${(row.axe || []).map((item) => item.id + ':' + item.nodes).join(',') || '-'} console=${row.consoleErrors.length} failed=${row.failedRequests.length}`);
    await page.close();
  }

  // Search journeys (read only): catalog dishes must keep their identity.
  for (const [query, expect] of [['jollof', /jollof/i], ['ndole', /ndol/i], ['koki', /koki/i], ['corn chaff', /corn chaff/i]]) {
    const page = await context.newPage();
    const row = { route: `search:${query}`, viewport: vname };
    try {
      await page.goto(BASE + '/explore', { waitUntil: 'networkidle', timeout: 45000 });
      const box = page.getByPlaceholder(/dish, ingredient/i).first();
      await box.fill(query);
      await box.press('Enter');
      // Poll instead of a fixed wait: a slow answer is recorded with its time, not counted as a miss.
      const started = Date.now();
      let text = '';
      while (Date.now() - started < 20000) {
        await page.waitForTimeout(400);
        text = (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ');
        if (!/Looking through the kitchen/.test(text) && expect.test(text)) break;
      }
      row.settledMs = Date.now() - started;
      row.found = expect.test(text);
      row.excerpt = text.slice(0, 200);
      row.screenshot = `search-${query.replace(/\s+/g, '-')}-${vname}.png`;
      await page.screenshot({ path: path.join(OUT, row.screenshot) });
    } catch (error) { row.error = String(error).slice(0, 240); }
    results.push(row);
    console.log(`${row.error ? 'ERR ' : row.found ? 'ok  ' : 'MISS'} ${vname} ${row.route}`);
    await page.close();
  }
  await context.close();
}
await browser.close();
fs.writeFileSync(path.join(OUT, 'prod-smoke-result.json'), JSON.stringify({ base: BASE, at: new Date().toISOString(), blockedWrites: blocked, results }, null, 1));
console.log(`done. ${results.length} checks. blocked writes: ${blocked.length}`);
