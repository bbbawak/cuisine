import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { activeSupabase, ensureSupabase } from '@/lib/supabase';
import { accountCacheKeys, accountChanged } from '../../shared/account-cache.js';

// Kitchen data that follows a person between devices. Device-only state (sign-in, the cooking
// step on screen, onboarding) stays local.
const SYNCED = new Set([
  'chefbuddy.pantry',
  'chefbuddy.discoveryPrefs',
  'chefbuddy.pantryLog',
  'chefbuddy.saved',
  'chefbuddy.hearted',
  'chefbuddy.savedPosts',
  'chefbuddy.shop',
  'chefbuddy.chefNotes',
  'chefbuddy.blocked',
  'chefbuddy.memories',
  'chefbuddy.folders',
  'chefbuddy.folderRecipes',
  'chefbuddy.mealPlan',
  'chefbuddy.mealHistory',
  'chefbuddy.life',
  'chefbuddy.planPrefs',
  'chefbuddy.prep',
  'chefbuddy.tastes',
  'chefbuddy.dishSuggestions',
  'chefbuddy.discoveryProfile',
]);
const SYNC_PREFIXES = ['chefbuddy.ingredientSearch.'];

export function isSynced(key: string) {
  return SYNCED.has(key) || SYNC_PREFIXES.some((prefix) => key.startsWith(prefix));
}
const STAMPS = 'chefbuddy.syncStamps';
const DIRTY = 'chefbuddy.syncDirty';
const LAST = 'chefbuddy.syncLast';

export type SyncState = { on: boolean; last: string; pending: number; error: string };
const listeners = new Set<(state: SyncState) => void>();
let state: SyncState = { on: false, last: '', pending: 0, error: '' };
let userId = '';
let timer: ReturnType<typeof setTimeout> | null = null;

function emit(next: Partial<SyncState>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener(state));
}

export function onSync(listener: (state: SyncState) => void) {
  listeners.add(listener);
  listener(state);
  return () => {
    listeners.delete(listener);
  };
}

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

// Every kitchen write goes through here: saved locally first, then marked for the next push.
export async function store(key: string, value: string) {
  await AsyncStorage.setItem(key, value);
  if (!isSynced(key)) return;
  const [stamps, dirty] = await Promise.all([readJson<Record<string, string>>(STAMPS, {}), readJson<string[]>(DIRTY, [])]);
  stamps[key] = new Date().toISOString();
  const next = dirty.includes(key) ? dirty : [...dirty, key];
  await AsyncStorage.multiSet([[STAMPS, JSON.stringify(stamps)], [DIRTY, JSON.stringify(next)]]);
  emit({ pending: next.length });
  schedule();
}

export async function unstore(key: string) {
  await AsyncStorage.removeItem(key);
  if (!isSynced(key)) return;
  const [stamps, dirty] = await Promise.all([readJson<Record<string, string>>(STAMPS, {}), readJson<string[]>(DIRTY, [])]);
  delete stamps[key];
  const next = dirty.filter((item) => item !== key);
  await AsyncStorage.multiSet([[STAMPS, JSON.stringify(stamps)], [DIRTY, JSON.stringify(next)]]);
  emit({ pending: next.length });
  const supabase = activeSupabase();
  if (!userId || !supabase) return;
  const { error } = await supabase.from('kitchen_state').delete().eq('user_id', userId).eq('key', key);
  if (error) emit({ error: 'Changes are saved on this device and will sync when the connection is back.' });
}

function schedule() {
  const supabase = activeSupabase();
  if (!userId || !supabase) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    push().catch(() => undefined);
  }, 1200);
}

