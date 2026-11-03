import assert from 'assert';
import { emptyLibrary, likeVisibleRecipe, readVisibleRecipe, removeOwnedRecipe, saveOwnedRecipe, visibleRecipes } from '../creator-library.js';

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

  it('adds prep, cooking, and waiting into the total and counts a real like', () => {
    const store = emptyLibrary();
    const saved = saveOwnedRecipe(store, { ...recipe, privacy: 'public', prepMinutes: 10, cookMinutes: 25, waitMinutes: 5 });
    assert.equal(saved.minutes, 40);
    assert.equal(likeVisibleRecipe(store, saved.id, stranger, () => false).likes, 1);
    assert.equal(likeVisibleRecipe(store, saved.id, stranger, () => false).liked, false);
    assert.throws(() => likeVisibleRecipe(store, saved.id, { personId: '', name: '' }, () => false), /display name/);
  });
});

describe('recipe versions and concurrent edits',()=>{
  it('preserves original attribution when a saved variation is edited',()=>{
    const store=emptyLibrary();const version=saveOwnedRecipe(store,{...recipe,sourceRecipeId:'original-1',sourceRecipeTitle:'Original beans',sourceRecipeAuthor:'Original cook'});
    const edited=saveOwnedRecipe(store,{...recipe,id:version.id,title:'My edited beans',sourceRecipeId:'forged',sourceRecipeAuthor:'Someone else'});
    assert.equal(edited.sourceRecipeId,'original-1');assert.equal(edited.sourceRecipeAuthor,'Original cook');assert.equal(edited.privacy,'private');
  });
  it('rejects an outdated editor without overwriting the saved recipe',()=>{
    const store=emptyLibrary();const saved=saveOwnedRecipe(store,recipe);
    assert.throws(()=>saveOwnedRecipe(store,{...recipe,id:saved.id,title:'Outdated change',expectedUpdatedAt:'old-version'}),/changed since/);
    assert.equal(store.recipes[0].title,recipe.title);
  });
});

describe('concise multilingual methods',()=>{
  it('accepts short actionable steps without forcing English-length padding',()=>{
    assert.equal(saveOwnedRecipe(emptyLibrary(),{...recipe,steps:['拌匀']}).steps[0],'拌匀');
    assert.equal(saveOwnedRecipe(emptyLibrary(),{...recipe,steps:['Beat eggs.']}).steps[0],'Beat eggs.');
    assert.equal(saveOwnedRecipe(emptyLibrary(),{...recipe,steps:['Mix everything until just combined.']}).steps[0],'Mix everything until just combined.');
  });
  it('blocks known contradictory dietary claims when sharing, while preserving private work', () => {
    const store = emptyLibrary();
    const contradictory = { ...recipe, diet: ['vegan'], ingredients: [{name:'Beef',amount:'200',unit:'g'}] };
    const draft = saveOwnedRecipe(store, {...contradictory, privacy:'private'});
    assert.equal(draft.privacy, 'private');
    assert.throws(() => saveOwnedRecipe(store, {...contradictory, id:draft.id, privacy:'public'}), /Review the vegan label/);
    assert.equal(store.recipes.find(r=>r.id===draft.id).privacy, 'private');
    assert.throws(() => saveOwnedRecipe(store, {...recipe, privacy:'public', diet:['gluten-free'], ingredients:[{name:'Wheat flour',amount:'1',unit:'cup'}]}), /Review the gluten-free label/);
    assert.equal(saveOwnedRecipe(store, {...recipe, privacy:'public', diet:['vegan']}).privacy, 'public');
  });

});
