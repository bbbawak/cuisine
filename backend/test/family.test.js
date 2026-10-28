import assert from 'assert';
import { familyIsThin, freshFamily, mergeFamily, recipeKey, recipeSlug } from '../family.js';

describe('recipe family', () => {
  it('keeps the catalog dish and drops a generated copy of the same title', () => {
    const taken = new Set(['jollof']);
    assert.equal(recipeKey('Jollof', taken), 'jollof-2');
    assert.equal(recipeKey('Jollof Rice', taken), 'jollof-rice');
    const merged = mergeFamily(
      [{ id: 'jollof', title: 'Jollof Rice', family: 'dish', dish: 'Jollof Rice' }],
      [
        { id: 'jollof-2', title: 'Jollof Rice', family: 'dish', dish: 'Jollof Rice' },
        { id: 'vegan-jollof-rice', title: 'Vegan Jollof Rice', family: 'variation', variation: 'vegan', dish: 'Jollof Rice' },
        { id: 'party-jollof', title: 'Party Jollof Rice', family: 'recipe', dish: 'Jollof Rice' },
      ],
    );
    assert.deepEqual(merged.map((item) => item.id), ['jollof', 'party-jollof', 'vegan-jollof-rice']);
    assert.equal(merged[0].family, 'dish');
    assert.equal(merged[2].family, 'variation');
  });

  it('asks for more recipes while a dish has fewer than four other ways to cook it', () => {
    const blocked = freshFamily(
      [
        { title: 'Jollof Rice' },
        { title: 'Smoky Jollof Rice' },
        { title: 'Smoky Jollof Rice' },
      ],
      ['Jollof Rice'],
    );
    assert.deepEqual(blocked.map((item) => item.title), ['Smoky Jollof Rice']);
    assert.equal(familyIsThin([{ family: 'dish' }, { family: 'recipe' }]), true);
    assert.equal(familyIsThin([
      { family: 'dish' },
      { family: 'recipe' },
      { family: 'recipe' },
      { family: 'variation' },
      { family: 'variation' },
    ]), false);
    assert.equal(recipeSlug('Corn Chaff'), 'corn-chaff');
  });
});