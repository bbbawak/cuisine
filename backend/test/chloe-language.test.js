import assert from 'node:assert/strict';
import { languageAsk, languageNotice, soundsForeign } from '../../shared/chloe-language.js';
import { transcriptionUpdate } from '../../shared/chloe-transcription.js';
import { interpretChefChatTurn } from '../../shared/chef-turn.js';
import { conciergeAsk } from '../../shared/chloe-concierge.js';

describe('Chloe keeps one language', () => {
  it('never changes language for a dish, a negation or a remark', () => {
    for (const said of ['Switch to French toast.', 'Can we switch to French onion soup?', 'Continue to French fries', 'We speak French at home.',
      'What is a French omelette?', 'Switch to Haitian Creole chicken', 'Do you speak French?', 'Switch to English muffins', 'Add English cucumber to my list',
      'What should I cook tonight?', 'Make me poulet à la crème', 'Change it to Spanish rice']) {
      assert.equal(languageAsk(said), null, said);
      const turn = interpretChefChatTurn(said);
      assert.ok(!turn?.constraints?.replyLanguage, said);
      assert.notEqual(conciergeAsk(said)?.action, 'language', said);
    }
  });
  it('changes only when plainly asked', () => {
    for (const said of ['Continue in French.', 'Can you speak French please?', 'Okay Chloe, switch to French', 'That’s good. Answer in French.']) assert.equal(languageAsk(said), 'fr', said);
    for (const said of ['Can we switch to Haitian Creole? Kisa m ka fè', 'Ann pale kreyòl.', 'Speak Haitian Creole', 'Ki premye etap la?']) assert.equal(languageAsk(said), 'ht', said);
  });
  it('comes back to English however the cook says it', () => {
    for (const said of ['Speak English.', 'English please', 'Chloe, talk to me in English', 'Switch back to English', 'Say it in English', 'Please only speak English',
      'Stop speaking Spanish', 'Don’t talk in French', 'Why do you keep changing languages?', 'You keep switching language', 'I don’t understand French', 'Stay in English', 'Only English please',
      'Speak French. No, speak English.']) assert.equal(languageAsk(said), 'en', said);
  });
  it('tells an open session to go back to English', () => {
    assert.equal(transcriptionUpdate({ language: 'en', relock: true }).session.audio.input.transcription.language, 'en');
    assert.match(languageNotice('en').item.content[0].text, /only in American English/);
  });
  it('notices a reply in another language, and leaves dish names alone', () => {
    for (const line of ['Claro, puedes hacer una tortilla con las papas que tienes', 'Bien sûr, vous pouvez faire une soupe avec votre poulet', 'Wi, ou ka fè diri ak pwa pou nou yo', 'これは とても おいしい です']) assert.equal(soundsForeign(line), true, line);
    for (const line of ['Arroz con pollo takes about forty minutes.', 'Try poulet à la crème, crème brûlée or pain au chocolat.', 'Pasta e fagioli, cacio e pepe, or spaghetti alla carbonara.',
      'Diri kole ak pwa is Haitian rice and beans. Want the recipe?', 'Tacos al pastor, mole de olla, or pan con tomate con jamón', 'Yep, I can hear you.', 'Chop the onion, then heat the oil.']) assert.equal(soundsForeign(line), false, line);
  });
});