async function push() {
  const supabase = activeSupabase();
  if (!userId || !supabase) return;
  const [dirty, stamps] = await Promise.all([readJson<string[]>(DIRTY, []), readJson<Record<string, string>>(STAMPS, {})]);
  if (!dirty.length) return;
  const rows = [];
  for (const key of dirty) {
    const raw = await AsyncStorage.getItem(key);
    if (raw === null) continue;
    let value: unknown = raw;
    try {
      value = JSON.parse(raw);
    } catch {
      value = raw;
    }
    rows.push({ user_id: userId, key, value, updated_at: stamps[key] || new Date().toISOString() });
  }
  const { error } = await supabase.from('kitchen_state').upsert(rows, { onConflict: 'user_id,key' });
  if (error) {
    emit({ error: 'Changes are saved on this device and will sync when the connection is back.' });
    return;
  }
  // Keys written again while the push was in flight stay dirty for the next round.
  const [after, latest] = await Promise.all([readJson<string[]>(DIRTY, []), readJson<Record<string, string>>(STAMPS, {})]);
  const left = after.filter((key) => !dirty.includes(key) || (stamps[key] || '') < (latest[key] || ''));
  const now = new Date().toISOString();
  await AsyncStorage.multiSet([[DIRTY, JSON.stringify(left)], [LAST, now]]);
  emit({ pending: left.length, last: now, error: '' });
}

// Pulls what the server has, keeps whichever copy of each key is newer, and pushes the rest.
async function pull() {
  const supabase = activeSupabase();
  if (!userId || !supabase) return;
  const { data, error } = await supabase.from('kitchen_state').select('key, value, updated_at');
  if (error) {
    emit({ error: 'Could not reach your account. Working from this device for now.' });
    return;
  }
  const [stamps, dirty] = await Promise.all([readJson<Record<string, string>>(STAMPS, {}), readJson<string[]>(DIRTY, [])]);
  const remote = new Map((data || []).map((row) => [row.key as string, row]));
  const writes: [string, string][] = [];
  const nextDirty = new Set(dirty);
  remote.forEach((row, key) => {
    if (!isSynced(key)) return;
    const local = stamps[key] || '';
    if (!local || row.updated_at > local) {
      writes.push([key, typeof row.value === 'string' ? row.value : JSON.stringify(row.value)]);
      stamps[key] = row.updated_at;
      nextDirty.delete(key);
    }
  });
  // Anything this device has that the account does not yet hold is sent up.
  const localKeys = typeof AsyncStorage.getAllKeys === 'function' ? await AsyncStorage.getAllKeys() : [];
  for (const key of new Set<string>([...SYNCED, ...localKeys.filter((item) => isSynced(item))])) {
    if (remote.has(key)) continue;
    if ((await AsyncStorage.getItem(key)) !== null) {
      nextDirty.add(key);
      if (!stamps[key]) stamps[key] = new Date().toISOString();
    }
  }
  writes.push([STAMPS, JSON.stringify(stamps)], [DIRTY, JSON.stringify([...nextDirty])]);
  await AsyncStorage.multiSet(writes);
  emit({ pending: nextDirty.size });
  await push();
}

const SYNC_USER = 'chefbuddy.syncUser';

export async function clearLocalAccount() {
  userId = '';
  if (timer) clearTimeout(timer);
  const existing = typeof AsyncStorage.getAllKeys === 'function' ? await AsyncStorage.getAllKeys() : [];
  await AsyncStorage.multiRemove(accountCacheKeys([...existing]));
  emit({ on: false, pending: 0, error: '', last: '' });
}

// Called when the signed-in person changes. A different account does not keep the previous kitchen.
export async function startSync(nextUser: string | null) {
  const previous = (await AsyncStorage.getItem(SYNC_USER)) || '';
  if (accountChanged(previous, nextUser || '')) await clearLocalAccount();
  if (nextUser) await AsyncStorage.setItem(SYNC_USER, nextUser);
  userId = nextUser || '';
  await ensureSupabase();
  userId = nextUser || '';
  const last = (await AsyncStorage.getItem(LAST)) || '';
  emit({ on: Boolean(userId && activeSupabase()), last });
  try {
    await pull();
  } catch {
    emit({ error: 'Could not reach your account. Working from this device for now.' });
  }
}

export function useSyncState() {
  const [current, setCurrent] = useState(state);
  useEffect(() => onSync(setCurrent), []);
  return current;
}

export function syncLabel(sync: SyncState, configured: boolean) {
  if (!configured) return 'Saved on this device. Syncing turns on when accounts are set up.';
  if (!sync.on) return 'Saved on this device. Sign in to keep it on every device.';
  if (sync.error) return sync.error;
  if (sync.pending) return 'Syncing your kitchen…';
  return sync.last ? `Synced ${new Date(sync.last).toLocaleString()}` : 'Synced';
}
