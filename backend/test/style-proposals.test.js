import assert from 'node:assert/strict';
import { clearStyleCache, proposeStyles, stylesWithin } from '../style-proposals.js';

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

  it('never makes a search wait for the model, saves the answer, and shares it', async () => {
    clearStyleCache();
    let calls = 0;
    const answer = JSON.stringify({ styles: [{ name: 'Nigiri', cuisine: 'Japanese', summary: 'Fish on seasoned rice.' }] });
    const openai = { chat: { completions: { create: async () => { calls += 1; await new Promise((resolve) => setTimeout(resolve, 300)); return { choices: [{ message: { content: answer } }] }; } } } };
    const saved = new Map();
    const store = { document: async (key) => saved.get(key) || null, saveDocument: async (key, payload) => { saved.set(key, payload); } };
    const started = Date.now();
    const first = await stylesWithin(openai, 'sushi', { store, waitMs: 40 });
    assert.ok(Date.now() - started < 200, 'the search did not wait for the model');
    assert.deepEqual(first, { styles: [], pending: true });
    await new Promise((resolve) => setTimeout(resolve, 450));
    const second = await stylesWithin(openai, 'Sushi', { store, waitMs: 40 });
    assert.equal(second.pending, false);
    assert.deepEqual(second.styles.map((style) => style.name), ['Nigiri']);
    assert.equal(calls, 1);
    // Another instance (empty memory) reads the saved list and makes no call.
    clearStyleCache();
    const other = await stylesWithin(openai, 'sushi', { store, waitMs: 200 });
    assert.deepEqual(other.styles.map((style) => style.name), ['Nigiri']);
    assert.equal(calls, 1);
  });

  it('remembers a failure instead of retrying on every search', async () => {
    clearStyleCache();
    let calls = 0;
    const openai = { chat: { completions: { create: async () => { calls += 1; throw new Error('down'); } } } };
    const first = await stylesWithin(openai, 'sushi', { waitMs: 100 });
    assert.deepEqual(first, { styles: [], pending: false });
    const second = await stylesWithin(openai, 'sushi', { waitMs: 100 });
    assert.deepEqual(second, { styles: [], pending: false });
    assert.equal(calls, 1);
  });
});
