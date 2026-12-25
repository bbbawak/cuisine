import assert from 'node:assert/strict';
import {
  DECIDE_ACTIONS,
  DECIDE_PROMPT,
  interpretChefChatTurn,
  isDraftAsk,
  isPantryAsk,
  isSurpriseAsk,
  priorChefChat,
} from '../../shared/chef-turn.js';
import { activeMinutes, isHeavyLift, rankChloePicks } from '../../shared/chloe-recommend.js';
import { chefLine, isMicCheck, isSocialConversation, micCheckLine } from '../../shared/chef-voice.js';
import { voiceTurnRoute } from '../../shared/chloe-voice-stage1.js';
import { interpretCookingRequest } from '../../shared/cooking-intent.js';

describe('Chef chat turn routing', () => {
  it('recognizes natural interruptions and returns without confusing cooking or safety questions', () => {
    for (const text of ["Chloe, hold on. Someone's calling.", 'Hold on a minute', 'Pause for a moment', 'Wait please', 'Please pause', "Wait, I'm getting a call", "Hold on, someone’s calling.", "Pause, let me answer the door."]) {
      assert.equal(interpretChefChatTurn(text).kind, 'pause', text);
      assert.equal(voiceTurnRoute(text).route, 'local', text);
    }
    for (const text of ['Okay, where were we?', 'I am back', "I'm back", "I’m back.", 'Okay, continue', 'Pick up where we left off']) {
      assert.equal(interpretChefChatTurn(text).kind, 'continue', text);
      assert.equal(voiceTurnRoute(text).route, 'local', text);
    }
    for (const text of ['Hold on, the oil is on fire', 'Wait, how long do I cook the potatoes?', 'Please pause the timer for two minutes']) {
      assert.notEqual(interpretChefChatTurn(text).kind, 'pause', text);
    }
  });
  it('keeps a host’s budget, guest count and time separate from ingredients', () => {
    const turn = interpretChefChatTurn("Chloe, I have $70, four friends coming over, and I don't want to spend more than an hour cooking. Figure out dinner for us.");
    assert.equal(turn.kind, 'decide');
    assert.equal(turn.constraints.guests, 5);
    assert.equal(turn.constraints.minutes, 60);
    assert.equal(turn.constraints.budget, 70);
    assert.deepEqual(turn.constraints.required, []);
  });

  it('keeps sugar, coffee, and creamer talk in the kitchen', () => {
    const spoken = 'A lot of diseases are caused by sugar. I had some mushroom coffee today and almost added creamer. Donuts are one of the worst things you can eat.';
    const turn = interpretChefChatTurn(spoken);
    assert.notEqual(turn.mode, 'off_topic');
    const follow = interpretChefChatTurn('The flavored ones are super unhealthy and I had no idea.', { previous: turn });
    assert.notEqual(follow.mode, 'off_topic');
  });

  it('treats Hey Chlo as a greeting, never a dish called Chlo', () => {
    for (const text of ['Hey Chlo', 'Hey Chloe', 'Chlo', 'Chloe']) {
      const turn = interpretChefChatTurn(text);
      assert.equal(turn.kind, 'chat', text);
      assert.notEqual(turn.kind, 'recipe', text);
      assert.equal(turn.dish, undefined, text);
      assert.equal(interpretCookingRequest(text).intent, 'social', text);
      assert.equal(interpretCookingRequest(text).dish, '', text);
    }
    const line = chefLine('hello', { asked: 'Hey Chlo' });
    assert.doesNotMatch(line, /skillet|kitchen-tested|Chlo card/i);
  });

  it('routes Are you hungry? to chat with zero catalog intent', () => {
    const turn = interpretChefChatTurn('Are you hungry?');
    assert.equal(turn.kind, 'chat');
    assert.equal(isSocialConversation('Are you hungry?'), true);
    assert.notEqual(turn.kind, 'decide');
    assert.notEqual(turn.kind, 'recipe');
  });

  it('routes mic checks as chat — never a dish search', () => {
    assert.equal(isMicCheck('Hey Chloe can you hear me'), true);
    assert.equal(isSocialConversation('Hey Chloe can you hear me'), true);
    const mic = interpretChefChatTurn('Hey Chloe can you hear me');
    assert.equal(mic.kind, 'chat');
    assert.equal(mic.mode, 'mic_check');
    assert.notEqual(mic.kind, 'recipe');
    assert.match(micCheckLine({ spoken: true }), /can hear you/i);
    assert.match(micCheckLine({ spoken: false }), /got your message/i);
    assert.equal(interpretChefChatTurn('Are you getting my audio?').mode, 'mic_check');

    const hear = interpretChefChatTurn('Let me know what I can hear');
    assert.equal(hear.kind, 'chat');
    assert.equal(hear.mode, 'mic_check');
    assert.notEqual(hear.kind, 'recipe');

    const combo = interpretChefChatTurn('Can you hear me? How do I make Eru?');
    assert.equal(combo.micAck, true);
    assert.equal(combo.kind, 'recipe');
    assert.match(String(combo.dish || ''), /eru/i);
  });

  it('gives concrete meal ideas for broad eat asks — no preference bounce', () => {
    const turn = interpretChefChatTurn('What do you think I can eat');
    assert.equal(turn.kind, 'decide');
    assert.equal(turn.mode, 'ideas');
    assert.ok(Array.isArray(turn.ideas) && turn.ideas.length >= 2);
    assert.ok(turn.pick);
    assert.equal(interpretChefChatTurn('What should I cook?').mode, 'ideas');
    assert.match(DECIDE_PROMPT, /sounds right|today/i);
    assert.ok(DECIDE_ACTIONS.some((item) => /quick/i.test(item.label)));
  });

  it('replays hear → hello → eat ideas → ambiguous hear without recipe lookups', () => {
    const t1 = interpretChefChatTurn('Hey Chloe can you hear me');
    assert.equal(t1.mode, 'mic_check');
    assert.notEqual(t1.kind, 'recipe');
    const t2 = interpretChefChatTurn('Hello');
    assert.equal(t2.kind, 'chat');
    assert.notEqual(t2.kind, 'recipe');
    const t3 = interpretChefChatTurn('What do you think I can eat');
    assert.equal(t3.mode, 'ideas');
    const t4 = interpretChefChatTurn('Let me know what I can hear', { previous: t3 });
    assert.equal(t4.mode, 'clarify_hear_or_eat');
    assert.notEqual(t4.kind, 'recipe');
    const second = interpretChefChatTurn('Show me the second one', { previous: t3 });
    assert.equal(second.kind, 'recipe');
    assert.match(String(second.dish || ''), /lentil/i);
  });

  it('treats Surprise me / You pick as a short decision', () => {
    assert.equal(isSurpriseAsk('Surprise me'), true);
    assert.equal(interpretChefChatTurn('You pick').kind, 'decide');
    assert.equal(interpretChefChatTurn('You pick').mode, 'surprise');
  });

  it('routes Use my pantry to pantry, and keeps Search dish lookup separate', () => {
    assert.equal(isPantryAsk('Use my pantry'), true);
    assert.equal(interpretChefChatTurn('Use my pantry').kind, 'pantry');
    assert.equal(interpretCookingRequest('Use my pantry').intent, 'pantry');
    // Explore dish search still finds a named dish.
    assert.equal(interpretCookingRequest('pepper soup').intent, 'find_or_create_recipe');
    assert.match(interpretCookingRequest('pepper soup').dish, /pepper soup/i);
  });

  it('revises with Something quicker while keeping Cameroonian + quick context', () => {
    const first = interpretChefChatTurn('Something Cameroonian and quick');
    assert.ok(['decide', 'narrow', 'recipe'].includes(first.kind));
    const prior = {
      kind: 'decide',
      mode: 'surprise',
      constraints: { country: 'CM', countryName: 'Cameroon', minutes: 30, mood: 'quick', meal: 'dinner', excluded: [] },
    };
    const next = interpretChefChatTurn('Something quicker', { previous: prior });
    assert.equal(next.kind, 'narrow');
    assert.equal(next.constraints.country, 'CM');
    assert.ok(next.constraints.minutes <= 30);
  });

  it('keeps Cameroonian + quick when the cook says No fish', () => {
    const prior = {
      kind: 'decide',
      mode: 'surprise',
      constraints: { country: 'CM', countryName: 'Cameroon', minutes: 30, mood: 'quick', meal: 'dinner', excluded: [] },
    };
    const next = interpretChefChatTurn('No fish', { previous: prior });
    assert.equal(next.kind, 'narrow');
    assert.equal(next.constraints.country, 'CM');
    assert.ok(next.constraints.excluded.map((x) => x.toLowerCase()).includes('fish'));
  });

  it('routes How do I make Eru? to a clean dish name', () => {
    const turn = interpretChefChatTurn('How do I make Eru?');
    assert.equal(turn.kind, 'recipe');
    assert.equal(turn.dish, 'Eru');
    assert.equal(interpretCookingRequest('How do I make Eru?').dish, 'Eru');
  });

  it('routes write-a-recipe asks to draft', () => {
    assert.equal(isDraftAsk('Can you write a Pizza Fries recipe?'), true);
    const turn = interpretChefChatTurn('Can you write a Pizza Fries recipe?');
    assert.equal(turn.kind, 'draft');
    assert.match(turn.dish, /pizza fries/i);
    assert.equal(interpretCookingRequest('Can you write a Pizza Fries recipe?').intent, 'draft');
  });

  it('remembers prior decide state from a thread', () => {
    const prior = priorChefChat([
      { role: 'user', text: 'What should I cook?' },
      { role: 'chef', answer: { suggest: true, meal: 'dinner', chefTurn: { kind: 'decide', mode: 'ask', constraints: { meal: 'dinner' } } } },
    ]);
    assert.equal(prior.kind, 'decide');
    assert.equal(prior.constraints.meal, 'dinner');
  });

  it('routes Chloe-named social and session control without dish lookup', () => {
    assert.equal(interpretChefChatTurn('Hey Chloe, how are you?').kind, 'chat');
    assert.equal(isSocialConversation('Hey Chloe, how are you?'), true);
    assert.equal(interpretChefChatTurn('Chloe, pause.').kind, 'pause');
    assert.equal(interpretChefChatTurn('Chloe, continue.').kind, 'continue');
  });

  it('plans from named foods and narrows vegetarian / no oven / servings', () => {
    const foods = interpretChefChatTurn('I have chicken, tomatoes, and rice.');
    assert.equal(foods.kind, 'decide');
    assert.equal(foods.mode, 'surprise');
    assert.ok((foods.constraints.required || []).some((item) => /chicken/i.test(item)));
    const prior = { kind: 'decide', mode: 'surprise', constraints: { meal: 'dinner', required: ['chicken', 'rice'] } };
    assert.equal(interpretChefChatTurn('Actually, make it vegetarian.', { previous: prior }).kind, 'narrow');
    assert.equal(interpretChefChatTurn("I don't have an oven.", { previous: prior }).kind, 'narrow');
    assert.equal(interpretChefChatTurn('Make that recipe for six people.', { previous: prior }).kind, 'narrow');
  });

  it('treats tired+easy and African not spicy as cooking, not small talk', () => {
    const easy = interpretChefChatTurn("I'm tired and want something easy.");
    assert.equal(easy.kind, 'decide');
    assert.equal(easy.mode, 'surprise');
    const african = interpretChefChatTurn('I want something African but not spicy.');
    assert.ok(['decide', 'narrow'].includes(african.kind));
  });

  it('plans tomorrow and guests without inventing recipe titles', () => {
    const tomorrow = interpretChefChatTurn('What do you think I can cook tomorrow');
    assert.equal(tomorrow.kind, 'decide');
    assert.notEqual(tomorrow.kind, 'recipe');
    const guests = interpretChefChatTurn("I'm having friends over tomorrow.");
    assert.equal(guests.kind, 'decide');
    assert.equal(guests.mode, 'ask_guests');
    const six = interpretChefChatTurn('Six, and they love African food', {
      previous: { kind: 'decide', mode: 'ask_guests', constraints: { occasion: 'guests', meal: 'dinner' } },
    });
    assert.equal(six.kind, 'decide');
    assert.equal(six.mode, 'surprise');
    assert.equal(six.constraints.guests, 6);
  });

  it('routes pantry readiness and account asks away from recipe search', () => {
    assert.equal(interpretChefChatTurn('Do you think I have everything to cook that soup').kind, 'pantry_check');
    const account = interpretChefChatTurn('Hey Chloe how many friends do I have in cuisine in my community and can you send a message to Jacinta');
    assert.equal(account.kind, 'account');
    assert.ok((account.intents || []).some((item) => item.action === 'friends_count'));
    assert.ok((account.intents || []).some((item) => item.action === 'message' && /jacinta/i.test(item.name || '')));
    const sendName = interpretChefChatTurn('How many friends do I have in Cuisine, and can you send Jacinta a message?');
    assert.equal(sendName.kind, 'account');
    assert.ok((sendName.intents || []).some((item) => item.action === 'message' && /jacinta/i.test(item.name || '')));
    // “Tell me a dish…” and her own community TTS must never open account/community.
    assert.notEqual(interpretChefChatTurn('Tell me a dish you want to cook').kind, 'account');
    assert.notEqual(interpretChefChatTurn('Community actions need a signed-in account. I won’t invent friends or pretend a message was sent.').kind, 'account');
    assert.equal(interpretChefChatTurn('Just surprise me').kind, 'decide');
    assert.equal(interpretChefChatTurn('Just surprise me').mode, 'surprise');
    const access = interpretChefChatTurn('Do you have access to my pantry');
    assert.equal(access.kind, 'pantry');
    assert.equal(access.mode, 'access');
    assert.equal(interpretChefChatTurn('Can you see my fridge?').kind, 'pantry');
  });

  it('talks through butternut squash soup instead of opening a recipe', () => {
    const asked = interpretChefChatTurn('help me make butternut squash soup');
    assert.equal(asked.kind, 'cook_talk');
    assert.match(String(asked.dish || ''), /butternut squash soup/i);
    const heard = interpretChefChatTurn('can you help me make butenu squash soup');
    assert.equal(heard.kind, 'cook_talk');
    assert.match(String(heard.dish || ''), /butternut squash soup/i);
    assert.equal(interpretChefChatTurn('How do I make Eru?').kind, 'recipe');
    assert.equal(interpretChefChatTurn('I want an Italian soup').kind, 'recommend_category');
    const italian = interpretChefChatTurn('I want an Italian soup');
    const secondSoup = interpretChefChatTurn('Open the second one', { previous: italian });
    assert.equal(secondSoup.kind, 'recipe');
    assert.match(String(secondSoup.dish || ''), /minestrone/i);
  });

  it('recommends Italian soup ideas without treating the ask as community', () => {
    const turn = interpretChefChatTurn('I want an Italian soup');
    assert.equal(turn.kind, 'recommend_category');
    assert.equal(turn.mode, 'category');
    assert.match(String(turn.pick || ''), /pasta e fagioli/i);
    assert.ok((turn.ideas || []).some((name) => /minestrone/i.test(name)));
    const glued = interpretChefChatTurn('I want to eat some Italian soup');
    assert.equal(glued.kind, 'recommend_category');
  });

  it('ranks tired picks by active effort and drops holiday roasts', () => {
    const pool = [
      { id: 'hol-beef-tenderloin', title: 'Beef Tenderloin', minutes: 70, prepMinutes: 15, cookMinutes: 45, servings: 6, difficulty: 'Medium', tags: [], steps: ['a', 'b', 'c'], ingredients: [{ name: 'Beef' }] },
      { id: 'egg-fried-rice', title: 'Egg Fried Rice', minutes: 20, prepMinutes: 5, cookMinutes: 15, servings: 2, difficulty: 'Easy', tags: ['quick'], steps: ['a', 'b'], ingredients: [{ name: 'Rice' }, { name: 'Eggs' }] },
    ];
    assert.equal(isHeavyLift(pool[0]), true);
    assert.ok(activeMinutes(pool[0]) > 45);
    const ranked = rankChloePicks(pool, { maxActive: 25, tired: true, guests: 1, excludeIds: [] });
    assert.equal(ranked.length, 1);
    assert.equal(ranked[0].id, 'egg-fried-rice');
    assert.equal(rankChloePicks(pool, { maxActive: 25, tired: true, excludeIds: ['egg-fried-rice'] }).length, 0);
  });

  it('treats tired solo cooks as quick, and walk-through after a shortlist as guide', () => {
    const ask = { kind: 'decide', mode: 'ask_guests', constraints: { meal: 'dinner' } };
    const tired = interpretChefChatTurn('just for me and i am so tire', { previous: ask });
    assert.equal(tired.kind, 'decide');
    assert.equal(tired.mode, 'surprise');
    assert.equal(tired.constraints.guests, 1);
    assert.equal(tired.constraints.mood, 'quick');
    assert.ok(tired.constraints.minutes && tired.constraints.minutes <= 35);
    const shortlist = { kind: 'decide', mode: 'surprise', constraints: tired.constraints };
    assert.equal(interpretChefChatTurn('where do i start', { previous: shortlist }).kind, 'guide');
    assert.equal(interpretChefChatTurn('ehere do i start', { previous: shortlist }).kind, 'guide');
    assert.equal(interpretChefChatTurn('Walk through Beef Tenderloin', { previous: shortlist }).kind, 'guide');
  });
});

