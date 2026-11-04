import {test,expect} from '@playwright/test';
import fs from 'node:fs';
const axe=fs.readFileSync(require.resolve('axe-core/axe.min.js'),'utf8');
test('find, scale, save, reload and retain the saved recipe',async({page})=>{
 await page.goto('/home/search?q=Miso%20Soup&mode=all');
 await page.getByRole('button',{name:'Open Miso Soup',exact:true}).click();
 await page.getByRole('button',{name:'More servings',exact:true}).click();
 await expect(page.getByText('Serves 3',{exact:true}).first()).toBeVisible();
 await page.getByRole('button',{name:'Save recipe',exact:true}).click();
 await expect(page.getByRole('button',{name:'Remove from saved',exact:true})).toBeVisible();
 await page.reload();
 await expect(page.getByRole('button',{name:'Remove from saved',exact:true})).toBeVisible();
});
test('timer survives next/back and refresh',async({page})=>{
 await page.goto('/cook/miso');
 await page.getByRole('button',{name:'Start timer',exact:true}).click();
 await page.getByRole('button',{name:'Next step',exact:true}).click();
 await expect(page.getByRole('button',{name:/^Timer for step 1:/})).toBeVisible();
 await page.getByRole('button',{name:'Back',exact:true}).click();
 await expect(page.getByRole('button',{name:'Pause',exact:true})).toBeVisible();
 await page.reload();
 await expect(page.getByRole('button',{name:'Pause',exact:true})).toBeVisible();
});
test('time-filtered published dish does not request unconstrained generation',async({page})=>{
 let writes=0;await page.route('**/api/recipes/search',async route=>{writes++;await route.fulfill({json:{recipes:[]}});});
 await page.goto('/home/search?q=Jollof%20rice&time=30&mode=all');
 await expect(page.getByRole('button',{name:'Under 30 min, selected',exact:true})).toBeVisible();
 await expect(page.getByText('No recipe in the current catalog fits 30 minutes.',{exact:true})).toBeVisible();
 await expect(page.getByText(/recipe below was written for this search/)).toHaveCount(0);
 expect(writes).toBe(0);
 await expect(page.getByRole('heading',{name:'Every dish by cuisine',exact:true})).toHaveCount(0);
});
test('assistant provider failure preserves question and retry recovers',async({page})=>{
 await page.route('**/api/agent/cook',route=>route.fulfill({json:{kind:'talk'}}));
 let count=0;
 await page.route('**/api/assistant/message',route=>{count++;return route.fulfill(count===1?{status:502,json:{error:'Assistant unavailable'}}:{json:{reply:'Try a tomato and onion omelette. Cook the eggs until set.'}});});
 await page.goto('/home/assistant');
 await page.getByRole('textbox',{name:'Message',exact:true}).fill('What can I cook with eggs?');
 await page.getByRole('button',{name:'Send',exact:true}).click();
 await expect(page.getByRole('button',{name:'Retry question',exact:true})).toBeVisible();
 await expect(page.getByText('What can I cook with eggs?',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Retry question',exact:true}).click();
 await expect(page.getByText('Try a tomato and onion omelette. Cook the eggs until set.',{exact:true})).toBeVisible();
 expect(count).toBe(2);
});
for(const width of [375,768,1440])test(`core pages reflow and axe audit at ${width}px`,async({page},testInfo)=>{
 await page.setViewportSize({width,height:900});
 const results=[];
 for(const route of ['/home','/home/search?q=Miso%20Soup&mode=all','/home/recipe/miso','/home/ingredients-discovery']){
  await page.goto(route);await expect(page.getByRole('button',{name:/^Home(?:, selected)?$/})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
  await page.addScriptTag({content:axe});
  const result=await page.evaluate(async()=>await (window as any).axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}}));
  results.push({route,violations:result.violations.map((v:any)=>({id:v.id,impact:v.impact,description:v.description,nodes:v.nodes.map((n:any)=>({target:n.target,summary:n.failureSummary}))}))});
 }
 await testInfo.attach(`axe-${width}`,{body:JSON.stringify(results,null,2),contentType:'application/json'});
 expect(results.flatMap(r=>r.violations.filter((v:any)=>['critical','serious'].includes(v.impact))),JSON.stringify(results)).toEqual([]);
});
