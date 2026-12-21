import { pathToFileURL } from 'node:url';
const ref = 'ebvxalfksspuclrfstmh';
export function checkPreview(env = {}) {
  let url, db;
  try { url = new URL(env.EXPO_PUBLIC_SUPABASE_URL); } catch {}
  try { db = new URL(env.DATABASE_URL); } catch {}
  const key = env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '';
  let legacyRole;
  try { legacyRole = JSON.parse(Buffer.from(key.split('.')[1], 'base64url')).role; } catch {}
  const direct = db?.hostname === 'db.' + ref + '.supabase.co';
  const pool = /^[a-z0-9.-]+\.pooler\.supabase\.com$/.test(db?.hostname || '') && db.username === 'postgres.' + ref;
  return {
    previewTarget: env.VERCEL_ENV === 'preview',
    stagingClient: url?.origin === 'https://' + ref + '.supabase.co' && !url.username && !url.password && url.pathname === '/' && !url.search && !url.hash,
    clientKeyClass: /^sb_publishable_[A-Za-z0-9_-]+$/.test(key) || (key.startsWith('eyJ') && legacyRole === 'anon'),
    stagingDatabase: ['postgres:', 'postgresql:'].includes(db?.protocol) && Boolean(db.password) && (direct || pool),
    mealMeDisabled: env.MEALME_DISCOVERY_ENABLED !== '1' && env.MEALME_CHECKOUT_PREVIEW_ENABLED !== '1',
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const state = checkPreview(process.env);
  console.log(JSON.stringify(state));
  process.exitCode = Object.values(state).every(Boolean) ? 0 : 1;
}
