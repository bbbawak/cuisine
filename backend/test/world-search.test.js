import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDatabase } from '../database.js';
import { recipes } from '../data.js';
import { dishRecords } from '../../shared/world.js';

describe('worldwide dish search', function () {
  this.timeout(120000);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cuisine-search-'));
  let db;
  before(async () => {
    db = await openDatabase({ directory: dir, importDirectory: dir });
    for (const recipe of recipes.filter((item) => ['jollof', 'eru', 'egusi', 'ndole', 'waakye'].includes(item.id))) await db.putRecipe(recipe, 'catalog');
    await db.putRecipe({ id: 'community-jollof', title: 'Sunday party jollof', privacy: 'public', cuisine: 'Nigeria', servings: 6, minutes: 70, ingredients: [{ name: 'Rice', amount: '2', unit: 'cup' }, { name: 'Tomato', amount: '3', unit: 'pcs' }], steps: ['Simmer the tomato and rice until the rice is tender.'] }, 'community');
    await db.upsertDishes(dishRecords());
    await db.settleSearchIndex();
    await db.ensureSearch();
  });
  after(async () => { await db?.close(); fs.rmSync(dir, { recursive: true, force: true }); });

  const search = (q) => db.searchWorld(q, { limit: 8 });

  it('finds sourced Gambian dishes across pages without substituting another country’s recipe', async () => {
    const ids = new Set();
    let offset = 0;
    let cursor;
    do {
      const page = await db.searchWorld('food from Gambia', { limit: 5, offset });
      assert.equal(page.place.code, 'GM');
      for (const result of page.results) {
        assert.ok(result.countryCodes.includes('GM'), result.name);
        assert.ok(!ids.has(result.id), result.id);
        if (result.dishId === 'jollof') assert.equal(result.recipeId, '');
        ids.add(result.id);
      }
      cursor = page.nextCursor;
      offset += page.results.length;
    } while (cursor);
    assert.ok(ids.size >= 10);
    const found = await search('Tio durango');
    assert.equal(found.results[0].name, 'Domoda');
    assert.equal(found.results[0].recipeId, '');
    assert.match((await db.world.dish(found.results[0].dishId)).sourceUrl, /^https:\/\/www\.fao\.org\//);
  });

  it('shows one Domoda and keeps a Gambian recipe on that dish', async () => {
    await db.upsertDishes([{ id: 'wd-domoda-test', name: 'Domoda', countryCodes: ['SN'], countries: ['Senegal'], source: 'wikidata', aliases: [] }]);
    await db.putRecipe({ id: 'domoda-sweet', title: 'Gambian Domoda with sweet potato', privacy: 'public', cuisine: 'Gambia', servings: 4, minutes: 50, ingredients: [{ name: 'Peanut butter', amount: '180', unit: 'g' }, { name: 'Sweet potato', amount: '600', unit: 'g' }], steps: ['Simmer the peanut butter and sweet potato over low heat until the sweet potato is tender.'] }, 'generated');
    await db.settleSearchIndex();
    const found = await db.searchWorld('Domoda', { limit: 8 });
    const named = found.results.filter((item) => item.name === 'Domoda');
    assert.equal(named.length, 1);
    assert.equal(named[0].dishId, 'domoda');
    assert.equal(named[0].recipeId, 'domoda-sweet');
    assert.equal(found.results.some((item) => item.name === 'Gambian Domoda with sweet potato'), false);
  });

  it('corrects jellof rice and keeps a different rice dish related', async () => {
    const found = await search('jellof rice');
    assert.match(found.didYouMean, /jollof/i);
    assert.equal(found.results[0].name, 'Jollof');
    assert.ok(found.results[0].countries.includes('Nigeria'));
    assert.equal(found.results[0].recipeId, 'jollof');
    assert.equal(found.results[0].minutes, 65);
    assert.ok(found.related.some((item) => item.name === 'Thieboudienne'));
    assert.ok(found.regional.some((item) => item.countries[0] === 'Ghana' && !item.recipeId));
  });
  it('keeps Cameroon Jellof as the lead regional result without borrowing the Nigerian recipe', async () => {
    const found = await search('cameroon jellof');
    assert.equal(found.place.code, 'CM');
    assert.equal(found.results[0].kind, 'variation');
    assert.deepEqual(found.results[0].countryCodes, ['CM']);
    assert.equal(found.results[0].recipeId, '');
    assert.deepEqual(found.results[0].ingredients, []);
    assert.ok(found.regional.some(item => item.countryCodes.includes('NG') && item.recipeId === 'jollof'));
  });
  it('recognizes jolof, egusi, eru and ndole without substring noise', async () => {
    assert.equal((await search('jolof')).results[0].name, 'Jollof');
    assert.equal((await search('egusi')).results[0].name, 'Egusi soup');
    const eru = await search('eru');
    assert.ok(eru.results.some((item) => item.name === 'Eru'));
    assert.ok(eru.results.every((item) => !/serundeng|beberuk/i.test(item.name)));
    assert.equal((await search('ndole')).results[0].name, 'Ndole');
  });
  it('finds chicken and rice dishes from different countries', async () => {
    const chicken = await search('chicken');
    const labels = chicken.results.map((item) => item.name);
    assert.ok(labels.length > 0);
    assert.ok((await search('jerk chicken')).results.some((item) => item.name === 'Jerk chicken'));
    assert.ok(new Set(chicken.results.flatMap((item) => item.countryCodes)).size >= 3);
    const rice = await search('rice');
    const riceNames = rice.results.map((item) => item.name);
    assert.ok(riceNames.length > 0);
    assert.ok(new Set(rice.results.flatMap((item) => item.countryCodes)).size >= 3);
    for (const name of ['Jollof', 'Paella', 'Nasi goreng']) assert.ok((await search(name)).results.some((item) => item.name === name), name);
  });
  it('lists Cameroon dishes and does not invent Nigerian breakfast tags', async () => {
    const cameroon = await search('Cameroon');
    assert.equal(cameroon.place.name, 'Cameroon');
    assert.ok(cameroon.results.some((item) => item.name === 'Eru'));
    const breakfast = await search('Nigerian breakfast');
    assert.equal(breakfast.place.name, 'Nigeria');
    assert.equal(breakfast.meal, 'breakfast');
    assert.ok(breakfast.mealUnrecorded > 0);
  });
  it('makes a published community recipe searchable and answers a repeat from cache', async () => {
    const found = await search('Sunday party jollof');
    assert.ok(found.results.some((item) => item.name === 'Jollof' || item.name === 'Sunday party jollof'));
    const started = performance.now();
    const again = await search('jellof rice');
    assert.ok(again.cached);
    assert.ok(performance.now() - started < 50);
  });
  it('recognizes the remaining requested global searches without inventing recipes', async () => {
    for (const q of ['biryani', 'soup', 'fried rice']) {
      const found = await search(q);
      assert.ok(found.results.length, `No catalog results for ${q}`);
      assert.equal(new Set(found.results.map(item => item.id)).size, found.results.length);
    }
    const accent = await search('Ndolé');
    assert.ok(accent.results.some(item => item.name === 'Ndole'));
    const absent = await search('zzzzqanonexistentdish');
    assert.equal(absent.results.length, 0);
  });
  it('completes partial dish names after spelling correction and within a country', async () => {
    for (const [query, expected] of [
      ['jolof ric', 'Jollof'],
      ['chicken tag', 'Chicken tagine'],
      ['Cameroon poulet d', 'Poulet DG'],
    ]) {
      const result = await search(query);
      assert.equal(result.results[0]?.name.toLowerCase(), expected.toLowerCase(), query);
    }
  });

  it('paginates a country directory without duplicate records', async () => {
    const first = await db.searchWorld('Cameroon', {limit:2});
    const second = await db.searchWorld('Cameroon', {limit:2,offset:2});
    assert.equal(first.results.length,2);
    assert.ok(first.nextCursor);
    assert.ok(second.results.length);
    assert.ok(!second.results.some(item=>first.results.some(previous=>previous.id===item.id)));
  });
  it('paginates beyond the former 1,000-dish country cap', async () => {
    await db.query(`insert into cuisine_dishes (id, name, countries, country_codes, meals, doc)
      select 'synthetic-gm-' || n, 'Synthetic dish ' || n, array['Gambia'], array['GM'],
        '{}'::text[], '{}'::jsonb from generate_series(1, 1005) n`);
    try {
      const first = await db.searchWorld('Gambia', { limit: 5, offset: 1000 });
      const next = await db.searchWorld('Gambia', { limit: 5, offset: 1005 });
      assert.ok(first.total >= 1005);
      assert.equal(first.results.length, 5);
      assert.ok(first.nextCursor);
      assert.equal(next.total, first.total);
      assert.ok(next.results.length);
      assert.ok(next.results.every(item => item.countryCodes.includes('GM')));
      assert.ok(next.results.every(item => !first.results.some(previous => previous.id === item.id)));
    } finally {
      await db.query("delete from cuisine_dishes where id like 'synthetic-gm-%'");
    }
  });

  it('loads canonical regional choices and keeps missing-country recipe IDs empty', async () => {
    const dish = await db.world.dish('jollof');
    assert.ok(dish.regional.find(item=>item.code==='NG').recipeIds.includes('jollof'));
    assert.deepEqual(dish.regional.find(item=>item.code==='CM').recipeIds,[]);
  });
  it('returns nothing for an empty query', async () => {
    const found = await search('   ');
    assert.equal(found.results.length, 0);
  });
});
