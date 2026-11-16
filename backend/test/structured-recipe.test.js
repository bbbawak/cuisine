import assert from 'node:assert/strict';
import { askStructuredRecipe, validateStructuredRecipe } from '../structured-recipe.js';

const request = { query: 'Githeri', canonicalDishId: 'githeri', region: 'Kenya', minutes: 30, sourceIds: ['catalog:githeri'] };
const draft = {
  status: 'ready',
  canonicalDishId: 'githeri',
  canonicalName: 'Githeri',
  title: 'Githeri',
  region: 'Kenya',
  description: 'A maize and bean preparation.',
  servings: 4,
  ingredients: [
    { id: 'maize', name: 'Canned maize', amount: '2', unit: 'cups', preparation: 'drained', optional: false },
    { id: 'beans', name: 'Canned beans', amount: '2', unit: 'cups', preparation: 'drained', optional: false },
  ],
  steps: [
    { number: 1, text: 'Simmer canned maize and canned beans for 20 minutes, until hot.', ingredientIds: ['maize', 'beans'], minutes: 20, heat: 'low', doneness: 'hot throughout' },
    { number: 2, text: 'Rest the beans (beans) off the heat until the steam subsides.', ingredientIds: [], minutes: 5, heat: 'off', doneness: 'steam subsides' },
  ],
  prepMinutes: 5, cookMinutes: 20, restMinutes: 5, totalMinutes: 30,
  equipment: ['Saucepan'], sourceIds: ['catalog:githeri'],
  provenance: 'ai-generated', verificationStatus: 'not-kitchen-tested',
};

describe('structured public recipes', () => {
  it('requests strict structured output and preserves step references and measured ingredients', async () => {
    const client = { chat: { completions: { create: async (body, options) => {
      assert.equal(body.response_format.json_schema.strict, true);
      assert.equal(body.messages[0].role, 'system');
      assert.equal(JSON.parse(body.messages[1].content).query, 'Githeri');
      assert.equal(options.maxRetries, 0);
      return { choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(draft) } }] };
    } } } };
    const recipe = await askStructuredRecipe(client, request, { timeoutMs: 1000 });
    assert.equal(recipe.title, 'Githeri');
    assert.equal(recipe.minutes, 30);
    assert.equal(recipe.ingredients[0].note, 'drained');
    assert.deepEqual(recipe.structuredSteps[0].ingredientIds, ['maize', 'beans']);
    assert.match(recipe.steps[1], /5 minutes/);
    assert.equal(recipe.steps[1].includes('(beans)'), false);
    assert.equal(recipe.structuredSteps[1].text.includes('(beans)'), false);
    assert.equal(recipe.imageStatus, 'pending');
    assert.equal(recipe.verificationStatus, 'not-kitchen-tested');
  });

  it('rejects unsupported identity, region, timing and sources before saving', () => {
    assert.equal(validateStructuredRecipe({ ...draft, title: 'Githeri with greens' }, request).title, 'Githeri with greens');
    assert.throws(() => validateStructuredRecipe({ ...draft, title: 'Kimchi Fried Rice' }, request), /requested dish/);
    assert.equal(validateStructuredRecipe({ ...draft, title: 'Gambian peanut stew', description: 'Domoda is a groundnut stew.', canonicalDishId: 'domoda', canonicalName: 'Domoda', region: '' }, { ...request, query: 'Domoda', canonicalDishId: 'domoda', region: '' }).title, 'Domoda');
    assert.throws(() => validateStructuredRecipe({ ...draft, title: 'Groundnut soup', description: 'A peanut soup.', canonicalDishId: 'domoda', canonicalName: 'Domoda', region: '' }, { ...request, query: 'Domoda', canonicalDishId: 'domoda', region: '' }), /requested dish/);
    assert.throws(() => validateStructuredRecipe({ ...draft, title: 'Oven Githeri bake' }, request), /requested dish/);
    assert.throws(() => validateStructuredRecipe({ ...draft, region: 'Nigeria' }, request), /region was changed/);
    assert.throws(() => validateStructuredRecipe({ ...draft, totalMinutes: 35 }, request), /time/);
    assert.equal(validateStructuredRecipe({ ...draft, title: 'Ghanaian Kelewele — Spiced Fried Plantain', region: 'Kenya', canonicalDishId: 'githeri' }, { ...request, query: 'kelewele', region: '' }).title, 'Ghanaian Kelewele — Spiced Fried Plantain');
    assert.equal(validateStructuredRecipe({
      ...draft,
      title: 'Ghanaian Fufu with Chicken Light Soup',
      region: 'Kenya',
      canonicalDishId: 'githeri',
      totalMinutes: 45,
      prepMinutes: 14,
      cookMinutes: 26,
      restMinutes: 10,
      verificationStatus: 'Not source-verified or kitchen-tested. The rest overlaps the end of cooking, so elapsed time is 45 minutes.',
    }, { ...request, query: 'fufu and light soup', region: '', minutes: 0 }).title, 'Ghanaian Fufu with Chicken Light Soup');
    assert.throws(() => validateStructuredRecipe({ ...draft, sourceIds: ['made-up'] }, { ...request, sourceIds: [] }), /source was not supplied/);
  });

  it('rejects missing ingredient references, step numbers and nonpositive amounts', () => {
    const invalid = structuredClone(draft);
    invalid.ingredients[0].amount = '0';
    invalid.steps[0].ingredientIds = ['unknown'];
    invalid.steps[1].number = 4;
    assert.throws(() => validateStructuredRecipe(invalid, request), (error) =>
      /positive quantity/.test(error.message) && /unknown ingredient/.test(error.message) && /consecutive number/.test(error.message));
  });

  it('preserves clarification and insufficient evidence as distinct outcomes', () => {
    assert.throws(() => validateStructuredRecipe({ status: 'needs_clarification', clarifications: [{ name: 'Pierogi' }] }, request),
      (error) => error.category === 'clarification' && error.clarifications[0].query === 'Pierogi');
    assert.throws(() => validateStructuredRecipe({ status: 'insufficient_evidence' }, request),
      (error) => error.category === 'evidence');
  });
});
