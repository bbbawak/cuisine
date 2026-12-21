import assert from 'node:assert/strict';
import test from 'node:test';
import { homeMealAt, chooseHomePicks } from './home-curation.js';

test('defaults to a single meal at local daypart boundaries', () => {
  assert.deepEqual([0, 10, 11, 15, 16, 23].map(homeMealAt), ['breakfast','breakfast','lunch','lunch','dinner','dinner']);
});
test('preserves the best match but shows three distinct cuisines when possible', () => {
  const cards = [{ id: 'a', origin: 'Ghana' }, { id: 'b', origin: 'ghana ' }, { id: 'c', origin: 'Peru' }, { id: 'd', origin: 'Korea' }, { id: 'e' }];
  assert.deepEqual(chooseHomePicks(cards).map(({id}) => id), ['a','c','d']);
});
test('fills sparse results without repeating or inventing recipes', () => {
  const a = { id: 'a' }, b = { id: 'b', origin: 'Ghana' };
  assert.deepEqual(chooseHomePicks([a,, b, a, {id:''}]), [a,b]);
  assert.deepEqual(chooseHomePicks([]), []);
});
