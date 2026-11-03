import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { countryCoverage } from '../../shared/coverage.js';
import { browseCountry } from '../../shared/catalog-search.js';
import { sourceDecision } from '../../shared/recipe-sources.js';
import { openDatabase } from '../database.js';
import { recipes } from '../data.js';

describe('country coverage', () => {
  it('keeps a country that has no dishes and does not invent a million recipes', () => {
    const report = countryCoverage(
      [{ code: 'CM', name: 'Cameroon' }, { code: 'NR', name: 'Nauru' }],
      [{ code: 'CM', dishes: 3, with_recipe: 1, missing_recipe: 2, with_image: 1 }],
      { dishes: 3, withRecipe: 1, missingRecipe: 2, withImage: 1, catalogRecipes: 1, aiRecipes: 0 },
    );
    assert.equal(report.countries.find((row) => row.code === 'NR').dishes, 0);
    assert.equal(report.countries.find((row) => row.code === 'CM').completeRecipes, 1);
    assert.equal(report.countries.find((row) => row.code === 'CM').missingRecipes, 2);
    assert.equal(report.claim, 'One million usable recipes are not stored.');
    assert.equal(report.synthetic, false);
    assert.equal(report.totals.dishes, 3);
  });

  it('keeps USDA nutrition out of the recipe catalog', () => {
    assert.equal(sourceDecision('usda').kind, 'ingredients');
    assert.equal(sourceDecision('usda').decision, 'imported');
  });
});

describe('repeated imports', () => {
  it('stores one dish and one product when the same record arrives twice', async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'cuisine-dedupe-'));
    const db = await openDatabase({ directory, importDirectory: directory });
    try {
      const dish = { id: 'tomato-stew', name: 'Tomato stew', countries: ['Nigeria'], countryCodes: ['NG'], meals: [], recipeId: '', aliases: ['tomato gravy'], source: 'test', sourceId: 't1', license: 'test', image: '', imageCredit: '' };
      await db.upsertDishes([dish]);
      await db.upsertDishes([{ ...dish, aliases: ['tomato gravy'] }]);
      assert.equal(Number((await db.query('select count(*)::int as count from cuisine_dishes')).rows[0].count), 1);
      const found = await db.searchDishes('gravy');
      assert.equal(found.length, 1);
      assert.equal(found[0].id, 'tomato-stew');
      const product = { code: '12345678', name: 'Tomato', brand: '', quantity: '', categories: [], allergens: [], ingredients: '', soldIn: [], kcal100g: null, protein100g: null, carbs100g: null, fat100g: null, sourceUrl: '' };
      await db.putProducts([product]);
      await db.putProducts([{ ...product, brand: 'A', kcal100g: 18 }]);
      assert.equal(await db.productCount(), 1);
      assert.equal((await db.product('12345678')).brand, 'A');
      await db.recordIngestionError({ id: 'usda:170457', source: 'usda', externalId: '170457', message: 'first' });
      await db.recordIngestionError({ id: 'usda:170457', source: 'usda', externalId: '170457', message: 'second' });
      const errors = await db.ingestionErrors();
      assert.equal(errors.length, 1);
      assert.equal(errors[0].message, 'second');
    } finally {
      await db.close();
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });
});

describe('dish search', () => {
  it('keeps Pad Thai separate from the other Thai recipe', async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'cuisine-pad-thai-'));
    const db = await openDatabase({ directory, importDirectory: directory });
    try {
      for (const id of ['padthai', 'curry']) await db.putRecipe(recipes.find((recipe) => recipe.id === id), 'catalog');
      assert.equal(browseCountry('pad thai'), null);
      assert.equal(browseCountry('Thai')?.code, 'TH');
      assert.equal(browseCountry('Thailand')?.code, 'TH');
      const found = await db.search({ q: 'pad thai' });
      assert.deepEqual(found.recipes.map((recipe) => recipe.id), ['padthai']);
      const countryBrowse = await db.search({ q: 'Thai' });
      assert.deepEqual(countryBrowse.recipes.map((recipe) => recipe.id).sort(), ['curry', 'padthai']);
    } finally {
      await db.close();
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });
});
