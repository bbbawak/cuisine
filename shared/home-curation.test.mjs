import assert from 'node:assert/strict';
import test from 'node:test';
import { homeMealAt, chooseHomePicks, writtenHomeMealCatalog, isHomeMealRecipe, mergeHomePicks,selectHomePhotoPicks,homePhotoKey } from './home-curation.js';

test('defaults to a single meal at local daypart boundaries', () => {
  assert.deepEqual([0, 10, 11, 15, 16, 23].map(homeMealAt), ['breakfast','breakfast','lunch','lunch','dinner','dinner']);
});
test('preserves the best match but shows three distinct cuisines when possible', () => {
  const cards = [{ id: 'a', origin: 'Ghana' }, { id: 'b', origin: 'ghana ' }, { id: 'c', origin: 'Peru' }, { id: 'd', origin: 'Korea' }, { id: 'e' }];
  assert.deepEqual(chooseHomePicks(cards).map(({id}) => id), ['a','c','d']);
});
test('fills sparse results without repeating or inventing recipes', () => {
  const a = { id: 'a' }, b = { id: 'b', origin: 'Ghana' };
  assert.deepEqual(chooseHomePicks([a,, b, a, {id:''}]), [a,b]);
  assert.deepEqual(chooseHomePicks([]), []);
});

import { recipes } from '../backend/data.js';
import { rankMealDishes } from './home-choice.js';

test('bundled Home offers three cookable pictured suggestions at every meal', () => {
  for (const meal of ['breakfast', 'lunch', 'dinner']) {
    const picked = chooseHomePicks(rankMealDishes(writtenHomeMealCatalog(recipes, meal)));
    assert.equal(picked.length, 3, meal);
    assert(picked.every(recipe => recipe.image && recipe.ingredients.length && recipe.steps.length), meal);
  }
});

test('sparse live meal results retain their leads and fill from distinct same-meal written picks', () => {
  const live = [{id:'one',origin:'Ghana'},{id:'two',origin:'Ghana'}];
  const written = [{id:'one',origin:'Ghana'},{id:'three',origin:'Peru'},{id:'four',origin:'Korea'}];
  const mixed = mergeHomePicks(live, written);
  assert.deepEqual(mixed.items.map(x=>x.id), ['one','two','three']);
  assert.equal(mixed.source,'mixed');
  assert.deepEqual(mergeHomePicks([], written), {items: written, source:'written'});
  assert.equal(mergeHomePicks(written, live, true).source,'written');
  assert.equal(mergeHomePicks(written, live).source,'live');
  assert.deepEqual(mergeHomePicks([], []), {items:[], source:'empty'});
});

test('each meal only accepts written ingredients and steps, positive time, meal tag, and nonblocked main dishes', () => {
  const good={id:'plate',title:'Stew',course:'main',meals:['lunch'],minutes:30,ingredients:[{name:'beans'}],steps:['Cook beans.']};
  assert(isHomeMealRecipe(good,'lunch'));
  assert(!isHomeMealRecipe(good,'breakfast'));
  assert(!isHomeMealRecipe({...good,steps:[]},'lunch'));
  assert(!isHomeMealRecipe({...good,quality:{status:'blocked'}},'lunch'));
  assert(!isHomeMealRecipe({...good,minutes:80},'lunch'));
  assert(!isHomeMealRecipe({...good,source:'historical'},'lunch'));
});

import { canDisplayRecipePhoto } from './dish-photo-fit.js';
const photo=(id,origin,image,imageSource='photograph',imageLevel=2)=>({id,origin,image,imageSource,imageLevel});
test('photo shelf prefers real local photographs over withheld live metadata and generated pictures, retaining true source',()=>{
  const live=[photo('jollof','Ghana','/photos/editorial-jollof.jpg'),photo('bad-level','Cuba','https://example.test/invalid.jpg','photograph',3),photo('live-ai','USA','/photos/ai.jpg','generated'),photo('live-real','Thai','/photos/thai.jpg')];
  const written=[photo('c','Caribbean','/photos/c.jpg'),photo('china','Chinese','/photos/china.jpg'),photo('g','Greek','/photos/g.jpg')];
  const result=selectHomePhotoPicks(live,written);assert.deepEqual(result.items.map(x=>x.id),['live-real','c','china']);assert.equal(result.source,'mixed');
  assert(result.items.every(canDisplayRecipePhoto));assert(result.items.every(x=>x.imageSource==='photograph'));
  const onlyWritten=selectHomePhotoPicks(live.slice(0,2),written);assert.equal(onlyWritten.source,'written');assert.equal(onlyWritten.items.length,3);
});
test('a failed lead or secondary asset is replaced with next eligible distinct recipe; all failures degrade without reselecting dead photos',()=>{
  const live=[photo('a','Thai','/photos/a.jpg'),photo('b','Cuba','/photos/b.jpg')],written=[photo('a','Thai','/photos/a-new.jpg'),photo('c','Ghana','/photos/c.jpg'),photo('d','Greek','/photos/d.jpg'),photo('e','Korea','/photos/e.jpg')];
  const first=selectHomePhotoPicks(live,written);assert.deepEqual(first.items.map(x=>x.id),['a','b','c']);
  const failed=new Set([homePhotoKey(first.items[0]),homePhotoKey(first.items[1])]);
  const retried=selectHomePhotoPicks(live,written,false,failed);assert.deepEqual(retried.items.map(x=>x.id),['a','c','d']);assert.equal(retried.items[0].image,'/photos/a-new.jpg');
  assert(retried.items.every(x=>!failed.has(homePhotoKey(x))));assert.equal(retried.source,'written');
  const all=new Set([...live,...written].map(homePhotoKey));const exhausted=selectHomePhotoPicks(live,written,false,all);assert(exhausted.items.every(x=>all.has(homePhotoKey(x))));assert.equal(exhausted.items.length,3);
});
test('every actual bundled meal has three displayable choices, preferring three real photos at lunch and dinner',()=>{
  for(const meal of ['breakfast','lunch','dinner']){
    const pool=rankMealDishes(writtenHomeMealCatalog(recipes,meal));const {items,source}=selectHomePhotoPicks([],pool);
    assert.equal(items.length,3,meal);assert.equal(source,'written');assert(items.every(r=>canDisplayRecipePhoto(r)&&isHomeMealRecipe(r,meal)),meal);
    assert(items.every(r=>r.image.startsWith('/photos/')),meal);
    if(meal!=='breakfast')assert(items.every(r=>r.imageSource==='photograph'),meal);
  }
});
