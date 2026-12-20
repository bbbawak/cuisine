import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { admitChloeAudio } from '../../shared/chloe-voice-gate.js';
const dialogues = JSON.parse(readFileSync(new URL('./fixtures/chloe-blueprint-dialogues.json', import.meta.url)));

describe('Blueprint user turns after transcription in an active call', () => {
  it('keeps all blueprint scenarios, including the four proactive examples', () => {
    assert.equal(new Set(dialogues.map(row => row.section)).size, 18);
    assert.equal(new Set(dialogues.map(row => row.section + ':' + row.scenario)).size, 115);
    assert.equal(dialogues.filter(row => !row.turns.length).length, 4);
    assert.equal(dialogues.flatMap(row => row.turns).length, 127);
  });

  for (const { section, scenario, turns } of dialogues) {
    if (!turns.length) continue;
    it(section + '. ' + scenario, () => {
      for (const {user, previous} of turns) {
        assert.equal(admitChloeAudio(user, {active: true, spoken: previous || '', playbackRecent: false}), true, user);
      }
    });
  }
});

import { decodePantryRecords, clarifiedStockItem, stockAnswer, stockQuestion } from '../../shared/chloe-inventory.js';
import { chloePhotoSubject } from '../../shared/chloe-photo-intent.js';

describe('Blueprint kitchen lookups', () => {
  it('distinguishes an unlogged pantry from an unreadable pantry', () => {
    assert.deepEqual(decodePantryRecords(null), []);
    assert.deepEqual(decodePantryRecords('[]'), []);
    for (const broken of ['', 'broken', '{}', '[null]', '[{"amount":2}]']) {
      assert.throws(() => decodePantryRecords(broken));
    }
  });
  it('accepts the spoken ingredient after requesting clarification', () => {
    const prompt = 'Which ingredient should I check?';
    assert.equal(admitChloeAudio('Arborio rice', {active:true, spoken:prompt}), true);
    assert.equal(clarifiedStockItem('Arborio rice.', prompt), 'Arborio rice');
    assert.equal(clarifiedStockItem('open My Kitchen', prompt), '');
    assert.equal(clarifiedStockItem('Arborio rice', 'How many servings?'), '');
  });
  it('uses the recorded amount and location, without converting grocery plans into stock', () => {
    const food = stockQuestion('Do I have any rice?');
    assert.equal(food, 'rice');
    assert.equal(stockAnswer(food, [{name:'Jasmine rice',unit:'g',amount:'400',location:'pantry'}], 'stocked'), '400 g Jasmine rice in the pantry.');
    assert.match(stockAnswer(food, [], 'unavailable'), /couldn’t check/);
    assert.match(stockAnswer(food, [], 'unlogged'), /no current quantity/);
    assert.equal(stockQuestion('How much rice do I have left?'), 'rice');
    assert.equal(stockQuestion('Do I have any appointments?'), '');
    assert.equal(stockQuestion('How much is left?'), 'reference');
  });
  it('offers an image review for sauce consistency and product identity', () => {
    assert.equal(chloePhotoSubject('Does this sauce look right?'), 'the sauce');
    assert.equal(chloePhotoSubject('Is this coconut cream or coconut milk?'), 'the product label');
    assert.equal(chloePhotoSubject('Can I substitute coconut milk for cream?'), '');
  });
});

import { stockHistoryAnswer, stockHistoryQuestion } from '../../shared/chloe-inventory.js';
import { wantsStudioRecording } from '../../shared/studio-facts.js';

describe('Blueprint actions grounded in the cook’s records', () => {
  it('reads the matching stock change from last week even after an unrelated update', () => {
    const query = stockHistoryQuestion('What happened to last week’s shrimp?');
    const stock = [{name:'Rice', amount:'2', unit:'cups'}];
    const when = new Date(2026, 10, 23, 12);
    const log = [
      {at:'2026-11-23T10:00:00',label:'Reviewed rice',before:[]},
      {at:'2026-11-18T18:00:00',label:'Cooked shrimp rice bowls',before:[{name:'Shrimp',amount:'8',unit:'oz'}]},
    ];
    const answer = stockHistoryAnswer(query,log,stock,when);
    assert.match(answer, /Cooked shrimp rice bowls.*8 oz Shrimp.*After: none logged/);
    assert.match(stockHistoryAnswer(query,[],stock,when), /couldn’t find/);
    assert.match(stockHistoryAnswer(query,null,null,when), /couldn’t read/);
  });

  it('distinguishes an explicit Studio recording request from narration', () => {
    assert.equal(wantsStudioRecording('Start recording my recipe video.'), true);
    assert.equal(wantsStudioRecording('I want to learn how to record a cooking video.'), false);
    assert.equal(wantsStudioRecording('Do not record my cooking video.'), false);
  });
});
