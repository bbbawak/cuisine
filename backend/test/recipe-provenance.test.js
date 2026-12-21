import assert from 'node:assert/strict';
import { fitsFilters, recipeFilters } from '../../shared/recipe-filters.js';
import { searchCatalog } from '../../shared/catalog-search.js';
import { documentedKitchenTest, matchesRecipeSource, publicationState, recipeDetailNote, recipeProvenance, recipeRecord, recipeSourceLine } from '../../shared/recipe-provenance.js';
import { emptyLibrary, saveOwnedRecipe } from '../creator-library.js';

const cook = { personId: 'cook-1', name: 'Maria' };
const base = {
  title: 'Beans',
  ingredients: [{ name: 'Beans', amount: '2', unit: 'cups' }],
  steps: ['Simmer the beans until they are tender, about 40 minutes.'],
  privacy: 'public',
  ...cook,
};

describe('recipe provenance', () => {
  it('keeps a Cuisine recipe distinct from AI, community, and a kitchen test', () => {
    const recipe = { id: 'eru', title: 'Eru', source: 'catalog', author: '', aiAssisted: false, quality: { status: 'pass' } };
    const item = recipeProvenance(recipe);
    assert.equal(item.source, 'cuisine');
    assert.equal(item.label, 'Cuisine');
    assert.equal(item.verification, '');
    assert.equal(recipeSourceLine(recipe), 'Editorial · Cuisine Kitchen');
    assert.equal(recipeSourceLine({ id: 'ai', source: 'generated', aiAssisted: true }), 'AI-assisted recipe');
    assert.equal(recipeSourceLine({ id: 'h', source: 'historical', credit: 'Historical public-domain text from Kuchnia polsko-amerykańska (1917). Not a tested modern recipe.' }), 'Imported · Kuchnia polsko-amerykańska (1917)');
    assert.doesNotMatch(recipeDetailNote(recipe), /authentic|kitchen-tested|chef-approved/i);
  });

  it('labels a generated recipe as AI and does not promote a passing check', () => {
    const recipe = { id: 'soup', title: 'Hearty Chicken Dumpling Soup', source: 'generated', aiAssisted: true, validation: { label: 'AI-generated, unverified', confidence: 'unverified' }, quality: { status: 'pass' } };
    const item = recipeProvenance(recipe);
    assert.equal(item.source, 'ai');
    assert.equal(item.creator, 'Cuisine AI');
    assert.equal(item.verification, '');
    assert.match(recipeDetailNote(recipe), /AI-assisted recipe/);
    assert.match(recipeDetailNote(recipe), /Not kitchen-tested/);
    assert.doesNotMatch(recipeDetailNote(recipe), /chef approval does not/i);
  });

  it('keeps a cook as the author when AI only helped', () => {
    const recipe = { source: 'community', privacy: 'private', ownerName: 'Maria', aiAssisted: true, sourceRecipeId: 'soup', sourceRecipeTitle: 'Hearty Chicken Dumpling Soup', sourceRecipeAuthor: 'Cuisine AI' };
    const item = recipeProvenance(recipe);
    assert.equal(item.source, 'personal');
    assert.equal(item.creator, 'Maria');
    assert.equal(item.label, 'Your version · AI-assisted');
    assert.equal(item.original.title, 'Hearty Chicken Dumpling Soup');
    assert.match(recipeDetailNote(recipe), /does not replace the original/);
  });

  it('does not treat a name or an upload as a verified chef or a kitchen test', () => {
    const named = { source: 'community', privacy: 'public', ownerName: 'Chef Maria', author: 'Chef Maria' };
    assert.equal(recipeProvenance(named).source, 'community');
    assert.equal(recipeProvenance(named).label, 'Community');
    assert.equal(documentedKitchenTest({ documented: true, cookedAt: '2026-11-02', record: 'short' }), false);
    assert.equal(recipeProvenance({ ...named, kitchenTest: { documented: true, cookedAt: 'yesterday', record: 'x'.repeat(50) } }).verification, '');
  });

  it('shows verified chef and kitchen-tested only from stored evidence', () => {
    const record = 'Cooked once in a home kitchen on a recorded date. The greens were tender and the sauce was finished after the fish.';
    const recipe = { source: 'community', privacy: 'public', ownerName: 'Amina', chefVerified: true, kitchenTest: { documented: true, cookedAt: '2026-11-02', record } };
    const item = recipeProvenance(recipe);
    assert.equal(item.source, 'chef');
    assert.equal(item.label, 'Verified chef');
    assert.equal(item.verification, 'kitchen-tested');
    assert.match(recipeSourceLine(recipe), /Verified chef · By Amina · Kitchen-tested/);
    assert.match(recipeDetailNote(recipe), /not evidence for every culinary tradition/);
  });

  it('drops kitchen-tested when the card revision changes', () => {
    const revision = 'a'.repeat(64);
    const tested = {
      ...base, source: 'catalog', revision,
      kitchenTest: {
        documented: true, revision, cookedAt: '2026-11-02',
        record: 'A second cook followed the card and measured the finished yield and timing.',
      },
    };
    assert.equal(publicationState(tested), 'kitchen-tested');
    const changed = { ...tested, revision: 'b'.repeat(64), ingredients: [{ name: 'Beans', amount: '3', unit: 'cups' }] };
    assert.notEqual(publicationState(changed), 'kitchen-tested', 'the old test belongs to the earlier recipe revision');
    assert.doesNotMatch(recipeSourceLine(changed), /Kitchen-tested/);
    assert.equal(recipeRecord(changed).testing, 'untested');
    assert.equal(fitsFilters(tested, recipeFilters({ tested: '1' })), true);
    assert.equal(fitsFilters(changed, recipeFilters({ tested: '1' })), false);
    assert.notEqual(publicationState({ ...tested, kitchenTest: { ...tested.kitchenTest, revision: undefined } }), 'kitchen-tested');
  });

  it('filters one catalog without turning a cook into a chef', () => {
    const recipes = [
      { id: 'a', title: 'Eru', source: 'catalog', ingredients: [{ name: 'Eru' }], steps: ['Simmer.'] },
      { id: 'b', title: 'Home Eru', source: 'community', ownerName: 'Maria', ingredients: [{ name: 'Eru' }], steps: ['Simmer.'] },
      { id: 'c', title: 'Quick Eru', source: 'generated', aiAssisted: true, ingredients: [{ name: 'Eru' }], steps: ['Simmer.'] },
      { id: 'd', title: 'Chef Eru', source: 'community', ownerName: 'Amina', chefVerified: true, ingredients: [{ name: 'Eru' }], steps: ['Simmer.'] },
    ];
    assert.deepEqual(searchCatalog(recipes, { source: 'generated' }).recipes.map((recipe) => recipe.id), ['c']);
    assert.deepEqual(searchCatalog(recipes, { source: 'chef' }).recipes.map((recipe) => recipe.id), ['d']);
    assert.deepEqual(searchCatalog(recipes, { source: 'community' }).recipes.map((recipe) => recipe.id).sort(), ['b', 'd']);
    assert.equal(matchesRecipeSource(recipes[1], 'chef'), false);
  });

  it('keeps origin, evidence, testing, and publication apart', () => {
    const generated = recipeRecord({ source: 'generated', aiAssisted: true, privacy: 'public', validation: { confidence: 'ai-validated', sources: [] } });
    assert.equal(generated.origin, 'ai-generated');
    assert.equal(generated.evidence, 'unsupported');
    assert.equal(generated.testing, 'untested');
    assert.equal(generated.publication, 'published');
    const backed = recipeRecord({ source: 'generated', aiAssisted: true }, { sources: [{ kind: 'catalog', id: 'jollof' }] });
    assert.equal(backed.evidence, 'source-backed');
    assert.equal(backed.testing, 'untested');
    const record = 'Cooked once in a home kitchen on a recorded date. The sauce thickened and the fish flaked.';
    assert.equal(recipeRecord({ source: 'community', privacy: 'public', kitchenTest: { documented: true, cookedAt: '2026-11-02', record } }).testing, 'kitchen-tested');
    assert.equal(recipeRecord({ source: 'generated', privacy: 'public', validation: { confidence: 'blocked' } }).publication, 'blocked');
    assert.equal(recipeRecord({ source: 'community', privacy: 'private', ownerName: 'Maria' }).publication, 'draft');
  });

  it('ignores a cook claiming chef verification on save', () => {
    const store = emptyLibrary();
    const saved = saveOwnedRecipe(store, { ...base, chefVerified: true, kitchenTest: { documented: true, cookedAt: '2026-11-02', record: 'x'.repeat(50) } });
    assert.equal(saved.chefVerified, false);
    assert.equal(saved.kitchenTest, undefined);
    saved.chefVerified = true;
    const edited = saveOwnedRecipe(store, { ...base, id: saved.id, title: 'Beans again', chefVerified: false });
    assert.equal(edited.chefVerified, true);
    assert.equal(recipeProvenance(edited).label, 'Verified chef');
  });
});
