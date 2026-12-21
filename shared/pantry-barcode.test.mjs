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

test('web scanner fails closed when absent, unsupported, or unable to construct, and requests only supported retail formats', async () => {
  const { makeWebProductDetector } = await import('./pantry-barcode.js');
  assert.equal(await makeWebProductDetector(undefined), null);
  class Unsupported {
    static async getSupportedFormats() { return ['qr_code']; }
    constructor() { assert.fail('No retail formats available'); }
  }
  assert.equal(await makeWebProductDetector(Unsupported), null);
  class Broken { constructor() { throw new Error('not wired'); } }
  assert.equal(await makeWebProductDetector(Broken), null);
  class Working {
    static async getSupportedFormats() { return ['qr_code', 'ean_8', 'upc_a']; }
    constructor({ formats }) { assert.deepEqual(formats, ['ean_8', 'upc_a']); }
  }
  assert.ok(await makeWebProductDetector(Working) instanceof Working);
});
