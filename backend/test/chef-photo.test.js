import assert from 'node:assert/strict';
import { askAboutPhoto, checkPhoto, PHOTO_SYSTEM, scrubPhotoAnswer } from '../chef-photo.js';

const photo = (bytes = 9000) => `data:image/jpeg;base64,${Buffer.alloc(bytes, 1).toString('base64')}`;
const client = (text, seen = []) => ({ chat: { completions: { create: async (request) => { seen.push(request); return { choices: [{ message: { content: text } }] }; } } } });

describe('photo help', () => {
  it('accepts only a real, reasonably sized image', () => {
    assert.equal(checkPhoto(photo()).ok, true);
    assert.equal(checkPhoto('data:text/html;base64,AAAA').ok, false);
    assert.equal(checkPhoto('data:image/svg+xml;base64,AAAA').ok, false);
    assert.equal(checkPhoto(photo(100)).ok, false);
    assert.equal(checkPhoto(`data:image/png;base64,${'A'.repeat(5600000)}`).ok, false);
    assert.equal(checkPhoto(undefined).ok, false);
  });
  it('removes any sentence that judges doneness or safety from a picture', () => {
    const { answer, removed } = scrubPhotoAnswer('The onions are golden at the edges. The chicken looks cooked through. It is safe to eat. The sauce has small bubbles. The rice appears perfectly done.');
    assert.equal(removed, 3);
    assert.equal(answer, 'The onions are golden at the edges. The sauce has small bubbles.');
    assert.equal(scrubPhotoAnswer('The surface is brown and the liquid has reduced by half.').removed, 0);
  });
  it('tells the model never to call food done and returns the thermometer note every time', async () => {
    const seen = [];
    const out = await askAboutPhoto({ client: client('The chicken looks cooked through. The skin is pale and glossy.', seen), model: 'm', image: photo(), question: 'Is it done?', step: 'Roast for 40 minutes.', title: 'Roast chicken' });
    assert.match(PHOTO_SYSTEM, /Never say that food is done/);
    assert.equal(seen[0].messages[0].content, PHOTO_SYSTEM);
    assert.match(seen[0].messages[1].content[0].text, /Roast chicken/);
    assert.equal(seen[0].messages[1].content[1].image_url.detail, 'low');
    assert.equal(out.answer, 'The skin is pale and glossy.');
    assert.equal(out.removedJudgments, 1);
    assert.equal(out.stored, false);
    assert.match(out.notes.join(' '), /not a check that the food is done or safe/);
    assert.match(out.notes.join(' '), /food thermometer/);
  });
  it('says so when the model gives nothing usable, instead of inventing an answer', async () => {
    const out = await askAboutPhoto({ client: client('It is fully cooked and safe to eat.'), model: 'm', image: photo() });
    assert.match(out.answer, /cannot tell much/);
    assert.equal(out.removedJudgments, 1);
  });
});
