import assert from 'node:assert/strict';
import { findTechnique, techniquesInStep, TECHNIQUES } from '../../shared/techniques.js';

const ids = (text) => techniquesInStep(text).map((item) => item.id);

describe('written technique help', () => {
  it('finds a technique by name or alias and never invents one', () => {
    assert.equal(findTechnique('sautéing').id, 'saute');
    assert.equal(findTechnique('simmering').id, 'simmer');
    assert.equal(findTechnique('quantum entangle'), null);
  });
  it('names the technique a step really uses', () => {
    assert.deepEqual(ids('Simmer the sauce on low heat for 20 minutes.'), ['simmer']);
    assert.deepEqual(ids('Let the meat rest for 10 minutes before slicing.'), ['rest']);
    assert.deepEqual(ids('Reduce the sauce by half, stirring now and then.'), ['reduce']);
    assert.deepEqual(ids('Toast the cumin seeds in a dry pan until fragrant.'), ['toast']);
    assert.deepEqual(ids('Cover and steam the broccoli for 4 minutes.'), ['steam']);
  });
  it('does not mistake everyday words for techniques', () => {
    assert.deepEqual(ids('Blend the tomatoes with a splash of stock. Keep the rest of the stock for step 4.'), []);
    assert.deepEqual(ids('Reduce the heat to low and cover.'), []);
    assert.deepEqual(ids('Reduce heat to medium-low.'), []);
    assert.deepEqual(ids('Lift the lid away from you and let the steam escape.'), []);
    assert.deepEqual(ids('Serve with toast and butter.'), []);
  });
  it('gives every entry a how-to, and a safety line where heat or knives are involved', () => {
    for (const technique of TECHNIQUES) assert.ok(technique.how.length > 30, technique.id);
    for (const id of ['boil', 'fry', 'blanch', 'steam', 'dice', 'mince', 'saute', 'caramelize', 'parboil', 'reduce']) assert.ok(findTechnique(id).safety.length > 10, id);
  });
});
