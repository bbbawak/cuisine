import assert from 'node:assert/strict';
import { interpretCookingRequest } from '../../shared/cooking-intent.js';
import { parseSearchIntent, searchResultLine } from '../../shared/catalog-search.js';
import { unstoredDishSuggestion } from '../../shared/dish-suggestions.js';
import { searchCatalog } from '../../shared/catalog-search.js';
import { recipes as bundled } from '../data.js';

// The sentences the front page promises to understand, and the wording around them.
describe('front page sentences', () => {
  it('reads "Find something I can make in 20 minutes" as any dish within 20 minutes', () => {
    const heard = interpretCookingRequest('Find something I can make in 20 minutes');
    assert.equal(heard.dish, '');
    assert.equal(heard.minutes, 20);
    const parsed = parseSearchIntent({ q: 'Find something I can make in 20 minutes' });
    assert.equal(parsed.q, '');
    assert.equal(parsed.time, 20);
  });

  it('keeps the time and drops "healthy", which no recipe can be checked against', () => {
    const heard = interpretCookingRequest('Find something healthy I can make in 20 minutes');
    assert.equal(heard.dish, '');
    assert.equal(heard.minutes, 20);
    assert.equal(parseSearchIntent({ q: 'Find something healthy I can make in 20 minutes' }).time, 20);
  });

  it('treats quick and fast as 30 minutes, and keeps a dish named "dinner rolls"', () => {
    assert.equal(interpretCookingRequest('quick dinner').minutes, 30);
    assert.equal(interpretCookingRequest('quick dinner').meal, 'dinner');
    assert.equal(parseSearchIntent({ q: 'fast dinner' }).time, 30);
    assert.equal(parseSearchIntent({ q: 'dinner rolls' }).q, 'dinner rolls');
    assert.equal(parseSearchIntent({ q: 'dinner rolls' }).meal, undefined);
    assert.equal(parseSearchIntent({ q: '30-minute dinner' }).time, 30);
  });

  it('splits "vegetarian dinner with beans but no peanuts" into diet, meal, food, and exclusion', () => {
    const heard = interpretCookingRequest('vegetarian dinner with beans but no peanuts');
    assert.equal(heard.diet, 'vegetarian');
    assert.equal(heard.meal, 'dinner');
    assert.deepEqual(heard.required, ['beans']);
    assert.ok(heard.excluded.some((food) => /peanut/i.test(food)));
  });

  it('reads "no oven dinner" as a whole request, not a change to an earlier dish', () => {
    const heard = interpretCookingRequest('no oven dinner');
    assert.notEqual(heard.intent, 'clarify');
    assert.equal(heard.meal, 'dinner');
  });

  it('keeps "pepper soup with goat" as a dish and a food, and "I have chicken and tomatoes" as foods', () => {
    const soup = interpretCookingRequest('pepper soup with goat');
    assert.equal(soup.dish, 'pepper soup');
    assert.equal(soup.required.length, 1);
    const have = interpretCookingRequest('I have chicken and tomatoes');
    assert.equal(have.dish, '');
    assert.deepEqual(have.required, ['chicken', 'tomatoes']);
  });

  it('counts matches across every page, not only the page on screen', () => {
    const page = ['Banana Oatmeal', 'Quesadillas'].map((title) => ({ title, description: '', ingredients: [] }));
    assert.match(searchResultLine('dinner', page, 41), /^41 recipes match/);
    assert.match(searchResultLine('dinner', page), /^2 recipes match/);
  });

  it('browses a place instead of writing a dish called "Show me Cameroonian dishes"', () => {
    const data = { query: 'x', place: { code: 'CM', name: 'Cameroon' }, results: [] };
    for (const text of ['Show me Cameroonian dishes', 'Italian food', 'find dishes from Cameroon']) assert.equal(unstoredDishSuggestion(text, data), null, text);
  });

  it('finds the Caribbean across Jamaica, Haiti, Trinidad, Cuba, and the Dominican Republic, each with real amounts and steps', () => {
    const found = searchCatalog(bundled, { cuisine: 'Caribbean', mode: 'all', limit: 100 });
    const countries = new Set(found.recipes.map((recipe) => recipe.country));
    for (const name of ['Jamaica', 'Haiti', 'Trinidad and Tobago', 'Cuba', 'Dominican Republic', 'Puerto Rico']) assert.ok(countries.has(name), `${name} is in the Caribbean`);
    assert.ok(found.total >= 20, 'more than the older seven');
    for (const recipe of bundled.filter((item) => item.tags?.includes('caribbean'))) {
      assert.ok(recipe.ingredients.every((item) => Number(item.amount) > 0), `${recipe.id} has amounts`);
      assert.ok(recipe.steps.length >= 4 && recipe.steps.every((step) => step.length > 40), `${recipe.id} has real steps`);
      if (recipe.image && recipe.imageSource === 'generated') {
        assert.match(recipe.imageLabel || '', /AI.generated/i, `${recipe.id} discloses its generated image`);
      } else if (recipe.image) {
        assert.ok(recipe.imageCredit && recipe.imageSource === 'photograph', `${recipe.id} credits its photograph`);
      }
    }
  });
});
