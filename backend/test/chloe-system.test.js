import assert from 'node:assert/strict';
import { CHEF_PERSONA } from '../../shared/chef-voice.js';
import { CHLOE_SYSTEM, formatChloeKitchenContext } from '../../shared/chloe-system.js';
import { pantryHas, purchaseClue, rankChloePicks, TIRED_FALLBACKS } from '../../shared/chloe-recommend.js';
import { interpretChefChatTurn } from '../../shared/chef-turn.js';

describe('Chloe system and kitchen context', () => {
  it('exports the memory-aware Chloe system as the chef persona', () => {
    assert.equal(CHEF_PERSONA, CHLOE_SYSTEM);
    assert.match(CHLOE_SYSTEM, /purchase last week/i);
    assert.match(CHLOE_SYSTEM, /Surprise me/i);
    assert.match(CHLOE_SYSTEM, /Where do I start/i);
    assert.match(CHLOE_SYSTEM, /Do not estimate calories/i);
    assert.match(CHLOE_SYSTEM, /THIS REPLY · HANDS-FREE|HEARD/i);
    assert.match(CHLOE_SYSTEM, /Yep, I (?:got your message|can hear you)/i);
    assert.match(CHLOE_SYSTEM, /MEAL DECISION|HOW YOU HELP IN HANDS-FREE/i);
  });

  it('formats pantry vs purchase clues without inventing stock', () => {
    const text = formatChloeKitchenContext({
      pantry: [
        { name: 'Black beans', amount: '1', unit: 'can' },
        { name: 'Tortillas', amount: '', unit: '', purchased: '2026-11-10', uncertain: true },
      ],
      life: { allergies: ['peanut'], diets: ['vegetarian'] },
      session: { suggestedIds: ['hol-beef-tenderloin'], mood: 'quick', guests: 1, minutes: 20 },
    });
    assert.match(text, /Confirmed pantry/);
    assert.match(text, /Black beans/);
    assert.match(text, /purchase clues/i);
    assert.match(text, /Tortillas/);
    assert.doesNotMatch(text.split('Recent purchase clues')[0], /Tortillas/);
    assert.equal(pantryHas([{name: 'Tortillas', purchased: '2026-11-10', uncertain: true}], 'tortilla'), false);
    assert.match(text, /Allergies/);
    assert.match(text, /Already suggested/);
    assert.match(text, /hol-beef-tenderloin/);
  });

  it('honors ingredient exclusions for fallback meals and rejects unknown timing under a deadline', () => {
    const candidate = { id: 'stew', title: 'Stew', minutes: 12, ingredients: [{name: 'groundnuts'}] };
    assert.deepEqual(rankChloePicks([candidate], { constraints: { excluded: ['peanuts'] } }), []);
    assert.deepEqual(rankChloePicks([{...candidate, minutes: undefined}], {maxActive: 20}), []);
    assert.deepEqual(rankChloePicks([candidate], {constraints: {excluded: ['mushrooms']}}), [candidate]);
  });

  it('supports the tired tortillas conversation shape in routing', () => {
    const ask = interpretChefChatTurn('What should I cook right now?');
    assert.equal(ask.mode, 'ideas');
    assert.ok(Array.isArray(ask.ideas) && ask.ideas.length >= 2);
    const tired = interpretChefChatTurn('Yeah, just for me and I’m so tire. No cheese though.', {
      previous: { kind: 'decide', mode: 'ideas', constraints: {}, ideas: ask.ideas, pick: ask.pick },
    });
    assert.ok(['decide', 'narrow'].includes(tired.kind));
    assert.ok(['surprise', 'revise'].includes(tired.mode) || tired.constraints.mood === 'quick');
    assert.equal(tired.constraints.guests, 1);
    assert.equal(tired.constraints.mood, 'quick');
    const shortlist = { kind: 'decide', mode: 'surprise', constraints: tired.constraints };
    const guide = interpretChefChatTurn('Ehere do I start?', { previous: shortlist });
    assert.equal(guide.kind, 'guide');
    assert.equal(interpretChefChatTurn('Surprise me', { previous: shortlist }).mode, 'surprise');
  });

  it('picks bean tacos over holiday roasts when tired', () => {
    const pantry = [{ name: 'Black beans', amount: '1', unit: 'can' }, { name: 'Tortillas', purchased: '2026-11-10' }];
    assert.equal(pantryHas(pantry, 'bean'), true);
    assert.ok(purchaseClue(pantry, 'tortilla'));
    const ranked = rankChloePicks(TIRED_FALLBACKS, { maxActive: 15, tired: true, guests: 1, excludeIds: [] });
    assert.ok(ranked[0]);
    assert.match(ranked[0].title, /bean|egg|hummus|toast|wrap|spinach|oats/i);
    assert.ok(!/tenderloin/i.test(ranked[0].title));
  });

  it('acceptance: microwave + no store + use-up spinach, then pivot without tortillas', () => {
    const first = interpretChefChatTurn(
      "I'm exhausted, I can't go to the store, and I only have a microwave tonight. Use up my spinach.",
    );
    assert.equal(first.kind, 'decide');
    assert.equal(first.mode, 'surprise');
    assert.ok((first.constraints.gearRequired || []).includes('microwave'));
    assert.ok((first.constraints.gearMissing || []).includes('stove'));
    assert.equal(first.constraints.noShop, true);
    assert.ok((first.constraints.required || []).some((food) => /spinach/i.test(food)));
    assert.equal(first.constraints.mood, 'quick');

    const pantry = [
      { name: 'Spinach', amount: '1', unit: 'bag' },
      { name: 'Tortillas', purchased: '2026-11-10', uncertain: true },
    ];
    assert.ok(purchaseClue(pantry, 'tortilla'));

    const afterNo = interpretChefChatTurn('No tortillas left', { previous: first });
    assert.equal(afterNo.kind, 'decide');
    assert.equal(afterNo.mode, 'surprise');
    assert.ok((afterNo.constraints.gearRequired || []).includes('microwave'));
    assert.ok((afterNo.constraints.required || []).some((food) => /spinach/i.test(food)));
    assert.ok((afterNo.constraints.excluded || []).some((food) => /tortilla/i.test(food)));

    const microwaveConstraints = {
      gearRequired: ['microwave'],
      gearMissing: ['stove', 'oven'],
      noShop: true,
      required: ['spinach'],
      mood: 'quick',
      minutes: 20,
    };
    const picks = rankChloePicks(TIRED_FALLBACKS, {
      maxActive: 15,
      tired: true,
      guests: 1,
      excludeIds: [],
      constraints: microwaveConstraints,
    });
    assert.ok(picks[0]);
    assert.match(picks[0].title, /microwave|spinach/i);
    const stoveStep = (steps) => /\b(?:skillet|saucepan|stovetop|over medium heat|on the stove)\b/i.test((steps || []).join(' '));
    assert.equal(stoveStep(picks[0].steps), false);
    assert.match(picks[0].steps[0], /microwave/i);

    const guide = interpretChefChatTurn('Where do I start?', {
      previous: { kind: 'decide', mode: 'surprise', constraints: { ...microwaveConstraints, excludedIds: [picks[0].id] } },
    });
    assert.equal(guide.kind, 'guide');

    const surprise = interpretChefChatTurn('Surprise me', {
      previous: { kind: 'decide', mode: 'surprise', constraints: { ...microwaveConstraints, excludedIds: [picks[0].id] } },
    });
    assert.equal(surprise.mode, 'surprise');
    assert.ok((surprise.constraints.gearRequired || []).includes('microwave'));
    const next = rankChloePicks(TIRED_FALLBACKS, {
      maxActive: 15,
      tired: true,
      guests: 1,
      excludeIds: [picks[0].id],
      constraints: microwaveConstraints,
    });
    assert.ok(next[0]);
    assert.notEqual(next[0].id, picks[0].id);
    assert.equal(stoveStep(next[0].steps), false);
    assert.match((next[0].steps || []).join(' '), /microwave/i);
  });

  it('routes cooking-gone-wrong to troubleshoot', () => {
    assert.equal(interpretChefChatTurn('This sauce is splitting.').kind, 'troubleshoot');
    assert.equal(interpretChefChatTurn('I added too much water').kind, 'troubleshoot');
    assert.equal(interpretChefChatTurn("I don't have a lid").kind, 'troubleshoot');
  });
});
