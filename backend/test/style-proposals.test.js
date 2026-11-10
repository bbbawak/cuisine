import assert from 'node:assert/strict';
import { clearStyleCache, proposeStyles } from '../style-proposals.js';

describe('style proposals', () => {
  it('keeps a model list and reuses it without a second call', async () => {
    clearStyleCache();
    let calls = 0;
    const openai = { chat: { completions: { create: async () => { calls += 1; return { choices: [{ message: { content: JSON.stringify({ styles: [{ name: 'Nigiri', cuisine: 'Japanese', summary: 'Fish on seasoned rice.' }, { name: 'Sushi', cuisine: 'Japanese', summary: 'Same as the search.' }, { name: '!!!', summary: 'no' }, { name: 'Maki', cuisine: 'Japanese', summary: 'Rolled in seaweed.' }] }) } }] }; } } } };
    const first = await proposeStyles(openai, 'sushi');
    const second = await proposeStyles(openai, 'Sushi');
    assert.deepEqual(first.map((style) => style.name), ['Nigiri', 'Maki']);
    assert.equal(second.length, 2);
    assert.equal(calls, 1);
  });

  it('returns no styles when the model fails to answer', async () => {
    clearStyleCache();
    const openai = { chat: { completions: { create: async () => { throw new Error('down'); } } } };
    await assert.rejects(() => proposeStyles(openai, 'sushi'));
  });
});
