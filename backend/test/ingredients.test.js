import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDatabase } from '../database.js';
import { ingredientCuisines, ingredientLine, INGREDIENT_SOURCES, masterIngredients, matchIngredient, productFulfills, RETAILERS } from '../../shared/ingredients.js';

const foods = [
  { name: 'Tomato', fdcId: 170457, description: 'Tomatoes, red, ripe, raw', per100g: { calories: 18, protein: 0.88, carbs: 3.89, fat: 0.2 } },
];
const catalog = [{ ingredients: [{ name: 'Tomato' }, { name: 'Tomato paste' }, { name: 'Ground egusi seeds' }] }];

describe('master ingredients', () => {
  const items = masterIngredients(foods, catalog);
  it('keeps a USDA food and a different prepared food apart', () => {
    assert.equal(matchIngredient('tomatoes', items).usdaFdcId, 170457);
    assert.equal(matchIngredient('Tomato paste', items).source, 'cuisine-catalog');
    assert.equal(matchIngredient('Tomato paste', items).per100g, null);
    assert.equal(matchIngredient('Ground egusi seeds', items).id, 'ground-egusi-seeds');
  });
  it('does not treat a packaged variant as the plain ingredient', () => {
    assert.equal(productFulfills('Fresh tomatoes', 'Tomato'), true);
    assert.equal(productFulfills('Tomato paste', 'Tomato'), false);
    assert.equal(productFulfills('Rice noodles', 'Rice'), false);
    assert.equal(productFulfills('Condensed soup, tomato', 'Tomato'), false);
    assert.equal(productFulfills('Tomato, Basil and Mozzarella Ravioli', 'Tomato'), false);
    assert.equal(matchIngredient('yuca').id, 'cassava');
    assert.equal(matchIngredient('cilantro').id, 'coriander-leaves');
    assert.equal(matchIngredient('aubergine').id, 'eggplant');
    assert.equal(matchIngredient('bonney pepper').id, 'scotch-bonnet-pepper');
    assert.equal(matchIngredient('doenjang').id, 'doenjang');
    assert.notEqual(matchIngredient('miso').id, matchIngredient('doenjang').id);
    // Dasheen may have its own entry once a recipe uses it, but it is never folded into another ingredient.
    assert.ok([undefined, 'dasheen'].includes(matchIngredient('dasheen')?.id));
    assert.ok([undefined, 'cocoyam'].includes(matchIngredient('cocoyam')?.id));
    assert.equal(matchIngredient('Chinese coriander'), null);
    assert.ok(masterIngredients().filter((item) => item.source === 'wikidata').length >= 700);
    const linked = ingredientCuisines();
    for (const region of ['African', 'European', 'Asian', 'North American', 'South American', 'Caribbean', 'Middle Eastern', 'Oceanian']) {
      assert.ok(linked.some((row) => row.cuisine === region), region);
    }
    assert.equal(linked.some((row) => row.ingredientId === 'doenjang' && row.cuisine === 'Japanese'), false);
    assert.equal(INGREDIENT_SOURCES.find((source) => source.id === 'openfoodfacts').status, 'separate');
    assert.equal(INGREDIENT_SOURCES.find((source) => source.id === 'fao-infoods').status, 'not_connected');
  });
  it('stores no retailer prices', () => {
    assert.deepEqual(RETAILERS.map((store) => store.id), ['kroger', 'walmart', 'publix', 'aldi', 'target', 'costco']);
    assert.ok(RETAILERS.every((store) => store.status === 'not_connected'));
    assert.equal(RETAILERS.some((store) => Object.hasOwn(store, 'price')), false);
    assert.match(ingredientLine(matchIngredient('Tomato', items)), /USDA FoodData Central 170457/);
    assert.match(ingredientLine(matchIngredient('Tomato paste', items)), /store prices are kept separate/);
  });
  it('stores the ingredient list apart from packaged products', async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'cuisine-ingredients-'));
    let db;
    try {
      db = await openDatabase({ directory, importDirectory: directory });
      await db.putIngredients(masterIngredients());
      await db.putRetailers(RETAILERS);
      const tomato = (await db.query('select source, usda_fdc_id, kcal_100g from cuisine_ingredients where id = $1', ['tomato'])).rows[0];
      const paste = (await db.query('select source, kcal_100g from cuisine_ingredients where id = $1', ['tomato-paste'])).rows[0];
      const stores = (await db.query('select status from cuisine_retailers order by id')).rows;
      assert.equal(tomato.source, 'usda');
      assert.equal(Number(tomato.usda_fdc_id), 170457);
      assert.equal(paste.source, 'cuisine-catalog');
      assert.equal(paste.kcal_100g, null);
      assert.equal(stores.length, 6);
      assert.ok(stores.every((store) => store.status === 'not_connected'));
      assert.equal(await db.productCount(), 0);
    } finally {
      try { await db?.close(); } finally { fs.rmSync(directory, { recursive: true, force: true }); }
    }
  });
});
