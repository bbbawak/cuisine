import assert from 'assert';
import { emptyLibrary, readVisibleRecipe, removeOwnedRecipe, saveOwnedRecipe, visibleRecipes } from '../creator-library.js';

const cook = { personId: 'ada', name: 'Ada' };
const stranger = { personId: 'sam', name: 'Sam' };
const recipe = {
  ...cook,
  title: 'Sunday beans',
  cuisine: 'Cameroonian',
  minutes: 40,
  servings: 4,
  ingredients: [{ name: 'Beans', amount: '2', unit: 'cup' }, { name: 'Onion', amount: '1', unit: 'pcs' }],
  steps: ['Cover the beans with water and boil them until they are soft enough to mash.', 'Fry the onion until it is soft, then stir the beans through.'],
};

describe('creator library', () => {
  it('keeps a new recipe private and hidden from someone else', () => {
    const store = emptyLibrary();
    const saved = saveOwnedRecipe(store, recipe);
    assert.equal(saved.privacy, 'private');
    assert.equal(visibleRecipes(store, stranger, () => false).length, 0);
    assert.throws(() => readVisibleRecipe(store, saved.id, stranger, () => false), /private/);
    assert.equal(readVisibleRecipe(store, saved.id, cook, () => false).title, 'Sunday beans');
  });

  it('shows a public recipe and a followers recipe only to a follower', () => {
    const store = emptyLibrary();
    const pub = saveOwnedRecipe(store, { ...recipe, title: 'Public beans', privacy: 'public' });
    const followers = saveOwnedRecipe(store, { ...recipe, title: 'Follower beans', privacy: 'followers' });
    assert.equal(visibleRecipes(store, stranger, () => false).map((item) => item.id).includes(pub.id), true);
    assert.equal(visibleRecipes(store, stranger, () => false).some((item) => item.id === followers.id), false);
    assert.equal(visibleRecipes(store, stranger, (owner) => owner === 'Ada').some((item) => item.id === followers.id), true);
  });

  it('refuses an ingredient without an amount, a filler step, a video, and someone else deleting it', () => {
    const store = emptyLibrary();
    assert.throws(() => saveOwnedRecipe(store, { ...recipe, ingredients: [{ name: 'Beans', amount: '', unit: '' }] }), /amount/);
    assert.throws(() => saveOwnedRecipe(store, { ...recipe, steps: ['Cook until done.'] }), /ready/);
    assert.throws(() => saveOwnedRecipe(store, { ...recipe, video: 'clip.mp4' }), /videos are not available/);
    const saved = saveOwnedRecipe(store, recipe);
    assert.throws(() => removeOwnedRecipe(store, saved.id, 'sam'), /not in your library/);
    assert.equal(removeOwnedRecipe(store, saved.id, 'ada').removed, saved.id);
  });
});
