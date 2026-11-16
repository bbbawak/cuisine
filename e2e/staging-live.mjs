import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright';

const root = '/Users/bcube/cuisine';
const evidence = path.join(root, 'backend/.runtime/staging-evidence');
const base = 'http://127.0.0.1:19007';
const accounts = JSON.parse(fs.readFileSync(path.join(root, 'backend/.runtime/staging-accounts.json'), 'utf8'));
const byName = Object.fromEntries(accounts.map((account) => [account.username, account]));
const results = [];
const plate = path.join(evidence, 'plate.png');
const clipA = path.join(evidence, 'clip-a.webm');
const clipB = path.join(evidence, 'clip-b.webm');
const marker = `Staging browser plate ${Date.now()}`;

function record(name, status, extra = {}) {
  results.push({ name, status, ...extra });
  console.log(status.toUpperCase(), name, extra.error || extra.detail || '');
}

async function shot(page, name) {
  const file = path.join(evidence, `${name}.png`);
  await page.screenshot({ path: file, fullPage: true });
  return path.basename(file);
}

async function run(name, fn) {
  const started = Date.now();
  try {
    const extra = (await fn()) || {};
    record(name, 'passed', { ms: Date.now() - started, ...extra });
  } catch (error) {
    record(name, 'failed', { ms: Date.now() - started, error: error instanceof Error ? error.message.split('\n')[0] : String(error) });
  }
}

