import fs from 'node:fs';
import path from 'node:path';
let database = null;
let documents = new Map();
let writes = Promise.resolve();
let failed = false;
export function configureDurableStore(db, initial) { database = db; documents = initial; writes = Promise.resolve(); failed = false; }
export const durableEnabled = () => Boolean(database);
export function readJsonStore(file) {
  if (!database) return JSON.parse(fs.readFileSync(file, 'utf8'));
  const value = documents.get(path.basename(file));
  if (value === undefined) throw new Error('Store does not exist');
  return structuredClone(value);
}
export function rememberDocument(key, value) {
  if (!database || value == null) return;
  documents.set(String(key), structuredClone(value));
}
export function writeJsonStore(file, value) {
  if (!database) return false;
  if (failed) throw new Error('Database persistence is unavailable.');
  const key = path.basename(file); const snapshot = structuredClone(value);
  documents.set(key, snapshot);
  writes = writes.then(() => {
    if (failed) return; // Never commit later queued work after the store loses confirmation.
    return database.saveDocument(key, snapshot);
  }).catch(error => {
    failed = true;
    // Fixed surface label and bounded category only; never emit a payload, URL, or raw exception.
    const surface = ['image-library.json','image-ledger.json','feed.json','groups.json','studio-sessions.json','creator-library.json','generated-recipes.json'].includes(key) ? key : 'other-document';
    const code = String(error?.code || '');
    const category = /^(?:53300|57P03|57014|ETIMEDOUT|ECONNRESET|ECONNREFUSED|EAI_AGAIN|ENOTFOUND)$/.test(code) ? code : 'unclassified';
    console.error('Durable document write not confirmed', { surface, category });
  });
  return true;
}
export async function flushDurableStore() { await writes; if (failed) throw new Error('Database persistence is unavailable.'); }
export const durableHealthy = () => !failed;
