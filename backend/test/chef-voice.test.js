import assert from 'node:assert/strict';
import { CHEF_PERSONA, GREETING, chefLine, isSeriousTalk, seriousLine } from '../../shared/chef-voice.js';

describe('AI Chef voice', () => {
  it('tells the model to be funny but not about safety, and never to guess nutrition', () => {
    assert.match(CHEF_PERSONA, /humour/);
    assert.match(CHEF_PERSONA, /safety[^.]*drop the jokes/);
    assert.match(CHEF_PERSONA, /Do not estimate calories/);
    assert.match(CHEF_PERSONA, /next action with heat, time and how to tell it is done/);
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
    for (const kind of ['found', 'none', 'refused', 'sign-in', 'trouble', 'listening', 'greeting']) {
      const line = chefLine(kind, { asked: 'rice', total: 4 });
      assert.ok(line.length > 20, kind);
      assert.doesNotMatch(line, /undefined|\$\{|NaN|\[object/);
    }
    assert.match(GREETING, /on fire/);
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
