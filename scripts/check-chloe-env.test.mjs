import assert from 'node:assert/strict';
import test from 'node:test';
import { checkEnv } from './check-chloe-env.mjs';

test('finds unsafe combinations and never prints a value', () => {
  assert.equal(checkEnv({}).ok, true);
  assert.equal(checkEnv({ VERCEL_ENV: 'production' }).ok, false);
  assert.equal(checkEnv({ KROGER_CLIENT_ID: 'a' }).ok, false);
  assert.equal(checkEnv({ CHLOE_ORDERS_ENABLED: '1' }).ok, false);
  assert.equal(checkEnv({ MEALME_CHECKOUT_PREVIEW_ENABLED: '1' }).ok, false);
  const leak = checkEnv({ EXPO_PUBLIC_OPENAI_API_KEY: 'sk-very-secret', MEALME_API_KEY: 'mm-very-secret' });
  assert.equal(leak.ok, false);
  assert.doesNotMatch(JSON.stringify(leak), /very-secret/);
});
