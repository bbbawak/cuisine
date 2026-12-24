// Run against an Expo production web export using local, read-only fixtures.
// CHLOE_CHROMIUM_PATH must point to Chromium; NODE_PATH can point to e2e/node_modules.
// Optional CHLOE_POLISH_ARTIFACT_DIR stores screenshots, not application/user data.
const { chromium } = require('playwright-core');
const { createServer } = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.resolve(process.argv[2] || 'web-build');
const executablePath = process.env.CHLOE_CHROMIUM_PATH;
const proof = process.env.CHLOE_POLISH_ARTIFACT_DIR;
assert(executablePath, 'Set CHLOE_CHROMIUM_PATH to an installed Chromium executable.');
const mime = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.ttf': 'font/ttf',
  '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml',
};
const api = [];
const server = createServer((req, res) => {
  const uri = new URL(req.url, 'http://localhost');
  if (uri.pathname.startsWith('/api/')) {
    api.push({ method: req.method, path: uri.pathname });
    res.setHeader('Content-Type', 'application/json');
    // Empty feed is a successful empty result; no provider calls or actual publishing.
    if (uri.pathname === '/api/discovery/feed') return res.end(JSON.stringify({ items: [], hasMore: false, nextCursor: null, personalized: false }));
    if (uri.pathname === '/api/commerce/discovery/readiness') return res.end(JSON.stringify({ ready: false }));
    if (uri.pathname === '/api/feed') return res.end(JSON.stringify({ posts: [], items: [] }));
    // Disable unneeded remote integrations and use bundled, cookable recipes.
    return res.writeHead(503).end(JSON.stringify({ error: 'Isolated test fixture' }));
  }
  let file = path.resolve(root, '.' + decodeURIComponent(uri.pathname));
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) file = path.join(root, 'index.html');
  res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
  if (file.endsWith('/index.html')) return res.end(fs.readFileSync(file, 'utf8').replace('<head>', '<head><meta name="cuisine-api-origin" content="http://127.0.0.1:' + server.address().port + '">'));
  fs.createReadStream(file).pipe(res);
});
const routes = [
  ['/home', 'What are we cooking?'],
  ['/home/discover', 'Browse cuisines and recipes'],
  ['/create', 'Create something'],
  ['/home/market', 'Compare nearby prices'],
  ['/home/dining', 'Find restaurants'],
  ['/profile/pantry', 'My Pantry'],
  ['/challenges/feed', 'Community'],
  ['/challenges/feed?lane=live', 'Live'],
  ['/studio/host', 'Host a cooking room'],
];
(async () => {
  if (proof) fs.mkdirSync(proof, { recursive: true });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--disable-background-networking'] });
  let scenarios = 0;
  try {
    for (const width of [320, 390, 1280]) {
      const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.addInitScript(() => localStorage.setItem('chefbuddy.onboarded', '1'));
      await page.route('**/*', route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
      for (const [route, label] of routes) {
        const response = await page.goto(base + route, { waitUntil: 'domcontentloaded' });
        assert.equal(response.status(), 200);
        if (route === '/home/discover') await page.getByRole('button', { name: label }).waitFor();
        else await page.getByText(label, { exact: true }).first().waitFor();
        await page.waitForTimeout(450);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
        assert.equal(overflow, false, width + 'px ' + route + ' horizontal overflow');
        if (proof) await page.screenshot({ path: path.join(proof, width + '-' + route.replace(/[^a-z0-9]+/gi, '_') + '.png') });
        if (route === '/home') {
          const lead = page.getByRole('link', { name: /^Open recipe:/ }).first();
          // Home's written collection provides immediate, real recipe links even when the live source fails.
          await lead.waitFor();
          const box = await lead.boundingBox();
          assert.ok(box && box.y < 700, width + 'px Home featured recipe must start before mobile navigation');
          for (const name of ['Market', 'Dining out', 'Cook together', 'My kitchen']) {
            const shortcut = page.getByRole('link', { name, exact: true });
            const shortcutBox = await shortcut.boundingBox();
            assert.ok(shortcutBox && shortcutBox.width >= 44 && shortcutBox.height >= 44, name + ' target ≥44px');
          }
          await page.getByRole('button', { name: 'Breakfast', exact: true }).click();
          await page.getByText('Breakfast today', { exact: true }).first().waitFor();
          scenarios += 1;
        }
        if (route === '/home/market') {
          await page.getByLabel('Search ingredients and quantities').fill('2 lb chicken');
          await page.getByLabel('US ZIP code', { exact: true }).fill('30253');
          await page.getByText('Ingredients and quantities', { exact: true }).waitFor();
          await page.getByText('US ZIP code', { exact: true }).waitFor();
          scenarios += 1;
        }
        if (route === '/home/dining') {
          await page.getByLabel('Search cuisine or restaurant').fill('Italian');
          await page.getByText('Cuisine or restaurant', { exact: true }).waitFor();
          scenarios += 1;
        }
        if (route === '/profile/pantry') {
          await page.getByRole('button', { name: 'Scan / receipt', exact: true }).click();
          await page.getByText(/barcode/i).first().waitFor();
          scenarios += 1;
        }
        scenarios += 1;
      }
      assert.deepEqual(errors, []);
      await page.close();
    }
    assert.equal(api.some(call => /\/(orders|payments|reels|media\/videos)(?:\/|$)/.test(call.path) && call.method !== 'GET'), false, 'No order or publishing request may be made by the fixture');
    console.log(JSON.stringify({ scenarios, widths: [320, 390, 1280], screenshots: Boolean(proof), providerCalls: 0, note: 'Local production build with controlled API fixtures, not hardware or production certification.' }));
  } finally {
    await browser.close();
    server.close();
  }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
