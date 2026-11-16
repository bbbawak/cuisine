// The dishes shipped with the app. Syncing them does not delete rows a database already has.
import { dishRecords } from '../shared/world.js';

export const CURATED_SYNC_VERSION = 'curated-2026-11-11';

export function curatedDishes() {
  return dishRecords();
}

export function needsCuratedSync(storedVersion) {
  return storedVersion !== CURATED_SYNC_VERSION;
}
