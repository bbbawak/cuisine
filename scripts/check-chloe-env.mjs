// Checks setting names and combinations. It prints which settings are present, never their values.
import { pathToFileURL } from 'node:url';

const GROUPS = {
  'Database (required in production)': ['DATABASE_URL'],
  'Conversation and live voice': ['OPENAI_API_KEY'],
  'Spoken replies': ['ELEVENLABS_API_KEY'],
  'Kroger prices and cart': ['KROGER_CLIENT_ID', 'KROGER_CLIENT_SECRET', 'KROGER_REDIRECT_URI'],
  'MealMe search and quotes': ['MEALME_API_KEY', 'MEALME_DISCOVERY_ENABLED', 'MEALME_DISCOVERY_API', 'MEALME_CHECKOUT_PREVIEW_ENABLED'],
  'MealMe order updates': ['MEALME_WEBHOOK_SECRET'],
  'Restaurant search': ['GOOGLE_PLACES_API_KEY'],
};
export function checkEnv(env = {}) {
  const has = (name) => Boolean(String(env[name] || '').trim());
  const errors = [], features = {};
  for (const [name, keys] of Object.entries(GROUPS)) {
    const missing = keys.filter((key) => !has(key));
    features[name] = missing.length ? 'off: missing ' + missing.join(', ') : 'set';
  }
  if (env.VERCEL_ENV === 'production' && !has('DATABASE_URL')) errors.push('DATABASE_URL is required in production.');
  if (has('KROGER_CLIENT_ID') !== has('KROGER_CLIENT_SECRET')) errors.push('Set both Kroger keys or neither.');
  if (env.MEALME_CHECKOUT_PREVIEW_ENABLED === '1' && env.MEALME_DISCOVERY_API !== 'v2') errors.push('MealMe quotes need MEALME_DISCOVERY_API=v2.');
  if (env.CHLOE_ORDERS_ENABLED === '1') errors.push('CHLOE_ORDERS_ENABLED must stay off: no payment provider is connected.');
  for (const name of Object.keys(env)) if (/^EXPO_PUBLIC_.*(SECRET|SERVICE_ROLE|PRIVATE|PASSWORD|OPENAI|MEALME|KROGER)/.test(name)) errors.push(name + ' would be sent to every browser. Remove the EXPO_PUBLIC_ prefix.');
  return { ok: errors.length === 0, features, errors };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = checkEnv(process.env);
  console.log(JSON.stringify(result, null, 2));
  process.exitCode = result.ok ? 0 : 1;
}
