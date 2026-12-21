// The dishes shipped with the app. Syncing them does not delete rows a database already has.
import { dishRecords } from '../shared/world.js';

export const CURATED_SYNC_VERSION = 'curated-2026-11-11';

export function curatedDishes() {
  return dishRecords();
}

export function needsCuratedSync(storedVersion) {
  return storedVersion !== CURATED_SYNC_VERSION;
}

// Starting the server must never write to a hosted database by itself. The embedded local database (no DATABASE_URL)
// seeds itself as before; a hosted one is written only when someone sets CUISINE_STARTUP_SYNC=allow for one reviewed run.
export function startupSyncAllowed(env = process.env) {
  if (env.CUISINE_STARTUP_SYNC === 'skip') return false;
  if (!env.DATABASE_URL) return true;
  return env.CUISINE_STARTUP_SYNC === 'allow';
}
