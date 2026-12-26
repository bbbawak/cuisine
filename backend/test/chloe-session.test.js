import { beginChloeTurn,chloeTurnMatches,singleNamedTimerIntent,pendingMealGroceryRequest } from '../../shared/chloe-session.js';
import assert from 'node:assert/strict';
import {
  clarifyingQuestion,
  emptyChloeSession,
  mergeChloeSession,
  shouldOfferAllergyAsk,
} from '../../shared/chloe-session.js';
import { softenSpeechTypos } from '../../shared/chef-conversation.js';

describe('Chloe session + speech soften', () => {
  it('offers one allergy clarifying question when unknown', () => {
    const session = emptyChloeSession();
    assert.match(clarifyingQuestion(session), /allerg/i);
    assert.equal(shouldOfferAllergyAsk(session, 'What should I cook for dinner?'), true);
    assert.equal(shouldOfferAllergyAsk(mergeChloeSession(session, { allergyAsked: true }), 'What should I cook?'), false);
  });

  it('softens pep per soup and khach apuri for search', () => {
    assert.match(softenSpeechTypos('pep per soup'), /pepper soup/i);
    assert.match(softenSpeechTypos('khach apuri'), /khachapuri/i);
    assert.match(softenSpeechTypos('chin chin'), /chin chin/i);
  });
});

describe('Chloe selected recipe memory', () => {
  it('keeps the recipe and servings through an unrelated turn and a storage reload', () => {
    const cooking = emptyChloeSession({ activeRecipeId: 'eru', activeServings: 3, lastTurn: { kind: 'chat', mode: 'joke' } });
    const unpacked = JSON.parse(JSON.stringify(cooking));
    const restored = mergeChloeSession(emptyChloeSession(unpacked), { goal: 'Is the microphone on?' });
    assert.equal(restored.activeRecipeId, 'eru');
    assert.equal(restored.activeServings, 3);
  });
});

describe('Chloe task refresh', () => {
  it('restores an Eru grocery preview with its exact recipe revision and no authorization to save', () => {
    const pendingGrocery = {
      name: 'update_shopping_list', recipeId: 'eru', recipeRevision: 'eru-v2', title: 'Eru',
      servings: 3, missing: ['500 g Waterleaf'], excluded: ['red palm oil'], confirmed: true,
    };
    const restored = mergeChloeSession(emptyChloeSession(), JSON.parse(JSON.stringify({
      activeRecipeId: 'eru', activeServings: 3, activeRecipeRevision: 'eru-v2', activeStep: 2, pendingGrocery,
    })));
    assert.equal(restored.activeStep, 2);
    assert.equal(restored.activeRecipeRevision, 'eru-v2');
    assert.equal(restored.pendingGrocery.servings, 3);
    assert.deepEqual(restored.pendingGrocery.missing, ['500 g Waterleaf']);
    assert.equal(restored.pendingGrocery.confirmed, undefined);
    assert.equal(emptyChloeSession({ pendingGrocery: { ...pendingGrocery, recipeRevision: '' } }).pendingGrocery, null);
  });
});

describe('Unified turn revision',()=>{it('keeps the same scoped context and invalidates stale completions after an admitted turn',()=>{let x=emptyChloeSession({mealTask:{dish:'spaghetti',requestedServings:6}});x=beginChloeTurn(x,'text');const old=x.turnRevision;assert(chloeTurnMatches(x,old));x=beginChloeTurn(x,'voice');assert(!chloeTurnMatches(x,old));assert.equal(x.lastInputMode,'voice');x=emptyChloeSession(JSON.parse(JSON.stringify(x)));assert.equal(x.mealTask.requestedServings,6);assert.equal(x.turnRevision,old+1);});});

describe('Natural named timer actions',()=>{it('routes set, read, and cancel to exact independent timer names and bounded durations',()=>{assert.deepEqual(singleNamedTimerIntent('Set a rice timer for ten minutes.'),{kind:'start',label:'rice',seconds:600});assert.deepEqual(singleNamedTimerIntent('How much time is left on the rice timer?'),{kind:'read',label:'rice',seconds:0});assert.deepEqual(singleNamedTimerIntent('Cancel the pasta timer.'),{kind:'cancel',label:'pasta',seconds:0});assert.equal(singleNamedTimerIntent('Set a rice timer for zero minutes.'),null);});});

describe('Unnamed kitchen timers',()=>{it('treats the everyday phrasing as the Kitchen timer and asks for a missing time',()=>{
  assert.deepEqual(singleNamedTimerIntent('Set a timer for 10 minutes'),{kind:'start',label:'Kitchen',seconds:600});
  assert.deepEqual(singleNamedTimerIntent('set a 5 minute timer'),{kind:'start',label:'Kitchen',seconds:300});
  assert.deepEqual(singleNamedTimerIntent('Start a 30 second pasta timer'),{kind:'start',label:'pasta',seconds:30});
  assert.deepEqual(singleNamedTimerIntent('How much time is left?'),{kind:'read',label:'Kitchen',seconds:0});
  assert.deepEqual(singleNamedTimerIntent('Cancel the timer'),{kind:'cancel',label:'Kitchen',seconds:0});
  assert.deepEqual(singleNamedTimerIntent('Set a timer'),{kind:'ask',label:'Kitchen',seconds:0});
  assert.equal(singleNamedTimerIntent('Set a timer for 0 minutes'),null);
});});

describe('Stale recipe-linked basket guard',()=>{it('blocks contextual grocery updates during an unresolved revision, not independent groceries',()=>{const state=emptyChloeSession({mealTask:{natural:true,status:'reading',dish:'spaghetti'}});assert(pendingMealGroceryRequest('Make a grocery list for that',state));assert(!pendingMealGroceryRequest('Make a grocery list with two limes',state));assert(!pendingMealGroceryRequest('Make a grocery list for that',mergeChloeSession(state,{mealTask:{...state.mealTask,status:'ready'}})));});});
