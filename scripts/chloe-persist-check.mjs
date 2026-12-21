import playwright from '../e2e/node_modules/playwright/index.js';

const { chromium } = playwright;
import { writeFileSync } from 'node:fs';

const base = process.env.BASE || 'http://127.0.0.1:19006';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const notes = [];
const say = async (text) => {
  const box = page.locator('[aria-label="Type to Chloe"]');
  if (!(await box.isVisible())) await page.locator('[aria-label="Keyboard"]').click();
  await box.waitFor({ timeout: 10000 });
  await box.fill(text);
  await page.locator('[aria-label="Send"]').click();
  await page.waitForTimeout(1500);
};
const stored = () => page.evaluate(() => {
  const keys = Object.keys(localStorage);
  const pick = (needle) => keys.filter((key) => key.toLowerCase().includes(needle)).map((key) => [key, localStorage.getItem(key)]);
  return { plan: pick('meal'), pantry: pick('pantry') };
});

await page.goto(`${base}/home/assistant`, { waitUntil: 'domcontentloaded', timeout: 120000 });
await page.evaluate(() => localStorage.setItem('chefbuddy.onboarded', '1'));
await page.reload({ waitUntil: 'networkidle', timeout: 120000 });
await page.locator('[aria-label="Keyboard"]').waitFor({ timeout: 30000 });
await say('Save Red Lentil Soup on Wednesday.');
await page.getByText(/saved as|didn’t save|couldn’t find|couldn’t save/i).first().waitFor({ timeout: 20000 });
const afterSave = await stored();
await page.reload({ waitUntil: 'domcontentloaded' });
const afterReload = await stored();
await page.goto(`${base}/home/meal-plan`, { waitUntil: 'domcontentloaded', timeout: 120000 });
const planText = await page.locator('body').innerText();
notes.push({ step: 'plan-screen', hasTitle: /red lentil soup/i.test(planText) });

await page.goto(`${base}/home/assistant`, { waitUntil: 'domcontentloaded' });
await page.locator('[aria-label="Keyboard"]').waitFor({ timeout: 20000 });
await say('I bought 2 cups of spinach.');
await say('confirm pantry update');
await say('I used half the spinach.');
await say('confirm pantry update');
const afterPantry = await stored();
await page.reload({ waitUntil: 'domcontentloaded' });
const pantryReload = await stored();
await page.locator('[aria-label="Keyboard"]').click();
await page.locator('[aria-label="Type to Chloe"]').fill('confirm pantry update');
await page.locator('[aria-label="Send"]').click();
await page.waitForTimeout(1500);
const pantryAgain = await stored();
const report = { afterSave, afterReload, planText: planText.slice(0, 1500), afterPantry, pantryReload, pantryAgain, notes };
writeFileSync('docs/chloe-persist-check.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify({
  planKept: JSON.stringify(afterSave) === JSON.stringify(afterReload),
  screen: notes[0],
  pantrySameAfterReload: JSON.stringify(afterPantry) === JSON.stringify(pantryReload),
  pantrySameAfterSecondConfirm: JSON.stringify(pantryReload) === JSON.stringify(pantryAgain),
}, null, 2));
await browser.close();
