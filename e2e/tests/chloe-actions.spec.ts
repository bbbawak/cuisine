import { expect, test } from './fixtures';

test('a guest can dictate groceries as text, approve the measured draft, and reopen the saved list', async ({ page }) => {
  await page.goto('/home');
  await page.getByRole('button', { name: 'Ask Chloe', exact: true }).click();
  await page.getByRole('button', { name: 'Chloe actions' }).click();
  await page.getByRole('button', { name: 'Make a grocery list' }).click();
  const input = page.getByRole('textbox', { name: 'Type to Chloe' });
  await input.fill('two onions, one bag of rice, and spinach');
  await input.press('Enter');
  await expect(page.getByText('Grocery list to review', {exact: true})).toBeVisible();
  await page.getByRole('button', {name: 'Save list', exact: true}).click();
  await expect(page.getByText('Saved to Grocery Lists', {exact:true})).toBeVisible();
  await page.getByRole('button', {name: 'Open list and choose a store'}).click();
  await expect(page).toHaveURL(/cookbook\/shopping\?list=chloe-list-/);
  await page.reload();
  await expect(page.getByText('Groceries: onions, rice, spinach', {exact:true}).first()).toBeVisible();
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
  await page.getByRole('button', {name:'Ask Chloe', exact:true}).click();
  const input = page.getByRole('textbox', {name:'Type to Chloe'});
  await input.fill('Save a grocery list with three lemons and two apples');
  await input.press('Enter');
  await expect(page.getByText(/I couldn’t confirm the save\./).first()).toBeVisible();
  await expect(page.getByText('Saved to Grocery Lists', {exact:true})).toHaveCount(0);
  await input.fill('Yes, save it');
  await input.press('Enter');
  await expect(page.getByText('Saved to Grocery Lists', {exact:true})).toBeVisible();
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

test('the active soup and servings carry into the saved list from Actions', async ({ page }) => {
  await page.goto('/home');
  await page.getByRole('button', {name:'Ask Chloe',exact:true}).click();
  const input = page.getByRole('textbox', {name:'Type to Chloe'});
  await input.fill('I am making butternut squash soup for one.');
  await input.press('Enter');
  await expect(page.getByText(/I’ll use the amounts for 1/)).toBeVisible();
  await page.getByRole('button',{name:'Chloe actions'}).click();
  await page.getByRole('button',{name:'Save missing ingredients'}).click();
  await expect(page.getByText('Saved to Grocery Lists',{exact:true})).toBeVisible();
  await expect(page.getByText('Butternut squash soup for 1',{exact:true})).toBeVisible();
});
