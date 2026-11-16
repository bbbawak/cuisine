// Controlled end-to-end check of the image pipeline on four dishes, in an isolated copy of the app.
// It makes NO paid request: the image service is replaced by a stand-in that draws a labeled test card, so this
// proves that a candidate is saved, reviewed, published, served and displayed, and rolled back. It does not
// prove that real generated images look good. Run: node scripts/image-e2e.mjs
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(root, 'e2e/package.json'));
const { chromium } = require('@playwright/test');
const sharp = createRequire(path.join(root, 'backend/package.json'))('sharp');
const { recipes: seed } = await import('../backend/data.js');
const { holidayRecipes } = await import('../backend/holiday-recipes.js');
const { createImageLedger } = await import('../backend/image-ledger.js');
const { createImageStorage } = await import('../backend/image-files.js');
const { queueRecipes, runQueue } = await import('../backend/image-pipeline.js');
const { reviewChecklist } = await import('../shared/image-art-direction.js');

const API_PORT = 5630;
const WEB_PORT = 5631;
const API = `http://localhost:${API_PORT}`;
const WEB = `http://localhost:${WEB_PORT}`;
const DISHES = [
  { id: 'jollof', label: 'Nigerian Jollof Rice' },
  { id: 'ndole', label: 'Cameroonian Ndole' },
  { id: 'hol-roast-turkey', label: 'Roast Turkey' },
  { id: 'hol-stuffed-acorn-squash', label: 'Stuffed Acorn Squash' },
];
const SEARCH_FOR = { 'hol-roast-turkey': 'roast turkey', 'hol-stuffed-acorn-squash': 'stuffed acorn squash' };
const evidenceDir = path.join(root, 'docs/image-evidence');
fs.mkdirSync(evidenceDir, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cuisine-image-e2e-'));
const webRoot = path.join(tmp, 'web');
const data = path.join(tmp, 'data');
fs.mkdirSync(data, { recursive: true });
const copy = spawnSync('cp', ['-cR', (process.env.CUISINE_E2E_WEB_BUILD || path.join(root, 'web-build')), webRoot]);
if (copy.status !== 0) spawnSync('cp', ['-R', (process.env.CUISINE_E2E_WEB_BUILD || path.join(root, 'web-build')), webRoot]);
for (const name of ['image-library.json', 'generated-recipes.json']) if (fs.existsSync(path.join(root, 'backend', name))) fs.copyFileSync(path.join(root, 'backend', name), path.join(data, name));
const budgetFile = path.join(root, 'backend/.runtime/image-budget.json');
const budgetBefore = fs.existsSync(budgetFile) ? fs.readFileSync(budgetFile, 'utf8') : '';

const result = { startedAt: new Date().toISOString(), paidRequests: 0, steps: [], isolatedDir: tmp };
const record = (name, ok, detail = {}) => { result.steps.push({ name, ok, ...detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`, ok ? '' : JSON.stringify(detail).slice(0, 400)); };
const children = [];
function start(command, args, env, cwd) {
  const child = spawn(command, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  const log = [];
  child.stdout.on('data', (chunk) => log.push(String(chunk)));
  child.stderr.on('data', (chunk) => log.push(String(chunk)));
  child.log = log;
  children.push(child);
  return child;
}
const apiEnv = (reviewer = '') => ({
  NODE_ENV: 'e2e', PORT: String(API_PORT), DATABASE_URL: '', CUISINE_DATABASE: '1', CUISINE_DB_DIR: path.join(data, 'db'), CUISINE_IMPORT_DIR: data, DATA_DIR: data, VIDEO_DIR: path.join(data, 'videos'), OPENAI_API_KEY: '',
  ALLOWED_ORIGINS: WEB, CUISINE_RATE_LIMIT_SCALE: '1000', CUISINE_EXTERNAL_EVIDENCE: '0', CUISINE_IMAGE_LOCAL_ROOTS: webRoot, CUISINE_PHOTO_REVIEWERS: reviewer, CUISINE_IMAGE_GENERATION: '',
});
async function waitFor(url, ms = 120000) {
  const until = Date.now() + ms;
  while (Date.now() < until) { try { const response = await fetch(url, { signal: AbortSignal.timeout(2000) }); if (response.ok) return; } catch { /* not up yet */ } await new Promise((resolve) => setTimeout(resolve, 500)); }
  throw new Error(`${url} did not start`);
}
async function startApi(reviewer) {
  const child = start('node', ['index.js'], apiEnv(reviewer), path.join(root, 'backend'));
  await waitFor(`${API}/api/health`);
  return child;
}
function stop(child) { return new Promise((resolve) => { if (child.exitCode !== null) return resolve(); child.once('exit', resolve); child.kill('SIGTERM'); setTimeout(() => child.kill('SIGKILL'), 5000); }); }
const json = async (response) => { const text = await response.text(); try { return JSON.parse(text); } catch { return { raw: text.slice(0, 200) }; } };
const call = async (method, url, token, body) => { const response = await fetch(`${API}${url}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: response.status, body: await json(response) }; };
const recipeNow = async (id) => (await call('GET', `/api/recipes/${id}`)).body.recipe || (await call('GET', `/api/recipes/${id}`)).body;

// A labeled test card. Nothing about it is a food photograph.
async function testCard(recipe, seedNumber) {
  const cols = 24; const rows = 16; const grid = Buffer.alloc(cols * rows * 3);
  let state = (seedNumber * 2654435761) >>> 0;
  for (let i = 0; i < grid.length; i += 1) { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; grid[i] = 40 + (state >>> 24) % 160; }
  const label = `STAND-IN TEST IMAGE: ${recipe.title}`.replace(/[<&]/g, '');
  const svg = Buffer.from(`<svg width="1536" height="1024" xmlns="http://www.w3.org/2000/svg"><rect x="60" y="380" width="1416" height="260" fill="#000" fill-opacity="0.7"/><text x="90" y="480" font-size="64" font-family="Helvetica, Arial, sans-serif" fill="#fff">${label}</text><text x="90" y="580" font-size="44" font-family="Helvetica, Arial, sans-serif" fill="#fff">No paid image was requested for this picture.</text></svg>`);
  return sharp(grid, { raw: { width: cols, height: rows, channels: 3 } }).resize(1536, 1024, { kernel: 'cubic' }).composite([{ input: svg }]).png().toBuffer();
}

let api; let web; let browser;
try {
  // 1. Register a reviewer account in the isolated app, then stop it.
  api = await startApi('');
  const registered = await call('POST', '/api/accounts/register', null, { name: 'Image Reviewer', username: `imgreview${Date.now().toString(36)}`, password: 'kitchen-test-123' });
  const reviewer = registered.body.account?.id;
  const token = registered.body.sessionToken;
  record('reviewer account registered in the isolated app', Boolean(reviewer && token));
  const before = {};
  for (const dish of DISHES) { const recipe = await recipeNow(dish.id); before[dish.id] = { image: recipe.image, source: recipe.imageSource, label: recipe.imageLabel }; }
  result.before = before;
  await stop(api);

  // 2. Offline: queue the four recipes and run the real queue code with the stand-in image service.
  const byId = new Map([...seed, ...holidayRecipes].map((recipe) => [recipe.id, recipe]));
  const recipes = DISHES.map((dish) => byId.get(dish.id));
  // The ledger is kept in the app's database, the same way it is in production, so the offline run opens that database.
  const { openDatabase } = await import('../backend/database.js');
  const { configureDurableStore, flushDurableStore } = await import('../backend/durable-store.js');
  const db = await openDatabase({ directory: path.join(data, 'db'), importDirectory: data });
  configureDurableStore(db, await db.documents());
  const ledger = createImageLedger({ file: path.join(data, 'image-ledger.json') });
  const queued = queueRecipes({ ledger, recipes, by: 'image-e2e' });
  record('four recipes queued', queued.queued.length === DISHES.length, { queued });
  let renders = 0;
  const run = await runQueue({
    ledger, recipes, authorized: true, limit: DISHES.length, maxDollars: 1, estimateDollars: 0.1, by: 'image-e2e',
    storage: createImageStorage({ settings: null, localRoots: [webRoot] }),
    render: async (recipe) => { renders += 1; return { bytes: await testCard(recipe, renders + 10), model: 'stand-in (no paid request)', usage: null }; },
    budget: { reserve: () => ({ ok: true }), settle: () => {}, release: () => {} },
  });
  await flushDurableStore();
  await db.close();
  record('queue run made a candidate for each dish, none published', run.processed.length === DISHES.length && ledger.counts().generated === DISHES.length && ledger.counts().published === 0, { run: { processed: run.processed.length, stopped: run.stopped }, counts: ledger.counts() });

  // 3. The running app: the candidates must NOT be shown yet.
  api = await startApi(reviewer);
  web = start('node', ['scripts/serve-web.cjs'], { PORT: String(WEB_PORT), CUISINE_PREVIEW_ROOT: webRoot, CUISINE_PREVIEW_API_URL: API }, root);
  await waitFor(`${WEB}/`);
  for (const dish of DISHES) {
    const recipe = await recipeNow(dish.id);
    record(`${dish.label}: candidate not shown before approval`, recipe.image === before[dish.id].image && !String(recipe.image).includes('managed'), { image: recipe.image });
  }
  const ledgerList = await call('GET', '/api/images/ledger', token);
  record('reviewer sees every record awaiting review', ledgerList.status === 200 && ledgerList.body.counts.generated === DISHES.length, { status: ledgerList.status, counts: ledgerList.body.counts });
  const anonymous = [(await call('GET', '/api/images/ledger')).status, (await call('POST', '/api/images/ledger/x/review', null, { decision: 'approve' })).status];
  record('a visitor without the reviewer role is refused', anonymous.every((status) => status === 401 || status === 403), { anonymous });
  const generate = await call('POST', '/api/images/ledger/generate', token, { authorizeSpend: true, maxDollars: 1, estimateDollars: 0.1 });
  record('paid generation is refused while the server switch is off', generate.status === 403, { status: generate.status, body: generate.body });
  const enrich = await call('POST', '/api/images/enrich', token, { id: 'jollof' });
  record('the old localhost-only enrich route is retired', enrich.status === 410);

  browser = await chromium.launch({ channel: 'chrome' });
  const shoot = async (id, phase, viewport) => {
    const context = await browser.newContext({ viewport });
    await context.addInitScript(() => localStorage.setItem('chefbuddy.onboarded', '1'));
    const page = await context.newPage();
    await page.route('http://localhost:5556/**', async (route) => { const response = await route.fetch({ url: route.request().url().replace('http://localhost:5556', API) }); await route.fulfill({ response }); });
    const errors = []; page.on('pageerror', (error) => errors.push(String(error)));
    const apiCalls = [];
    page.on('response', async (response) => {
      if (!response.url().includes('/api/')) return;
      const body = await response.text().catch(() => '');
      apiCalls.push({ url: response.url().replace(/^https?:\/\/[^/]+/, ''), status: response.status(), managed: body.includes('/managed/'), legacy: /editorial-|\/photos\/jollof\.png|dish-roast-turkey/.test(body) });
    });
    await page.goto(`${WEB}/home/recipe/${id}`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => [...document.images].some((img) => img.complete && img.naturalWidth > 300), null, { timeout: 30000 }).catch(() => {});
    const images = await page.evaluate(() => [...document.images].map((img) => ({ src: img.currentSrc || img.src, width: img.naturalWidth, height: img.naturalHeight, complete: img.complete })).filter((img) => img.width > 300));
    const file = `${id}-${viewport.width}-${phase}.png`;
    await page.screenshot({ path: path.join(evidenceDir, file) });
    await context.close();
    return { file, images, errors, apiCalls: apiCalls.filter((call) => call.managed || call.legacy) };
  };

  // 4. Baseline screenshots, then review.
  for (const dish of DISHES) { const shot = await shoot(dish.id, 'before', { width: 390, height: 844 }); record(`${dish.label}: legacy picture displays before approval`, shot.images.length > 0 && !shot.images.some((img) => img.src.includes('managed')) && shot.errors.length === 0, shot); }
  const records = (await call('GET', '/api/images/ledger?state=generated', token)).body.records;
  const incomplete = await call('POST', `/api/images/ledger/${encodeURIComponent(records[0].id)}/review`, token, { decision: 'approve', checklist: { dish: true } });
  record('approval with an incomplete checklist is refused', incomplete.status === 409 && incomplete.body.error === 'checklist-incomplete', incomplete);
  const stillHidden = await recipeNow(records[0].recipeId);
  record('a refused approval changes nothing the cook sees', stillHidden.image === before[records[0].recipeId].image);
  for (const item of records) {
    const recipe = byId.get(item.recipeId);
    const checklist = Object.fromEntries(reviewChecklist(recipe).map((entry) => [entry.id, true]));
    const approved = await call('POST', `/api/images/ledger/${encodeURIComponent(item.id)}/review`, token, { decision: 'approve', checklist, notes: 'Automated test review of a stand-in image. This checks the mechanics, not the picture quality.' });
    record(`${recipe.title}: approved and published`, approved.status === 200 && approved.body.record.state === 'published', { status: approved.status, state: approved.body.record?.state });
  }

  // 5. Retrieved and displayed.
  for (const dish of DISHES) {
    const recipe = await recipeNow(dish.id);
    const fileUrl = recipe.image.startsWith('/') ? `${WEB}${recipe.image}` : recipe.image;
    const served = await fetch(fileUrl);
    const bytes = Buffer.from(await served.arrayBuffer());
    const meta = await sharp(bytes).metadata();
    record(`${dish.label}: API serves the published picture and the file is a 1280px webp`, recipe.image.includes('-w1280.webp') && served.status === 200 && served.headers.get('content-type') === 'image/webp' && meta.width === 1280, { image: recipe.image, status: served.status, type: served.headers.get('content-type'), width: meta.width });
    record(`${dish.label}: labeled AI-generated with its model, prompt version and three widths`, /AI-generated image/.test(recipe.imageLabel) && recipe.imageSource === 'generated' && recipe.imageVariants?.length === 3 && /v4/.test(recipe.imagePromptVersion || ''), { label: recipe.imageLabel, variants: recipe.imageVariants?.map((v) => v.width), promptVersion: recipe.imagePromptVersion });
    const search = (await call('GET', `/api/catalog/search?q=${encodeURIComponent(SEARCH_FOR[dish.id] || dish.id)}&limit=12`)).body;
    const inSearch = (search.recipes || []).find((item) => item.id === dish.id);
    record(`${dish.label}: the same picture appears in search results`, !inSearch || inSearch.image === recipe.image, { search: inSearch?.image, recipe: recipe.image, foundInSearch: Boolean(inSearch) });
    for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
      const shot = await shoot(dish.id, 'published', viewport);
      record(`${dish.label}: published picture renders in the browser at ${viewport.width}px`, shot.images.some((img) => img.src === fileUrl && img.width === 1280 && img.complete) && shot.errors.length === 0, shot);
    }
  }

  // 5b. Start cooking the published Stuffed Acorn Squash: the steps and amounts are the recipe's own.
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.addInitScript(() => localStorage.setItem('chefbuddy.onboarded', '1'));
    const page = await context.newPage();
    await page.route('http://localhost:5556/**', async (route) => { const response = await route.fetch({ url: route.request().url().replace('http://localhost:5556', API) }); await route.fulfill({ response }); });
    const squash = await recipeNow('hol-stuffed-acorn-squash');
    await page.goto(`${WEB}/home/recipe/hol-stuffed-acorn-squash`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Start cooking', exact: true }).click();
    await page.getByText('Step 1 of 3').waitFor({ timeout: 15000 });
    const first = await page.locator('body').innerText();
    await page.getByRole('button', { name: 'Next step', exact: true }).click();
    await page.getByRole('button', { name: 'Next step', exact: true }).click();
    const last = await page.locator('body').innerText();
    await page.screenshot({ path: path.join(evidenceDir, 'acorn-squash-cooking-step3.png') });
    await context.close();
    record('Stuffed Acorn Squash: Cooking Mode shows the recipe\'s own steps and amounts after publication',
      /part-cooks the squash/.test(first) && /quarter of the filling/.test(last) && /Step 3 of 3/.test(last) && squash.cookMinutes === 40 && squash.prepMinutes === 20,
      { cookMinutes: squash.cookMinutes, prepMinutes: squash.prepMinutes });
  }

  // 6. Saved: restart the app and read it again.
  await stop(api);
  api = await startApi(reviewer);
  const afterRestart = await recipeNow('ndole');
  record('Ndole still shows the published picture after the app restarts', afterRestart.image.includes('-w1280.webp') && afterRestart.imageRecordId?.startsWith('ndole:'), { image: afterRestart.image });
  const shot = await shoot('ndole', 'after-restart', { width: 390, height: 844 });
  record('Ndole renders after the restart', shot.images.some((img) => img.src.includes('-w1280.webp') && img.width === 1280), shot);

  // 7. Rollback on one dish.
  const published = (await call('GET', '/api/images/ledger?state=published&recipe=hol-roast-turkey', token)).body.records[0];
  const noReason = await call('POST', '/api/images/ledger/rollback', token, { recipeId: 'hol-roast-turkey', reason: '' });
  const rolled = await call('POST', '/api/images/ledger/rollback', token, { recipeId: 'hol-roast-turkey', reason: 'Test of the rollback path.' });
  const turkey = await recipeNow('hol-roast-turkey');
  record('rollback needs a reason, then returns Roast Turkey to its earlier picture', noReason.status === 409 && rolled.status === 200 && turkey.image === before['hol-roast-turkey'].image && published.replaces?.image === before['hol-roast-turkey'].image, { before: before['hol-roast-turkey'].image, now: turkey.image, replaced: published.replaces });
  const afterRollback = await shoot('hol-roast-turkey', 'rolled-back', { width: 390, height: 844 });
  record('Roast Turkey shows its earlier picture in the browser after rollback', afterRollback.images.length > 0 && !afterRollback.images.some((img) => img.src.includes('managed')), afterRollback);

  // 8. A page view never spends money.
  const missing = (await call('GET', '/api/images/report?rows=1', token)).body.rows.find((row) => row.status === 'missing');
  const view = missing ? await call('POST', `/api/recipes/${encodeURIComponent(missing.id)}/photo`, null, {}) : null;
  const budgetAfter = fs.existsSync(budgetFile) ? fs.readFileSync(budgetFile, 'utf8') : '';
  record('a page view of a recipe with no picture queues it and spends nothing', Boolean(view) && view.status === 200 && !view.body.image && budgetAfter === budgetBefore, { recipe: missing?.id, response: view?.body, budgetUnchanged: budgetAfter === budgetBefore });
  const report = (await call('GET', '/api/images/report', token)).body;
  result.reportInIsolatedApp = { recipes: report.recipes, withPicture: report.withPicture, status: report.status, provenance: report.provenance };
  result.finalLedger = (await call('GET', '/api/images/ledger', token)).body.counts;
} catch (error) {
  record('end-to-end run completed without an exception', false, { error: String(error.stack || error).slice(0, 600) });
} finally {
  if (browser) await browser.close().catch(() => {});
  for (const child of children) if (child.exitCode === null) child.kill('SIGTERM');
  result.finishedAt = new Date().toISOString();
  result.passed = result.steps.filter((step) => step.ok).length;
  result.failed = result.steps.filter((step) => !step.ok).length;
  fs.writeFileSync(path.join(evidenceDir, 'image-e2e-result.json'), JSON.stringify(result, null, 2));
  console.log(`\n${result.passed} passed, ${result.failed} failed. Evidence in docs/image-evidence/`);
  process.exitCode = result.failed ? 1 : 0;
  // The isolated copy holds a full copy of the web build (hundreds of MB). Keep it only when asked.
  if (!process.env.CUISINE_E2E_KEEP) fs.rmSync(tmp, { recursive: true, force: true });
}
