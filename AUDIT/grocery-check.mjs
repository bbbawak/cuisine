export default async function run(page) {
  await page.goto('http://127.0.0.1:19006/home/recipe/recipe-dempetengo', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Add to grocery list' }).waitFor({ timeout: 20000 });
  await page.getByRole('button', { name: 'Add to grocery list' }).click();
  const add = page.getByRole('button', { name: /^Add \d+ to my list$/ });
  await add.waitFor({ timeout: 10000 });
  const addLabel = await add.innerText();
  await add.click();
  await page.getByText(/Added /).waitFor({ timeout: 10000 });
  const note = await page.locator('body').innerText();
  await page.goto('http://127.0.0.1:19006/cookbook/shopping', { waitUntil: 'domcontentloaded' });
  await page.getByText('Shopping list').waitFor({ timeout: 15000 });
  const shop = await page.locator('body').innerText();
  return {
    addLabel,
    addedNote: (note.match(/Added [^\n]+/) || [])[0] || '',
    empty: /shopping list is empty/i.test(shop),
    hasRice: /rice/i.test(shop),
  };
}
