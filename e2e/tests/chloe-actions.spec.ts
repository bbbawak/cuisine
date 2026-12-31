import { expect, test, type Page } from './fixtures';

// Chloe's typed composer sits behind the Keyboard control; the old Actions menu
// was replaced by spoken or typed requests and the idle starter cards.
async function openChloeKeyboard(page: Page) {
  await page.getByRole('button', { name: 'Ask Chloe', exact: true }).first().click();
  await page.getByRole('button', { name: 'Keyboard', exact: true }).click();
  const input = page.getByRole('textbox', { name: 'Type to Chloe' });
  await expect(input).toBeVisible();
  return input;
}

test('a guest can dictate groceries as text, approve the measured draft, and reopen the saved list', async ({ page }) => {
  await page.goto('/home');
  const input = await openChloeKeyboard(page);
  await input.fill('Make a grocery list');
  await input.press('Enter');
  await input.fill('two onions, one bag of rice, and spinach');
  await input.press('Enter');
  await expect(page.getByText('Grocery list to review', {exact: true})).toBeVisible();
  await page.getByRole('button', {name: 'Save list', exact: true}).click();
  await expect(page.getByText(/^I saved Groceries: onions, rice, spinach in Grocery Lists\./).first()).toBeVisible();
  await page.goto('/cookbook/shopping');
  await page.reload();
  const saved = page.getByText(/^Groceries: onions, rice, spinach/).first();
  await expect(saved).toBeVisible();
  await saved.click();
  await expect(page.getByText(/onions/i).nth(1)).toBeVisible();
});

test('a failed guest save keeps its draft and a retry saves exactly one list', async ({ page }) => {
  await page.addInitScript(() => {
    const set = Storage.prototype.setItem;
    let failed = false;
    Storage.prototype.setItem = function(key, value) {
      if (!failed && value.includes('"title":"Groceries: lemons, apples"') && value.startsWith('[{"id":"chloe-list-')) {
        failed = true;
        throw new Error('Injected grocery write failure');
      }
      set.call(this, key, value);
    };
  });
  await page.goto('/home');
  const input = await openChloeKeyboard(page);
  await input.fill('Save a grocery list with three lemons and two apples');
  await input.press('Enter');
  await expect(page.getByText(/I couldn’t confirm the save\./).first()).toBeVisible();
  await expect(page.getByText(/in Grocery Lists\./)).toHaveCount(0);
  await input.fill('Yes, save it');
  await input.press('Enter');
  await expect(page.getByText(/^I saved Groceries: lemons, apples in Grocery Lists\./).first()).toBeVisible();
  const count = await page.evaluate(() => {
    for (const key of Object.keys(localStorage)) {
      try {
        const items = JSON.parse(localStorage.getItem(key) || 'null');
        if (Array.isArray(items) && items.some(row => row?.title === 'Groceries: lemons, apples')) {
          return items.filter(row => row?.title === 'Groceries: lemons, apples').length;
        }
      } catch { /* Other keys can contain simple text. */ }
    }
    return 0;
  });
  expect(count).toBe(1);
});

// A published catalog dish: the offline staging API cannot generate unpublished recipes.
test('the active dish and servings carry into the saved list from Actions', async ({ page }) => {
  await page.goto('/home');
  const input = await openChloeKeyboard(page);
  await input.fill('I am making jollof rice for one.');
  await input.press('Enter');
  await expect(page.getByText(/I’ll use the amounts for 1/)).toBeVisible();
  await input.fill('Save missing ingredients');
  await input.press('Enter');
  await expect(page.getByText(/in Grocery Lists\./).first()).toBeVisible();
  await expect(page.getByText(/Jollof Rice for 1/i).first()).toBeVisible();
});

test('typed Chloe destination command opens the exact real Market screen', async ({ page }) => {
  await page.goto('/home');
  const input = await openChloeKeyboard(page);
  await input.fill('Open Market');
  await input.press('Enter');
  await expect(page).toHaveURL(/\/home\/market(?:[?#].*)?$/);
  await expect(page.getByRole('heading',{name:'Market',exact:true})).toBeVisible();
  await expect(page.getByRole('textbox',{name:'US ZIP code'})).toBeVisible();
});

test('previewing another week does not write the active plan or grocery list', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('chefbuddy.mealPlan', JSON.stringify({start:'2026-12-28',days:[{id:'jollof',title:'Jollof Rice',day:1,meal:'dinner',cuisine:'Nigerian',minutes:45,why:'',ingredients:[]}],cooked:[]}));
    localStorage.setItem('chefbuddy.shop', JSON.stringify([{id:'test-rice',name:'Rice',amount:'2 lb',done:false,source:'plan',planned:'2 lb'}]));
  });
  await page.goto('/home/meal-plan');
  const active = page.getByRole('button',{name:'Next week',exact:true});
  await expect(active).toBeVisible();
  await expect(page.getByText(/Jollof Rice/).first()).toBeVisible();
  const before = await page.evaluate(() => [localStorage.getItem('chefbuddy.mealPlan'),localStorage.getItem('chefbuddy.shop'),localStorage.getItem('chefbuddy.mealHistory')]);
  await active.click();
  await expect(page.getByText('Browsing does not change your active plan or grocery list.')).toBeVisible();
  await page.getByRole('button',{name:'Preview next week'}).click();
  const after = await page.evaluate(() => [localStorage.getItem('chefbuddy.mealPlan'),localStorage.getItem('chefbuddy.shop'),localStorage.getItem('chefbuddy.mealHistory')]);
  expect(after).toEqual(before);
  await page.getByRole('button',{name:'Keep my active week'}).click();
  await expect(page.getByText(/Jollof Rice/).first()).toBeVisible();
});
