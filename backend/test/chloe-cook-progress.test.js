import assert from 'node:assert/strict';
import { admitChloeAudio } from '../../shared/chloe-voice-gate.js';
import { confirmsSingleInstruction } from '../../shared/chloe-cook-progress.js';
import { advanceCookGuide } from '../../shared/cook-guide.js';

describe('spoken progress in a continuing cook', () => {
  const hear = (message, spoken) => admitChloeAudio(message,{active:true,spoken,playbackRecent:false});
  it('accepts the squash update and carries the completed action into the next turn', () => {
    const first = advanceCookGuide('Help me make butternut squash soup',null);
    const prior = {...first.turn, cook:{...first.turn.cook,step:'mash',servings:1,blender:false}};
    assert.ok(hear('I mashed it already.', 'Did you get a chance to mash the squash?'));
    const next = advanceCookGuide('I mashed it already.',prior);
    assert.equal(next.turn.cook.confirmedStep,'mash squash');
    assert.equal(next.turn.cook.step,'season');
    assert.equal(next.turn.cook.servings,1);
  });
  it('accepts a matching update for another dish', () => {
    assert.ok(hear('We just whisked the eggs.', 'Whisk the eggs.'));
    assert.ok(confirmsSingleInstruction('We just whisked the eggs.','Whisk the eggs.'));
  });
  it('keeps partial progress, negation, other ingredients and timing distinct', () => {
    for(const [reply,step] of [
      ['I mashed it already.','Mash the squash and stir in cream.'],
      ['I mashed the potatoes.','Mash the squash.'],
      ["I haven't mashed it yet.",'Mash the squash.'],
      ['I stirred it.','Stir for two minutes.'],
    ]) assert.equal(confirmsSingleInstruction(reply,step),false);
  });
});

describe('Chloe typed and spoken guided progress', () => {
  it('retains the confirmed action after a long quiet stretch and a restored session', async () => {
    const {confirmedGuideUpdate} = await import('../../shared/cook-guide.js');
    const initial = advanceCookGuide('Help me make butternut squash soup',null);
    const state = {...initial.turn,cook:{...initial.turn.cook,step:'mash',servings:1,
      lastStepSay:'Mash the soft squash with your potato masher.', updatedAt:Date.now()-12*60_000}};
    const restored=JSON.parse(JSON.stringify(state));
    assert.equal(confirmedGuideUpdate("I haven't mashed it yet.",restored),null);
    const result=confirmedGuideUpdate('I mashed it already.',restored);
    assert.equal(result.turn.cook.confirmedStep,'mash squash');
    assert.equal(result.turn.cook.servings,1);
    assert.match(result.say,/taste/i);
    assert.equal(confirmedGuideUpdate('I mashed it already.',result.turn),null);
  });
});

describe('Chloe missing pantry evidence', () => {
  it('keeps a failed inventory lookup out of shortage calculations', async () => {
    const {makeAgentTools}=await import('../agent.js');
    const tools=makeAgentTools({pantryUnavailable:true});
    assert.equal((await tools.find_pantry_recipes({})).pantry,'unavailable');
    const result=await tools.propose_grocery_additions({recipe_id:'soup',servings:1});
    assert.equal(result.pantry,'unavailable');
    assert.equal(result.action,undefined);
  });
});
