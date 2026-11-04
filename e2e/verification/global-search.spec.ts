import { test, expect } from '@playwright/test';
for (const width of [375, 768, 1440]) {
  test(`regional autocomplete retains country through View all at ${width}px`, async ({page}) => {
    await page.setViewportSize({width,height:900});
    await page.goto('/home/search');
    const search = page.getByRole('combobox');
    await search.fill('cameroon jellof');
    await expect(page.getByRole('option').first()).toContainText('Cameroon');
    await expect(page.getByRole('option')).not.toHaveCount(0);
    expect(await page.getByRole('option').count()).toBeLessThanOrEqual(10);
    await page.getByRole('button',{name:/View all.*matching/}).click();
    await expect(page).toHaveURL(/q=cameroon%20jellof/);
    await expect(page.getByText(/from Cameroon/)).toBeVisible();
    await page.getByRole('button',{name:/Jollof.*Cameroon/}).click();
    await expect(page).toHaveURL(/dish\/jollof\?country=CM/);
    await expect(page.getByRole('heading',{name:'Jollof · Cameroon',exact:true})).toBeVisible();
    await expect(page.getByRole('button',{name:'Create Cameroon Jollof recipe',exact:true})).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBeLessThanOrEqual(2);
  });
}
