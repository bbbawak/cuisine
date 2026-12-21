import test from 'node:test';
import assert from 'node:assert/strict';
import { mealMeQuoteAvailability } from './mealme-quote-availability.js';
test('a missing menu flag may verify availability by quote, never override an explicit refusal', () => {
  assert.equal(mealMeQuoteAvailability(null, true, true), 'quote-to-confirm');
  assert.equal(mealMeQuoteAvailability(null, undefined, true), 'unavailable');
  assert.equal(mealMeQuoteAvailability(null, false, true), 'unavailable');
  assert.equal(mealMeQuoteAvailability(false, true, true), 'unavailable');
  assert.equal(mealMeQuoteAvailability(true, true, false), 'unavailable');
  assert.equal(mealMeQuoteAvailability(true, undefined, true), 'confirmed');
});
