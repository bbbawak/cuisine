import {test,expect} from '@playwright/test';
test('default smoothie works without asking the dinner generator',async({page})=>{
 let dinnerRequests=0;await page.route('**/api/recipes/generateByIngredients',route=>{dinnerRequests++;return route.fulfill({status:503,json:{error:'unavailable'}});});
 await page.goto('/home/smoothie');await page.getByRole('button',{name:'Blend',exact:true}).click();
 await expect(page.getByText('Banana + Mango smoothie',{exact:true})).toBeVisible();
 await expect(page.getByText(/Basic blending guide, not kitchen-tested/)).toBeVisible();
 await expect(page.getByRole('button',{name:'Create a private AI smoothie recipe',exact:true})).toBeVisible();
 expect(dinnerRequests).toBe(0);
 await page.getByRole('button',{name:'Banana, selected',exact:true}).click();
 await page.getByRole('button',{name:'Mango, selected',exact:true}).click();
 await expect(page.getByRole('button',{name:'Blend',exact:true})).toBeDisabled();
});
test('room failures do not look like an empty room directory',async({page})=>{
 await page.route('**/api/studio/sessions?**',route=>route.fulfill({status:503,json:{error:'Rooms unavailable'}}));
 await page.goto('/challenges/feed?lane=live');
 await expect(page.getByText(/Cooking rooms could not be reached/)).toBeVisible();
 await expect(page.getByText('No live rooms right now.',{exact:true})).toHaveCount(0);
});
test('nutrition does not present incomplete ingredient references as a serving total',async({page})=>{
 await page.goto('/explore/nutrition/miso?servings=3');
 await expect(page.getByText('Per-serving estimate unavailable',{exact:true})).toBeVisible();
 await expect(page.getByText(/USDA FoodData Central/)).toHaveCount(0);
 await page.getByRole('button',{name:'View ingredient references',exact:true}).click();
 await expect(page.getByText('The references below are for 100 g of each listed food, not a serving of this dish.',{exact:true})).toBeVisible();
});
test('shortage, purchase review, consumption confirmation and undo preserve quantities',async({page})=>{
 await page.goto('/home/ingredients-discovery?ingredients=Eggs');
 const add=page.getByRole('button',{name:'Add missing amounts to grocery list →',exact:true}).first();
 await add.click();await expect(page.getByText(/Added Tomato/)).toBeVisible();
 await add.click();await expect(page.getByText(/No new items added/)).toBeVisible();
 await page.goto('/cookbook/shopping');await page.getByRole('checkbox',{name:'Tomato 4 piece',exact:true}).click();
 await page.getByRole('button',{name:'Put bought items in My Kitchen',exact:true}).click();
 await expect(page.getByRole('textbox',{name:'Amount',exact:true})).toHaveValue('4');
 await page.getByRole('button',{name:'Save to My Kitchen',exact:true}).click();
 await expect(page.getByRole('button',{name:'Edit Tomato',exact:true})).toContainText('4 piece');
 await page.goto('/cook/shakshuka');await expect(page.getByText('Step 1 of 5 · 2 servings',{exact:true})).toBeVisible();
 await page.goto('/profile/pantry');await expect(page.getByRole('button',{name:'Edit Tomato',exact:true})).toContainText('4 piece');
 await page.goto('/cook/shakshuka');for(let i=0;i<4;i++)await page.getByRole('button',{name:'Next step',exact:true}).click();
 await page.getByRole('button',{name:'Finish',exact:true}).click();
 await expect(page.getByText('Nothing changes until you confirm.',{exact:false})).toBeVisible();
 await page.getByRole('button',{name:'Update My Kitchen',exact:true}).click();
 await page.goto('/profile/pantry');await expect(page.getByRole('button',{name:'Edit Tomato',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Undo last change',exact:true}).click();
 await expect(page.getByRole('button',{name:'Edit Tomato',exact:true})).toContainText('4 piece');
});
