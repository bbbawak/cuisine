import assert from 'node:assert/strict';
import { planStudioEdit } from '../../shared/studio-instruction.js';

describe('Studio AI Edit instructions', () => {
  it('reads a target length in seconds, words, and minutes', () => {
    assert.equal(planStudioEdit('Make this 15 seconds').target, 15);
    assert.equal(planStudioEdit('Create a 30-second tutorial').target, 30);
    assert.equal(planStudioEdit('make a one-minute version').target, 60);
    assert.equal(planStudioEdit('fifteen seconds please').target, 15);
    assert.equal(planStudioEdit('Make this 15 seconds').cut, 'highlights');
  });
  it('maps the brief examples to concrete actions', () => {
    const full = planStudioEdit('Make this a 30-second cooking video with beautiful captions, ingredient highlights, and a final food reveal.');
    assert.equal(full.target, 30);
    assert.equal(full.cut, 'highlights');
    assert.equal(full.labels, true);
    assert.equal(full.captions, true);
    assert.equal(full.finalReveal, true);
    assert.equal(full.elegant, true);
    assert.equal(planStudioEdit('Add step numbers').stepNumbers, true);
    assert.equal(planStudioEdit('Use both voiceover and labels').voiceover, true);
    assert.equal(planStudioEdit('Use both voiceover and labels').labels, true);
    assert.equal(planStudioEdit('Remove the pauses').cut, 'pauses');
  });
  it('says what still needs the creator instead of pretending', () => {
    const plan = planStudioEdit('Add a voiceover and focus on the final dish');
    assert.equal(plan.manual.length, 2);
    assert.match(plan.summary, /parts need you/);
  });
  it('does not invent an edit for an unrelated request', () => {
    const plan = planStudioEdit('what is the weather');
    assert.equal(plan.understood, false);
    assert.equal(plan.cut, null);
    assert.match(plan.summary, /could not match/);
    assert.equal(planStudioEdit('').understood, false);
  });
  it('clamps silly lengths', () => {
    assert.equal(planStudioEdit('make this 1 second').target, 8);
    assert.equal(planStudioEdit('make this 999 seconds').target, 90);
    assert.match(planStudioEdit('make this 999 seconds').manual[0], /at most 90 seconds/);
  });
});
