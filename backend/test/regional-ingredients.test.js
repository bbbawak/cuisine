import assert from 'node:assert/strict';
import { withRequiredIngredients } from '../matching.js';
describe('regional draft ingredient integrity', () => {
  it('does not append generic Jollof stock to a complete regional draft', () => {
    const recipe = {title:'Jollof', aiAssisted:true, ingredients:[{name:'low-sodium vegetable stock',amount:'150',unit:'ml'}], steps:['Stir 150 ml low-sodium vegetable stock into the sauce.']};
    assert.deepEqual(withRequiredIngredients(recipe), recipe);
    assert.equal(withRequiredIngredients({...recipe,aiAssisted:false,source:'generated'}).ingredients.length,1);
  });
});
