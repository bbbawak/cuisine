import assert from 'node:assert/strict';
import { dishSuggestionRows, allDishesHref, dishDestination } from '../../shared/dish-suggestions.js';
describe('shared predictive search presentation', () => {
  it('retains the country and meal in View all even when the dish spelling is corrected', () => {
    assert.equal(allDishesHref('Cameroon jellof breakfast'), '/home/dishes?q=Cameroon%20jellof%20breakfast');
  });
  it('opens regional choices before a linked recipe and keeps country context', () => {
    assert.equal(dishDestination({kind:'variation',dishId:'jollof',countryCodes:['CM'],recipeId:'cameroon-jollof'}), '/home/dish/jollof?country=CM');
    assert.equal(dishDestination({kind:'recipe',recipeId:'my soup'}), '/home/recipe/my%20soup');
  });
  it('deduplicates and caps dropdown rows without limiting full search', () => {
    const hits = Array.from({length:20},(_,i)=>({id:String(i)}));
    const rows = dishSuggestionRows({results:hits,regional:[hits[0]],related:[hits[1]]});
    assert.equal(rows.length,10); assert.equal(new Set(rows.map(x=>x.id)).size,10);
    assert.deepEqual(dishSuggestionRows(null),[]);
  });
});
