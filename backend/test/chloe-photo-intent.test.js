import assert from 'node:assert/strict';
import { canSendChloePhoto, chloePhotoSubject, isHotOilPhoto } from '../../shared/chloe-photo-intent.js';
import { admitChloeAudio } from '../../shared/chloe-voice-gate.js';
import { boundChloePhotoReply } from '../chef-photo.js';

describe('Chloe’s photo check', () => {
  it('offers a still photo for the reported oil check and leaves ordinary questions in chat', () => {
    const message = 'can yiou check it out fir me';
    assert.equal(chloePhotoSubject(message, 'Heat the palm oil. Watch for shimmer.'), 'the oil in your pan');
    assert.equal(admitChloeAudio(message, { active: true }), true);
    assert.equal(chloePhotoSubject('How do I know if the oil is hot enough?', 'Palm oil'), '');
    assert.equal(isHotOilPhoto('the oil in your pan'), true);
  });

  it('requires both explicit adult confirmation and permission to send', () => {
    assert.equal(canSendChloePhoto({ adultConfirmed: true, consent: true }), true);
    assert.equal(canSendChloePhoto({ adultConfirmed: true }), false);
    assert.equal(canSendChloePhoto({ consent: true }), false);
    assert.equal(canSendChloePhoto({ adultConfirmed: 'true', consent: true }), false);
  });

  it('keeps observable details and drops unsafe confidence from the model', () => {
    const result = boundChloePhotoReply({
      observation: 'The surface looks glossy. The oil is hot enough. It measures 350 degrees.',
      reply: 'Add the onions now.',
    }, true);
    assert.equal(result.observation, 'The surface looks glossy.');
    assert.match(result.reply, /can’t tell how hot/);
    assert.match(result.reply, /If you see smoke, turn off the heat/);
    assert.doesNotMatch(result.reply, /350|add the onions/i);
  });
});
