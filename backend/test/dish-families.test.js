import assert from 'node:assert/strict';
import { familySuggestions, presentFamily, styleGap, withProposedStyles } from '../../shared/dish-families.js';
import { searchCatalog } from '../../shared/catalog-search.js';
import { unstoredDishSuggestion } from '../../shared/dish-suggestions.js';

describe('dish discovery', () => {
  it('builds a sushi grid from stored names and leaves a specific title as a recipe', () => {
    const recipes = [{ id: 'salmon', title: 'Salmon Nigiri Sushi', cuisine: 'Japanese' }];
    const dishes = [{ name: 'Sushi burrito', countries: ['United States'] }];
    const family = presentFamily('sushi', recipes, dishes);
    const names = family.members.map((member) => member.name);
    assert.ok(names.includes('Salmon Nigiri Sushi'));
    assert.ok(names.includes('Sushi burrito'));
    assert.equal(names.includes('Maki'), false);
    assert.equal(names.includes('Nigiri'), false);
    assert.equal(presentFamily('salmon nigiri', recipes, dishes), null);
    const chicken = presentFamily('chicken', [{ title: 'Grilled chicken' }, { title: 'Chicken soup' }]);
    const chickenNames = chicken.members.map((member) => member.name);
    assert.ok(chickenNames.includes('Jerk chicken'));
    assert.ok(chickenNames.includes('Chicken tagine'));
    assert.equal(chickenNames.includes('Chicken curry'), false);
    assert.match(family.summary, /does not make one dish a type of another/);
    const proposed = withProposedStyles(family, 'sushi', [{ name: 'Nigiri', summary: 'Fish on seasoned rice.', cuisine: 'Japanese' }, { name: 'Maki', summary: 'Rice and filling rolled in seaweed.', cuisine: 'Japanese' }], recipes);
    assert.equal(proposed.members[0].name, 'Nigiri');
    assert.equal(proposed.members[0].recipeCount, 1);
    assert.equal(proposed.members[1].name, 'Maki');
    assert.equal(proposed.members[1].recipeCount, 0);
    assert.equal(proposed.members[1].proposed, true);
    assert.equal(styleGap('sushi', [{ title: 'Salmon Nigiri Sushi' }]), true);
    assert.equal(styleGap('cinrnchaff'), false);
    assert.equal(styleGap('henryhey'), false);
    assert.equal(styleGap('jollof'), false);
    assert.equal(styleGap('rice'), false);
    assert.equal(styleGap('salmon nigiri', recipes), false);
    assert.equal(unstoredDishSuggestion('bakso', { results: [], regional: [], related: [] }, false).name, 'bakso');
  });

  it('uses recorded countries and kinds, and does not treat biryani as a type of jollof', () => {
    const jollof = presentFamily('jollof rice', [{ id: 'jollof', title: 'Jollof Rice', cuisine: 'Nigeria' }]);
    const names = jollof.members.map((member) => member.name);
    assert.ok(names.includes('Nigeria Jollof'));
    assert.ok(names.includes('Ghana Jollof'));
    assert.ok(names.includes('Thieboudienne'));
    assert.equal(names.includes('Biryani'), false);
    assert.equal(jollof.members.find((member) => member.name === 'Thieboudienne').summary, 'Recorded as related. This is not a subtype.');
    const rice = presentFamily('rice', []);
    assert.ok(rice.members.some((member) => member.name === 'Biryani'));
    assert.ok(rice.members.some((member) => member.name === 'Jollof'));
    const soup = presentFamily('soup', []);
    assert.ok(soup.members.some((member) => member.name === 'Egusi soup'));
    assert.equal(soup.members.some((member) => member.name === 'Chicken noodle soup'), false);
    const egusi = presentFamily('egusi soup', [{ id: 'egusi', title: 'Egusi Soup', cuisine: 'Nigeria' }]);
    assert.ok(egusi.members.some((member) => member.name === 'Nigeria Egusi soup'));
    assert.equal(egusi.members.some((member) => member.name === 'Chicken noodle soup'), false);
  });

  it('keeps suggestions on stored dish names and drops words that are not stored foods', () => {
    const suggestions = familySuggestions('sush');
    assert.equal(suggestions.some((item) => item.name === 'Nigiri'), false);
    const found = searchCatalog([{ id: 'jollof', title: 'Jollof Rice', cuisine: 'Nigeria', ingredients: [{ name: 'Rice' }], steps: ['Cook the rice.'] }], { q: 'something spicy with rice' });
    assert.equal(found.recipes[0].id, 'jollof');
    assert.ok(found.ignored.includes('spicy'));
  });
});
