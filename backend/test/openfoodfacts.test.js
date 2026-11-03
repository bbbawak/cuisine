import assert from 'node:assert/strict';
import fs from 'node:fs';
import { productFromFields, productFromRow, productMatchesIngredient, productPantryNote, TsvRows } from '../../shared/openfoodfacts.js';

describe('Open Food Facts products', () => {
  const tomato = {
    code: '12345678', product_name: 'Tomato', brands: 'Garden', quantity: '400 g',
    categories_tags: 'en:tomatoes', countries_tags: 'en:cameroon', 'energy-kcal_100g': '', proteins_100g: '',
  };

  it('keeps an empty nutrient empty and drops non-food', () => {
    const product = productFromFields(tomato);
    assert.equal(product.kcal100g, null);
    assert.equal(product.protein100g, null);
    assert.equal(product.soldIn[0], 'en:cameroon');
    assert.equal(productFromFields({ ...tomato, product_name: 'Dish soap' }), null);
    assert.equal(productFromFields({ ...tomato, product_name: 'Surprise', categories_tags: 'en:non-food' }), null);
  });

  it('does not let a tomato product satisfy tomato paste', () => {
    assert.equal(productMatchesIngredient('Tomato', 'Tomato paste'), false);
    assert.equal(productMatchesIngredient('Tomatoes', 'Tomato'), true);
  });

  it('reads a quoted row without treating the barcode as a recipe', () => {
    const parser = new TsvRows();
    const rows = parser.push('code\tproduct_name\tbrands\n12345678\t"Tomato\tpaste"\tGarden\n');
    const product = productFromRow(parser.header, rows[0]);
    assert.equal(product.name, 'Tomato paste');
    assert.match(productPantryNote({ brand: product.brand, size: product.quantity, barcode: product.code, soldIn: product.soldIn, attribution: '' }), /not stored as a Cuisine recipe/);
    const search = fs.readFileSync(new URL('../database.js', import.meta.url), 'utf8');
    const body = search.slice(search.indexOf('async search(options'), search.indexOf('return db;'));
    assert.equal(body.includes('cuisine_products'), false);
  });
});
