import assert from 'node:assert/strict';
import test from 'node:test';
import { PANTRY_PHOTO_MAX_BYTES, readNativePantryPhoto } from '../shared/pantry-photo-review.js';

const jpeg = 'data:image/jpeg;base64,' + Buffer.alloc(8192).toString('base64');
const photo = { image: jpeg, bytes: 8192 };
const items = { items: [{ name: 'Tomatoes', quantity: '2' }] };

test('camera receipt and library food use a bounded picker and return only OCR review data', async () => {
  for (const [kind, camera] of [['receipt', true], ['food', false]]) {
    const calls = [];
    const result = await readNativePantryPhoto({
      kind, camera, isCurrent: () => true,
      pickPhoto: async (...args) => { calls.push(args); return photo; },
      readGroceries: async (...args) => { calls.push(args); return items; },
    });
    assert.deepEqual(calls, [[PANTRY_PHOTO_MAX_BYTES, { camera }], [jpeg, kind]]);
    assert.deepEqual(result, { status: 'review', result: items });
  }
});

test('permission denial and picker cancellation never call OCR', async () => {
  const opts = { camera: true, kind: 'receipt', isCurrent: () => true, readGroceries: async () => assert.fail('OCR called') };
  assert.deepEqual(await readNativePantryPhoto({ ...opts, pickPhoto: async () => null }), { status: 'cancelled' });
  assert.deepEqual(await readNativePantryPhoto({ ...opts, pickPhoto: async () => ({ error: 'Camera permission denied' }) }), { status: 'error', message: 'Camera permission denied' });
});

test('wrong MIME, too-small, malformed and oversize encoded input fail before OCR', async () => {
  for (const image of [jpeg.replace('jpeg', 'svg+xml'), 'data:image/jpeg;base64,AAAA', jpeg + 'x', 'data:image/jpeg;base64,' + 'A'.repeat(5_400_000)]) {
    const result = await readNativePantryPhoto({
      kind: 'food', camera: false, isCurrent: () => true,
      pickPhoto: async () => ({ image, bytes: 1 }),
      readGroceries: async () => assert.fail('OCR called'),
    });
    assert.equal(result.status, 'error');
  }
});

test('closing before OCR or during OCR never opens a stale review', async () => {
  let current = true;
  const opts = { camera: true, kind: 'receipt', isCurrent: () => current };
  const before = await readNativePantryPhoto({
    ...opts, pickPhoto: async () => { current = false; return photo; },
    readGroceries: async () => assert.fail('OCR called'),
  });
  assert.deepEqual(before, { status: 'cancelled' });
  current = true;
  const during = await readNativePantryPhoto({
    ...opts, pickPhoto: async () => photo,
    readGroceries: async () => { current = false; return items; },
  });
  assert.deepEqual(during, { status: 'cancelled' });
});
