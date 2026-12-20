import assert from 'node:assert/strict';
import { interpretChefChatTurn } from '../../shared/chef-turn.js';
import { careInstruction } from '../../shared/chloe-care.js';
import { resolveChloeLocalReply } from '../agent.js';
import { needsTrustedStage1Lookup } from '../../shared/chloe-voice-stage1.js';

describe('Chloe life care', () => {
  it('treats a worn-out evening as one easy meal, not a lecture', () => {
    const turn = interpretChefChatTurn("I've had a terrible day. I'm too tired to cook.");
    assert.equal(turn.kind, 'decide');
    assert.equal(turn.mode, 'surprise');
    assert.equal(turn.constraints.care, 'ease');
    assert.ok(turn.constraints.minutes <= 20);
    assert.match(careInstruction(turn), /do not invent a price/i);
    assert.equal(needsTrustedStage1Lookup(turn.original), true);
  });

  it('keeps a microwave-and-spinach night on the existing plan', () => {
    const first = interpretChefChatTurn("I'm exhausted, I can't go to the store, and I only have a microwave tonight. Use up my spinach.");
    assert.equal(first.mode, 'surprise');
    assert.ok((first.constraints.gearRequired || []).includes('microwave'));
    assert.notEqual(first.constraints.care, 'ease');
  });

  it('does not invent a grocery total for a tight budget', () => {
    const turn = interpretChefChatTurn('I only have $15 until Friday.');
    assert.equal(turn.constraints.care, 'budget');
    assert.equal(turn.constraints.budget, 15);
    assert.match(careInstruction(turn), /does not store prices/i);
    assert.doesNotMatch(careInstruction(turn), /\$11/);
  });

  it('asks which Cameroon dish before opening a recipe', () => {
    const reply = resolveChloeLocalReply('I miss the food my mother used to make in Cameroon.');
    assert.match(reply.reply, /Ndole/);
    assert.match(reply.reply, /Eru/);
    assert.match(reply.reply, /Koki/);
    assert.equal(reply.recipes.length, 0);
    assert.equal(reply.chefTurn.mode, 'home');
  });

  it('recovers a ruined dinner without starting a new search', () => {
    const turn = interpretChefChatTurn('I ruined dinner.');
    assert.equal(turn.kind, 'troubleshoot');
  });

  it('answers “Are you hungry?” as banter, not a recipe search', () => {
    const reply = resolveChloeLocalReply('Are you hungry?');
    assert.match(reply.reply, /hungry|snack|craving|chatting/i);
    assert.equal(reply.recipes.length, 0);
    assert.equal(reply.chefTurn.kind, 'chat');
    const hello = resolveChloeLocalReply('Can you hear me?', { spoken: true });
    assert.match(hello.reply, /can hear you/i);
    assert.equal(hello.recipes.length, 0);
  });

  it('teaches a first chicken cook from the recipe, one step at a time', () => {
    const turn = interpretChefChatTurn("I've never cooked chicken before.");
    assert.equal(turn.kind, 'recipe');
    assert.equal(turn.dish, 'chicken');
    assert.equal(turn.constraints.care, 'beginner');
  });
});
