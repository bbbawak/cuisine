import assert from 'node:assert/strict';
import { CHEF_PERSONA, GREETING, chefLine, isCasualHello, isSeriousTalk, isSocialConversation, isWalkThrough, mealForHour, seriousLine } from '../../shared/chef-voice.js';
import { interpretCookingRequest } from '../../shared/cooking-intent.js';

describe('AI Chef voice', () => {
  it('tells the model to be funny but not about safety, and never to guess nutrition', () => {
    assert.match(CHEF_PERSONA, /humour/i);
    assert.match(CHEF_PERSONA, /safety/i);
    assert.match(CHEF_PERSONA, /jokes/i);
    assert.match(CHEF_PERSONA, /Do not estimate calories/i);
    assert.match(CHEF_PERSONA, /Where do I start/i);
  });

  it('counts the dishes it found and names the search', () => {
    for (const asked of ['jollof', 'pepper soup with goat', 'dinner in 20 minutes']) {
      for (const total of [1, 2, 40]) {
        const line = chefLine('found', { asked, total });
        assert.ok(line.includes(`“${asked}”`), line);
        assert.ok(line.includes(String(total)), line);
        assert.doesNotMatch(line, /undefined|\$\{|NaN/);
      }
    }
    assert.match(chefLine('found', { asked: 'x', total: 1 }), /1 (dish|match|recipe)\b/);
  });

  it('says plainly when nothing is written, and does not claim to have a recipe', () => {
    for (const asked of ['a', 'blue soup', 'moon cheese stew']) {
      const line = chefLine('none', { asked });
      assert.ok(line.includes(asked));
      assert.doesNotMatch(line, /here is the recipe|i found/i);
    }
  });

  it('gives the same line for the same words and offers more than one line across words', () => {
    assert.equal(chefLine('found', { asked: 'rice', total: 3 }), chefLine('found', { asked: 'rice', total: 3 }));
    const seen = new Set(Array.from({ length: 40 }, (_, i) => chefLine('none', { asked: `dish ${i}` }).replace(/dish \d+/, '')));
    assert.ok(seen.size >= 3, `${seen.size} different lines`);
  });

  it('has a line for every state and never leaves a placeholder in one', () => {
    for (const kind of ['found', 'none', 'refused', 'sign-in', 'trouble', 'listening', 'greeting', 'suggest', 'hello']) {
      const line = chefLine(kind, { asked: 'rice', total: 4, meal: 'dinner' });
      assert.ok(line.length > 20, kind);
      assert.doesNotMatch(line, /undefined|\$\{|NaN|\[object/);
    }
    assert.match(GREETING, /on fire/);
    assert.match(chefLine('suggest', { asked: 'what should I cook', total: 4, meal: 'dinner' }), /dinner/i);
    assert.equal(mealForHour(8), 'breakfast');
    assert.equal(mealForHour(12), 'lunch');
    assert.equal(mealForHour(19), 'dinner');
  });

  it('hears walk-me-through as cooking the dish already in play, not a new search', () => {
    for (const text of ['Walk me through the steps', 'walk me through', 'start cooking', "let's cook", 'guide me through it', 'show me the steps', 'cook this']) {
      assert.equal(isWalkThrough(text), true, text);
    }
    for (const text of ['corn chaff', 'what should I cook', 'walk to the market', 'how long for chicken']) {
      assert.equal(isWalkThrough(text), false, text);
    }
  });

  it('treats hey and hi as hellos, not dish names', () => {
    for (const text of ['hey', 'Hey!', 'hi', 'hello', 'yo', 'good morning', "what's up", 'hi chef', 'Hey Chlo', 'Hey Chloe', 'Hey, hey, hey, Chloe.', 'Chlo', 'Chloe']) {
      assert.equal(isCasualHello(text), true, text);
    }
    for (const text of ['hey jollof', 'hiya soup', 'hello kitty cake', 'pepper soup', 'what should I cook']) {
      assert.equal(isCasualHello(text), false, text);
    }
    assert.doesNotMatch(chefLine('hello', { asked: 'hey' }), /No recipe called|“hey” yet/i);
  });

  it('does not treat “Hey how are you doing” as a recipe search', () => {
    for (const text of ['Hey, how are you doing?', 'Hey how are you doing', 'how are you', "I'm so tired today"]) {
      assert.equal(isSocialConversation(text), true, text);
      assert.equal(interpretCookingRequest(text).intent, 'social', text);
      assert.equal(interpretCookingRequest(text).dish, '', text);
    }
    assert.equal(isSocialConversation('hey jollof'), false);
    assert.equal(isSocialConversation('what should I cook'), false);
    const reply = chefLine('hello', { asked: 'Hey, how are you doing?' });
    assert.doesNotMatch(reply, /No exact recipe|closest matches|AI-assisted/i);
    assert.match(reply, /how.?s your day|talk food|inspiration|chatting|tonight|craving/i);
  });

  it('treats “Are you hungry?” as banter, never a meal shortlist or missing dish', () => {
    for (const text of ['ARE YOU HUNGRY', 'Are you hungry?', 'are you there?']) {
      assert.equal(isSocialConversation(text), true, text);
      assert.equal(interpretCookingRequest(text).intent, 'social', text);
      assert.equal(interpretCookingRequest(text).dish, '', text);
      assert.doesNotMatch(chefLine('hello', { asked: text }), /on the shelf|shortlist|AI-assisted|Open one/i);
    }
    assert.equal(interpretCookingRequest("I'm hungry").intent, 'suggest');
  });

  it('treats Done / thanks as chat, not a recipe titled Done', () => {
    for (const text of ['Done', 'done', 'thanks', 'ok', 'got it']) {
      assert.equal(isSocialConversation(text), true, text);
      assert.equal(interpretCookingRequest(text).intent, 'social', text);
      assert.equal(interpretCookingRequest(text).dish, '', text);
    }
    assert.doesNotMatch(chefLine('hello', { asked: 'Done' }), /on the shelf|AI-assisted|No exact recipe/i);
  });

  it('recognises a safety question and answers it without a joke', () => {
    for (const text of ['my pan is on fire', 'I burned my hand', 'is raw chicken ok', 'I am allergic to peanuts', 'the milk smells off', 'my kid is choking']) {
      assert.equal(isSeriousTalk(text), true, text);
    }
    for (const text of ['my rice is mushy', 'jollof rice', 'how long to boil an egg', 'what goes with fish']) {
      assert.equal(isSeriousTalk(text), false, text);
    }
    const fire = seriousLine('my pan is on fire');
    assert.match(fire, /cover the pan with a lid/);
    assert.match(fire, /never use water/);
    assert.match(fire, /emergency services/);
    assert.doesNotMatch(seriousLine('is raw chicken ok'), /joke|haha|lol/i);
  });
});
