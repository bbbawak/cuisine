import assert from 'node:assert/strict';
import { dishSuggestionRows, allDishesHref, dishDestination, unstoredDishSuggestion, viewAllDishesLabel } from '../../shared/dish-suggestions.js';
import { catalogDishPage } from '../../shared/world.js';
describe('shared predictive search presentation', () => {
  it('retains the country and meal in View all even when the dish spelling is corrected', () => {
    assert.equal(allDishesHref('Cameroon jellof breakfast'), '/home/dishes?q=Cameroon%20jellof%20breakfast');
    assert.equal(viewAllDishesLabel(0), '');
    assert.equal(viewAllDishesLabel(1), 'View all 1 matching dish');
    assert.equal(viewAllDishesLabel(4), 'View all 4 matching dishes');
  });
  it('opens an explicitly selected regional recipe directly and preserves unselected regional choices', () => {
    assert.equal(dishDestination({kind:'variation',dishId:'jollof',countryCodes:['CM'],recipeId:'cameroon-jollof'}), '/home/recipe/cameroon-jollof');
    assert.equal(dishDestination({kind:'recipe',recipeId:'my soup'}), '/home/recipe/my%20soup');
    assert.equal(dishDestination({kind:'dish',name:'Sushi'}), '/home/preparing?q=Sushi');
    assert.equal(dishDestination({kind:'dish',dishId:'githeri',name:'Githeri'}), '/home/dish/githeri');
    const githeri = catalogDishPage('githeri');
    assert.equal(githeri.name, 'Githeri');
    assert.equal(githeri.countries[0].code, 'KE');
    assert.match(githeri.description, /maize/i);
    assert.equal(githeri.recipes.length, 0);
  });
  it('deduplicates and caps dropdown rows without limiting full search', () => {
    const hits = Array.from({length:20},(_,i)=>({id:String(i)}));
    const rows = dishSuggestionRows({results:hits,regional:[hits[0]],related:[hits[1]]});
    assert.equal(rows.length,10); assert.equal(new Set(rows.map(x=>x.id)).size,10);
    assert.deepEqual(dishSuggestionRows(null),[]);
  });
  it('offers the typed dish when the catalog has no match', () => {
    const empty = { results: [], regional: [], related: [] };
    assert.equal(unstoredDishSuggestion('bakso', empty, false).name, 'bakso');
    const hit = unstoredDishSuggestion('tteokbokki', empty, false);
    assert.equal(hit.name, 'tteokbokki');
    assert.equal(hit.recipeSource, 'AI-assisted');
    assert.equal(unstoredDishSuggestion('tteokbokki', empty, true), null);
    assert.equal(unstoredDishSuggestion('tteokbokki', { results: [{ id: 'bowl', name: 'Tteokbokki burrito' }] }, false).name, 'tteokbokki');
    assert.equal(unstoredDishSuggestion('tteokbokki', { results: [{ id: 'tteokbokki', name: 'Tteokbokki' }] }, false), null);
    assert.equal(unstoredDishSuggestion('Japan', empty, false), null);
    // Sushi and ramen are recorded dishes, so the page opens the record instead of offering to write them.
    assert.equal(unstoredDishSuggestion('ramen', empty, false), null);
  });
});
