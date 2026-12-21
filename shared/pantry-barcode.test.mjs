import assert from 'node:assert/strict';
import test from 'node:test';
import { barcodeCameraState, productBarcode, takeProductBarcode } from './pantry-barcode.js';

test('camera permission stays opt-in; blocked permission and camera errors allow typed fallback', () => {
  assert.equal(barcodeCameraState(null, false, false), 'checking');
  assert.equal(barcodeCameraState({ granted: false, canAskAgain: true }, false, false), 'ask');
  assert.equal(barcodeCameraState({ granted: false, canAskAgain: false }, false, false), 'blocked');
  assert.equal(barcodeCameraState({ granted: true, canAskAgain: true }, false, true), 'blocked');
  assert.equal(barcodeCameraState({ granted: true, canAskAgain: true }, true, false), 'checking');
  assert.equal(barcodeCameraState({ granted: true, canAskAgain: true }, false, false), 'camera');
});
test('a product barcode preserves leading zeroes and rejects URLs or short codes', () => {
  assert.equal(productBarcode('0 12345-67890 5'), '012345678905');
  assert.equal(productBarcode('https://shop.example/012345678905'), '');
  assert.equal(productBarcode('1234567'), '');
});
test('rapid repeated camera frames become one lookup per scanner open', () => {
  const ticket = { consumed: false };
  assert.equal(takeProductBarcode(ticket, 'bad frame'), '');
  assert.equal(takeProductBarcode(ticket, '012345678905'), '012345678905');
  assert.equal(takeProductBarcode(ticket, '012345678905'), '');
  assert.equal(takeProductBarcode({ consumed: false }, '012345678905'), '012345678905');
});
