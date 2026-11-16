import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright';

const root = '/Users/bcube/cuisine';
const evidence = path.join(root, 'backend/.runtime/staging-evidence');
const base = 'http://127.0.0.1:19007';
const accounts = JSON.parse(fs.readFileSync(path.join(root, 'backend/.runtime/staging-accounts.json'), 'utf8'));
const chef = accounts.find((account) => account.username === 'stg_chef');
const pantry = accounts.find((account) => account.username === 'stg_pantry');
const latin = accounts.find((account) => account.username === 'stg_latin');
const results = [];

function record(name, status, extra = {}) {
  results.push({ name, status, ...extra });
  console.log(status.toUpperCase(), name, extra.error || extra.detail || '');
}

async function login(page, account) {
  await page.goto(`${base}/sign-in`, { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Username').fill(account.username);
  await page.getByLabel('Password').fill(account.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL((url) => !url.pathname.includes('sign-in'), { timeout: 20000 });
}

const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.tracing.start({ screenshots: true, snapshots: false });
  const page = await context.newPage();
  await login(page, chef);
  await page.goto(`${base}/studio/create`, { waitUntil: 'domcontentloaded' });
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser', { timeout: 10000 }),
    page.getByRole('button', { name: 'Upload video or photos' }).click(),
  ]);
  await chooser.setFiles([path.join(evidence, 'clip-a.webm'), path.join(evidence, 'clip-b.webm')]);
  await page.getByRole('button', { name: 'Advanced Editor' }).waitFor({ timeout: 20000 });
  await page.getByRole('button', { name: 'Advanced Editor' }).click();
  await page.getByRole('button', { name: 'Later' }).first().click();
  await page.getByRole('button', { name: 'Undo clip edit' }).click();
  await page.getByRole('button', { name: 'Labels' }).click();
  await page.getByRole('button', { name: 'Add my own cooking label' }).click();
  await page.getByLabel('Cooking label 1').first().fill('Simmer the sauce');
  await page.getByRole('checkbox', { name: 'Confirm wording and timing' }).first().click();
  await page.getByRole('button', { name: 'Voice' }).click();
  await page.getByLabel('On-screen caption').fill('Staging studio caption. Not a kitchen test.');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await page.screenshot({ path: path.join(evidence, 'studio-draft.png'), fullPage: false });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByLabel('On-screen caption').waitFor({ timeout: 20000 });
  const restored = await page.getByLabel('On-screen caption').inputValue();
  if (!restored.includes('Staging studio caption')) throw new Error(`Draft was not restored: ${restored}`);
  await page.getByRole('button', { name: 'Publish' }).click();
  const share = page.getByRole('button', { name: 'Show publishing options' });
  if (await share.count()) await share.click();
  await page.getByRole('checkbox', { name: /I made this video/ }).click();
  await page.getByRole('button', { name: 'Render video' }).click();
  await page.getByRole('button', { name: 'Download MP4' }).waitFor({ timeout: 120000 });
  await page.screenshot({ path: path.join(evidence, 'studio-rendered.png'), fullPage: false });
  await page.getByRole('button', { name: 'Publish to Cuisine' }).click();
  await page.getByText(/Posted|published|community/i).first().waitFor({ timeout: 20000 }).catch(() => undefined);
  await page.screenshot({ path: path.join(evidence, 'studio-published.png'), fullPage: false });
  record('studio upload, draft restore, render, and publish', 'passed', { detail: 'download control appeared after render' });
  await context.tracing.stop({ path: path.join(evidence, 'studio-trace.zip') });
  await context.close();
} catch (error) {
  record('studio upload, draft restore, render, and publish', 'failed', { error: error instanceof Error ? error.message.split('\n')[0] : String(error) });
}
try {

  const watch = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const watchPage = await watch.newPage();
  await login(watchPage, latin);
  await watchPage.goto(`${base}/challenges/feed`, { waitUntil: 'domcontentloaded' });
  await watchPage.getByText('Staging studio caption. Not a kitchen test.').waitFor({ timeout: 20000 });
  await watchPage.screenshot({ path: path.join(evidence, 'studio-watched.png'), fullPage: false });
  record('another account sees the published studio video', 'passed');
  await watch.close();
} catch (error) {
  record('another account sees the published studio video', 'failed', { error: error instanceof Error ? error.message.split('\n')[0] : String(error) });
}
try {
  const cook = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const cookPage = await cook.newPage();
  await login(cookPage, pantry);
  await cookPage.goto(`${base}/home/recipe/chicken-shoyu-ramen`, { waitUntil: 'domcontentloaded' });
  await cookPage.getByRole('button', { name: 'More servings' }).click();
  await cookPage.getByRole('button', { name: 'Save recipe' }).click();
  await cookPage.getByRole('button', { name: 'Start cooking' }).click();
  await cookPage.waitForURL((url) => url.pathname.includes('/cook/'), { timeout: 15000 });
  const timer = cookPage.getByRole('button', { name: 'Start timer' });
  if (await timer.count()) {
    await timer.first().click();
    await cookPage.getByRole('button', { name: 'Pause' }).click();
    await cookPage.getByRole('button', { name: 'Resume' }).click();
  }
  await cookPage.getByRole('button', { name: 'Next step' }).click();
  await cookPage.screenshot({ path: path.join(evidence, 'cooking-mode.png'), fullPage: false });
  await cookPage.goto(`${base}/cookbook/shopping`, { waitUntil: 'domcontentloaded' });
  await cookPage.getByText('Kroger, Walmart, and Publix prices are not connected.').waitFor({ timeout: 15000 });
  await cookPage.screenshot({ path: path.join(evidence, 'grocery-list.png'), fullPage: false });
  record('cooking mode and grocery list', 'passed', { detail: 'checkout is not connected' });
  await cook.close();
} catch (error) {
  record('cooking mode and grocery list', 'failed', { error: error instanceof Error ? error.message.split('\n')[0] : String(error) });
} finally {
  fs.writeFileSync(path.join(evidence, 'studio-results.json'), JSON.stringify(results, null, 2));
  await browser.close();
}