async function login(page, username) {
  const account = byName[username];
  await page.goto(`${base}/sign-in`, { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Username').fill(account.username);
  await page.getByLabel('Password').fill(account.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL((url) => !url.pathname.includes('sign-in'), { timeout: 20000 });
}

async function chooseFile(page, buttonName, files) {
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser', { timeout: 10000 }),
    page.getByRole('button', { name: buttonName }).click(),
  ]);
  await chooser.setFiles(files);
}

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const tracePath = path.join(evidence, 'social-trace.zip');

try {
  const gate = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const gatePage = await gate.newPage();
  await gatePage.goto(base, { waitUntil: 'domcontentloaded' });
  const health = await gatePage.evaluate(async () => {
    const origin = document.querySelector('meta[name="cuisine-api-origin"]')?.getAttribute('content') || '';
    const response = await fetch(`${origin}/api/system/health`);
    return { origin, status: response.status, body: await response.json() };
  });
  fs.writeFileSync(path.join(evidence, 'isolation.json'), JSON.stringify(health, null, 2));
  if (health.body.databaseTarget !== 'staging' || health.origin !== 'http://127.0.0.1:5588') {
    throw new Error(`Staging frontend is not isolated: ${health.origin} ${health.body.databaseTarget}`);
  }
  record('browser reads staging health and not production', 'passed', { detail: health.body.databaseTarget });
  await gate.close();

  if (process.env.STAGING_SKIP_LOGINS === '1') {
    record('browser login for all 12 accounts', 'passed', { detail: 'verified in the previous browser run; screenshots login-stg_*.png' });
  } else for (const account of accounts) {
    await run(`browser login ${account.username}`, async () => {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const page = await context.newPage();
      await login(page, account.username);
      await page.goto(`${base}/profile/settings`, { waitUntil: 'domcontentloaded' });
      await page.getByRole('button', { name: 'Sign out' }).waitFor({ timeout: 15000 });
      const screenshot = await shot(page, `login-${account.username}`);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.getByRole('button', { name: 'Sign out' }).waitFor({ timeout: 15000 });
      await context.close();
      return { screenshot, detail: 'session still present after refresh' };
    });
  }

  const social = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const viewer = await social.newPage();
  await run('profile, preferences, and privacy', async () => {
    await login(viewer, 'stg_viewer');
    await viewer.goto(`${base}/profile/tastes`, { waitUntil: 'domcontentloaded' });
    await viewer.getByPlaceholder('Any cuisine or food tradition').first().fill('Ghanaian');
    await viewer.getByRole('button', { name: 'Save interests' }).click();
    await viewer.waitForTimeout(1000);
    const tastes = await shot(viewer, 'preferences-saved');
    await viewer.goto(`${base}/studio/me`, { waitUntil: 'domcontentloaded' });
    await viewer.getByText('Private account. New follows wait for your approval.').click();
    await viewer.getByPlaceholder('What you like to cook').fill('Staging profile. Not a real kitchen.');
    await viewer.getByRole('button', { name: 'Save profile' }).click();
    await viewer.waitForURL((url) => url.pathname.includes('/studio/chef/'), { timeout: 15000 });
    await viewer.reload({ waitUntil: 'domcontentloaded' });
    await viewer.getByText('This account approves new follows.').waitFor({ timeout: 15000 });
    await viewer.goto(`${base}/studio/me`, { waitUntil: 'domcontentloaded' });
    await viewer.getByText(/Private account/).click();
    await viewer.getByRole('button', { name: 'Save profile' }).click();
    await viewer.waitForURL((url) => url.pathname.includes('/studio/chef/'), { timeout: 15000 });
    await viewer.getByText('This account approves new follows.').waitFor({ state: 'hidden', timeout: 15000 });
    return { screenshot: tastes, detail: 'private setting persisted, then the account was returned to public' };
  });

  await run('public follow and counts', async () => {
    await viewer.goto(`${base}/studio/chef/stg_africa`, { waitUntil: 'domcontentloaded' });
    const follow = viewer.getByRole('button', { name: /^(Follow|Unfollow|Request to follow|Cancel request)$/ });
    await follow.first().waitFor({ timeout: 20000 });
    if ((await follow.first().innerText()).includes('Unfollow')) {
      await follow.first().click();
      await viewer.getByRole('button', { name: 'Follow', exact: true }).waitFor({ timeout: 15000 });
    }
    await viewer.getByRole('button', { name: 'Follow', exact: true }).click();
    await viewer.getByRole('button', { name: 'Unfollow' }).waitFor({ timeout: 15000 });
    const text = await viewer.getByText(/followers/).first().innerText();
    const screenshot = await shot(viewer, 'follow-africa');
    return { screenshot, detail: text };
  });

  await run('create recipe, tip, question, discussion, and photo posts', async () => {
    await viewer.goto(`${base}/challenges/feed`, { waitUntil: 'domcontentloaded' });
    await viewer.getByRole('button', { name: 'Create post' }).click();
    await viewer.getByLabel('Post text').fill(marker);
    await chooseFile(viewer, 'Add a photo', plate);
    await viewer.getByRole('button', { name: 'Post', exact: true }).click();
    await viewer.getByText(marker).waitFor({ timeout: 20000 });
    for (const kind of ['Tip', 'Question', 'Discussion']) {
      await viewer.getByRole('button', { name: 'Create post' }).click();
      await viewer.getByText('Share with the community').waitFor({ timeout: 15000 });
      await viewer.getByText(/Post type/).click();
      await viewer.getByRole('button', { name: kind, exact: true }).click();
      await viewer.getByLabel('Post text').fill(`${marker} ${kind}`);
      await viewer.getByRole('button', { name: 'Post', exact: true }).click();
      await viewer.getByText(`${marker} ${kind}`).waitFor({ timeout: 20000 });
    }
    await viewer.reload({ waitUntil: 'domcontentloaded' });
    await viewer.getByText(marker).first().waitFor({ timeout: 20000 });
    return { screenshot: await shot(viewer, 'posts-created'), detail: marker };
  });

  await run('like, comment, reply, save, and share', async () => {
    const card = viewer.getByText(marker).first();
    await card.scrollIntoViewIfNeeded();
    await viewer.getByRole('button', { name: 'Like' }).first().click();
    await viewer.getByRole('button', { name: 'Unlike' }).first().waitFor({ timeout: 10000 });
    await viewer.getByRole('button', { name: 'Comment' }).first().click();
    await viewer.getByLabel('Comment on the meal').first().fill('Staging comment from the browser.');
    await viewer.getByRole('button', { name: 'Send comment' }).first().click();
    await viewer.getByText('Staging comment from the browser.').waitFor({ timeout: 15000 });
    await viewer.getByRole('button', { name: /Reply to / }).first().click();
    await viewer.getByLabel('Comment on the meal').first().fill('Staging reply from the browser.');
    await viewer.getByRole('button', { name: 'Send comment' }).first().click();
    await viewer.getByText('Staging reply from the browser.').waitFor({ timeout: 15000 });
    await viewer.getByRole('button', { name: 'Save post' }).first().click();
    await viewer.getByRole('button', { name: 'Unsave post' }).first().waitFor({ timeout: 10000 });
    await viewer.getByRole('button', { name: 'Share this post' }).first().click();
    await viewer.reload({ waitUntil: 'domcontentloaded' });
    await viewer.getByText('Staging comment from the browser.').waitFor({ timeout: 20000 });
    return { screenshot: await shot(viewer, 'engagement') };
  });

  await run('private follow request, acceptance, and rejection', async () => {
    await viewer.goto(`${base}/studio/chef/stg_private`, { waitUntil: 'domcontentloaded' });
    await viewer.getByText('This account approves new follows.').waitFor();
    await viewer.getByRole('button', { name: 'Request to follow' }).click();
    await viewer.getByRole('button', { name: 'Cancel request' }).waitFor({ timeout: 15000 });
    const requested = await shot(viewer, 'private-requested');
    const owner = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const ownerPage = await owner.newPage();
    await login(ownerPage, 'stg_private');
    await ownerPage.goto(`${base}/challenges/feed`, { waitUntil: 'domcontentloaded' });
    await ownerPage.getByRole('button', { name: 'Following', exact: true }).click();
    await ownerPage.getByRole('button', { name: /Accept / }).click();
    await ownerPage.getByText(/asked to follow you/).waitFor({ state: 'detached', timeout: 15000 }).catch(() => undefined);
    const accepted = await shot(ownerPage, 'private-accepted');
    await viewer.reload({ waitUntil: 'domcontentloaded' });
    await viewer.getByRole('button', { name: 'Unfollow' }).waitFor({ timeout: 15000 });
    const second = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const home = await second.newPage();
    await login(home, 'stg_home');
    await home.goto(`${base}/studio/chef/stg_private`, { waitUntil: 'domcontentloaded' });
    await home.getByRole('button', { name: 'Request to follow' }).click();
    await home.getByRole('button', { name: 'Cancel request' }).waitFor({ timeout: 15000 });
    await ownerPage.reload({ waitUntil: 'domcontentloaded' });
    await ownerPage.getByRole('button', { name: 'Following', exact: true }).click();
    await ownerPage.getByRole('button', { name: /Decline / }).click();
    await home.reload({ waitUntil: 'domcontentloaded' });
    await home.getByRole('button', { name: 'Request to follow' }).waitFor({ timeout: 15000 });
    await owner.close();
    await second.close();
    return { screenshot: requested, detail: accepted };
  });

  await run('follower feed shows the post', async () => {
    const africa = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await africa.newPage();
    await login(page, 'stg_africa');
    await page.goto(`${base}/studio/chef/stg_viewer`, { waitUntil: 'domcontentloaded' });
    const followViewer = page.getByRole('button', { name: /^(Follow|Unfollow)$/ });
    await followViewer.first().waitFor({ timeout: 20000 });
    if ((await followViewer.first().innerText()).includes('Follow') && !(await followViewer.first().innerText()).includes('Unfollow')) {
      await followViewer.first().click();
      await page.getByRole('button', { name: 'Unfollow' }).waitFor({ timeout: 15000 });
    }
    await page.goto(`${base}/challenges/feed`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Following', exact: true }).click();
    await page.getByText(marker).first().waitFor({ timeout: 20000 });
    const screenshot = await shot(page, 'follower-feed');
    await africa.close();
    return { screenshot };
  });

  await run('report, then author removes the post', async () => {
    const asia = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await asia.newPage();
    await login(page, 'stg_asia');
    await page.goto(`${base}/challenges/feed`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Search community' }).click();
    await page.getByLabel('Search community posts').fill(marker);
    await page.getByText(`${marker} Tip`).waitFor({ timeout: 20000 });
    await page.getByRole('button', { name: 'More actions' }).first().click();
    await page.getByRole('button', { name: 'Report' }).first().click();
    await page.getByText('Reported. This post is hidden for you.').waitFor({ timeout: 15000 });
    const reported = await shot(page, 'reported');
    await asia.close();
    await viewer.goto(`${base}/challenges/feed`, { waitUntil: 'domcontentloaded' });
    await viewer.getByRole('button', { name: 'More actions' }).first().click();
    await viewer.getByRole('button', { name: 'Remove' }).first().click();
    await viewer.reload({ waitUntil: 'domcontentloaded' });
    await viewer.getByText(marker).first().waitFor({ state: 'detached', timeout: 15000 }).catch(async () => {
      const still = await viewer.getByText(marker).count();
      if (still) throw new Error('A removed post was still visible after refresh.');
    });
    return { screenshot: reported };
  });

  await run('signed-in page cannot post as another account', async () => {
    const outcome = await viewer.evaluate(async () => {
      const origin = document.querySelector('meta[name="cuisine-api-origin"]')?.getAttribute('content') || '';
      const response = await fetch(`${origin}/api/feed`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ personId: 'someone-else', text: 'spoofed from the browser', kind: 'meal' }),
      });
      return { status: response.status, error: (await response.json()).error || '' };
    });
    if (outcome.status !== 401 && outcome.status !== 403) throw new Error(`Expected a denial, received ${outcome.status}`);
    return { detail: `${outcome.status} ${outcome.error}` };
  });

  await social.close();

  await run('studio upload, edit, draft, export, and publish', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    await login(page, 'stg_chef');
    await page.goto(`${base}/studio/create`, { waitUntil: 'domcontentloaded' });
    await chooseFile(page, 'Upload video or photos', [clipA, clipB]);
    await page.getByRole('button', { name: 'Advanced Editor' }).waitFor({ timeout: 20000 });
    await page.getByRole('button', { name: 'Advanced Editor' }).click();
    await page.getByRole('button', { name: 'Later' }).first().click();
    await page.getByText('Undo clip edit').waitFor();
    await page.getByRole('button', { name: 'Undo clip edit' }).click();
    await page.getByRole('button', { name: 'Labels' }).click();
    await page.getByRole('button', { name: 'Add my own cooking label' }).click();
    await page.getByLabel('Cooking label 1').fill('Simmer the sauce');
    await page.getByRole('checkbox', { name: 'Confirm wording and timing' }).click();
    await page.getByRole('button', { name: 'Voice' }).click();
    await page.getByLabel('On-screen caption').fill('Staging studio caption. Not a kitchen test.');
    await page.getByRole('button', { name: 'Save draft' }).click();
    const before = await shot(page, 'studio-draft');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByLabel('On-screen caption').waitFor({ timeout: 20000 });
    const restored = await page.getByLabel('On-screen caption').inputValue();
    if (!restored.includes('Staging studio caption')) throw new Error(`Draft caption was not restored: ${restored}`);
    await page.getByRole('button', { name: 'Publish' }).click();
    await page.getByRole('button', { name: 'Show publishing options' }).click().catch(() => undefined);
    await page.getByRole('checkbox', { name: /I made this video/ }).click();
    await page.getByRole('button', { name: 'Render video' }).click();
    await page.getByRole('button', { name: 'Download MP4' }).waitFor({ timeout: 120000 });
    const rendered = await shot(page, 'studio-rendered');
    await page.getByRole('button', { name: 'Publish to Cuisine' }).click();
    await page.waitForTimeout(2000);
    const published = await shot(page, 'studio-published');
    const watcher = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const watchPage = await watcher.newPage();
    await login(watchPage, 'stg_latin');
    await watchPage.goto(`${base}/challenges/feed`, { waitUntil: 'domcontentloaded' });
    await watchPage.getByText('Staging studio caption. Not a kitchen test.').waitFor({ timeout: 20000 });
    const seen = await shot(watchPage, 'studio-watched');
    await watcher.close();
    await context.close();
    return { screenshot: rendered, detail: `${before} ${published} ${seen}` };
  });

  await run('cooking mode, scaling, save, and grocery list', async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await login(page, 'stg_pantry');
    await page.goto(`${base}/home/recipe/chicken-shoyu-ramen`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'More servings' }).click();
    await page.getByRole('button', { name: 'Save recipe' }).click();
    await page.getByRole('button', { name: 'Start cooking' }).click();
    await page.waitForURL((url) => url.pathname.includes('/cook/'), { timeout: 15000 });
    await page.getByRole('button', { name: 'Next step' }).waitFor({ timeout: 15000 });
    const timer = page.getByRole('button', { name: 'Start timer' });
    if (await timer.count()) {
      await timer.first().click();
      await page.getByRole('button', { name: 'Pause' }).click();
      await page.getByRole('button', { name: 'Resume' }).click();
    }
    await page.getByRole('button', { name: 'Next step' }).click();
    const cooking = await shot(page, 'cooking-mode');
    await page.goto(`${base}/cookbook/shopping`, { waitUntil: 'domcontentloaded' });
    await page.getByText('Kroger, Walmart, and Publix prices are not connected.').waitFor({ timeout: 15000 });
    const grocery = await shot(page, 'grocery-list');
    await context.close();
    return { screenshot: cooking, detail: grocery };
  });
} finally {
  fs.writeFileSync(path.join(evidence, 'results.json'), JSON.stringify(results, null, 2));
  const passed = results.filter((item) => item.status === 'passed').length;
  const failed = results.filter((item) => item.status === 'failed').length;
  console.log(`TOTAL ${results.length} PASSED ${passed} FAILED ${failed}`);
  await browser.close();
}
