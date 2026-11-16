// Simulates two devices syncing one account through an in-memory stand-in for Supabase.
// Run: node scripts/test-sync.cjs
const path = require('path');
const root = path.join(__dirname, '..');
const ts = require(path.join(root, 'node_modules/typescript'));
const fs = require('fs');
const src = fs.readFileSync(path.join(root, 'src/lib/sync.ts'), 'utf8');
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const db = new Map(); // `${user}|${key}` -> row
let online = true;
const client = { from: () => ({
  upsert: async (rows) => { if (!online) return { error: { message: 'offline' } }; rows.forEach((r) => db.set(`${r.user_id}|${r.key}`, { ...r })); return { error: null }; },
  select: async () => { if (!online) return { data: null, error: { message: 'offline' } }; return { data: [...db.values()].filter((r) => r.user_id === 'u1').map(({ key, value, updated_at }) => ({ key, value, updated_at })), error: null }; },
}) };
function device() {
  const mem = new Map();
  const storage = {
    getItem: async (k) => (mem.has(k) ? mem.get(k) : null), setItem: async (k, v) => { mem.set(k, v); }, removeItem: async (k) => { mem.delete(k); },
    getAllKeys: async () => [...mem.keys()],
    multiSet: async (pairs) => pairs.forEach(([k, v]) => mem.set(k, v)),
    multiGet: async (keys) => keys.map((k) => [k, mem.has(k) ? mem.get(k) : null]),
    multiRemove: async (keys) => keys.forEach((k) => mem.delete(k)),
  };
  const module = { exports: {} };
  const accountCache = { exports: {} };
  new Function('module', 'exports', ts.transpileModule(fs.readFileSync(path.join(root, 'shared/account-cache.js'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)(accountCache, accountCache.exports);
  const req = (name) => name === '@react-native-async-storage/async-storage' ? { __esModule: true, default: storage }
    : name === '@/lib/supabase' ? { supabase: client, activeSupabase: () => client, ensureSupabase: async () => client }
    : name === '../../shared/account-cache.js' ? accountCache.exports
    : require(path.join(root, 'node_modules', name));
  new Function('require', 'module', 'exports', js)(req, module, module.exports);
  return { api: module.exports, mem };
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const out = {};
  const phone = device(); const laptop = device();
  // Phone used offline before signing in: has a plan and a shopping list.
  await phone.api.store('chefbuddy.mealPlan', JSON.stringify({ days: [{ day: 1, title: 'Jollof Rice' }] }));
  await phone.api.store('chefbuddy.shop', JSON.stringify([{ id: '1', name: 'Rice', done: false }]));
  await phone.api.store('chefbuddy.onboarded', '1'); // device-only, must not sync
  await phone.api.store('chefbuddy.discoveryProfile', JSON.stringify({ interests: ['jollof'], hidden: [], events: [], version: 1 }));
  await phone.api.store('chefbuddy.ingredientSearch.local', JSON.stringify({ inventory: [{ name: 'Rice' }] }));
  await phone.api.startSync('u1'); await wait(50);
  out.serverAfterPhone = [...db.keys()].sort();
  // Laptop signs in fresh and receives the phone's data.
  await laptop.api.startSync('u1'); await wait(50);
  out.laptopPlan = JSON.parse(laptop.mem.get('chefbuddy.mealPlan')).days[0].title;
  // Laptop ticks Rice; pushes after debounce.
  await wait(5);
  await laptop.api.store('chefbuddy.shop', JSON.stringify([{ id: '1', name: 'Rice', done: true }]));
  await wait(1500);
  out.serverRiceDone = db.get('u1|chefbuddy.shop').value[0].done;
  // Phone goes offline, edits, then reconnects: its newer edit wins and is pushed.
  online = false;
  await wait(5);
  await phone.api.store('chefbuddy.mealPlan', JSON.stringify({ days: [{ day: 1, title: 'Egusi Soup' }] }));
  await wait(1500);
  out.offlineKeptLocally = JSON.parse(phone.mem.get('chefbuddy.mealPlan')).days[0].title;
  out.offlinePending = JSON.parse(phone.mem.get('chefbuddy.syncDirty'));
  online = true;
  await phone.api.startSync('u1'); await wait(50);
  out.serverPlanAfterReconnect = db.get('u1|chefbuddy.mealPlan').value.days[0].title;
  // Phone pulls the laptop's ticked list because the laptop's copy is newer.
  out.phoneRiceDone = JSON.parse(phone.mem.get('chefbuddy.shop'))[0].done;
  // An older remote copy must not overwrite a newer local one.
  db.set('u1|chefbuddy.tastes', { user_id: 'u1', key: 'chefbuddy.tastes', value: { cuisines: ['OLD'] }, updated_at: '2000-01-01T00:00:00.000Z' });
  await laptop.api.store('chefbuddy.tastes', JSON.stringify({ cuisines: ['Thai'] }));
  await laptop.api.startSync('u1'); await wait(50);
  out.newerLocalKept = JSON.parse(laptop.mem.get('chefbuddy.tastes')).cuisines[0];
  out.serverTastes = db.get('u1|chefbuddy.tastes').value.cuisines[0];
  const expect = { laptopPlan: 'Jollof Rice', serverRiceDone: true, offlineKeptLocally: 'Egusi Soup', serverPlanAfterReconnect: 'Egusi Soup', phoneRiceDone: true, newerLocalKept: 'Thai', serverTastes: 'Thai' };
  const failed = Object.entries(expect).filter(([key, value]) => out[key] !== value);
  if (out.serverAfterPhone.includes('u1|chefbuddy.onboarded')) failed.push(['onboarded synced', 'device-only key left the device']);
  if (!out.serverAfterPhone.includes('u1|chefbuddy.discoveryProfile')) failed.push(['discovery profile', 'missing']);
  if (!out.serverAfterPhone.includes('u1|chefbuddy.ingredientSearch.local')) failed.push(['ingredient search', 'missing']);
  console.log(failed.length ? `FAIL ${JSON.stringify(failed)}` : `sync: ${Object.keys(expect).length + 1} checks passed`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
