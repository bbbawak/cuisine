// The record of every picture Cuisine makes for a recipe: who asked, which words and model made it, what it cost,
// who approved it, and where its files live. A picture is shown to cooks only when its record is `published`.
//
//   queued -> generating -> generated -> approved -> published
//                 |             |             |           |
//               failed       rejected      rejected    withdrawn / superseded
//
// A recipe that has no published record keeps whatever picture it already shows. Nothing here deletes a file.
import fs from 'node:fs';
import path from 'node:path';
import { readJsonStore, writeJsonStore } from './durable-store.js';

export const STATES = ['queued', 'generating', 'generated', 'approved', 'published', 'rejected', 'failed', 'superseded', 'withdrawn'];
const OPEN = new Set(['queued', 'generating', 'generated', 'approved', 'published']);
export const LEASE_MS = 15 * 60 * 1000;

const now = () => new Date().toISOString();

function readFile(file) {
  try {
    const parsed = readJsonStore(file);
    if (parsed && Array.isArray(parsed.records)) return parsed.records;
  } catch { /* a missing store starts empty */ }
  return [];
}

export function createImageLedger({ file, clock = now } = {}) {
  const records = file ? readFile(file) : [];

  function save() {
    if (!file) return;
    const value = { version: 1, records };
    if (writeJsonStore(file, value)) return;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const temp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(temp, JSON.stringify(value, null, 2));
    fs.renameSync(temp, file);
  }

  function log(record, event, by = 'system', detail = '') {
    record.history.push({ at: clock(), event, by, ...(detail ? { detail: String(detail).slice(0, 300) } : {}) });
    record.updatedAt = clock();
  }

  // A job that was generating when the process stopped goes back to the queue after its lease runs out.
  function recoverLeases() {
    let changed = false;
    for (const record of records) {
      if (record.state === 'generating' && Date.parse(record.leaseUntil || 0) < Date.parse(clock())) {
        record.state = 'queued';
        record.leaseUntil = '';
        log(record, 'lease-expired');
        changed = true;
      }
    }
    if (changed) save();
  }
  recoverLeases();

  const find = (id) => records.find((record) => record.id === id) || null;

  return {
    records,
    // Replaces the records with a newer copy read from the shared database. Several server instances can be running,
    // and each keeps its own copy in memory, so a picture published on one has to be picked up by the others.
    reload(next) {
      if (!Array.isArray(next)) return false;
      records.splice(0, records.length, ...structuredClone(next));
      recoverLeases();
      return true;
    },
    find,
    forRecipe: (recipeId) => records.filter((record) => record.recipeId === recipeId),
    publishedFor: (recipeId) => records.find((record) => record.recipeId === recipeId && record.state === 'published') || null,

    // Idempotent: asking again for the same recipe content and prompt version returns the open record.
    queue(recipe, direction, key, by = 'system') {
      if (!recipe?.id) throw new Error('A recipe id is required.');
      const open = records.find((record) => record.recipeId === recipe.id && record.key === key && record.promptVersion === direction.promptVersion && OPEN.has(record.state));
      if (open) return { record: open, created: false };
      const attempt = records.filter((record) => record.recipeId === recipe.id && record.key === key && record.promptVersion === direction.promptVersion).length + 1;
      const record = {
        id: `${recipe.id}:${key}:${direction.promptVersion}:${attempt}`,
        recipeId: recipe.id,
        title: recipe.title || '',
        key,
        promptVersion: direction.promptVersion,
        promptHash: direction.promptHash,
        state: 'queued',
        source: 'generated',
        model: '',
        size: direction.size,
        attempts: 0,
        cost: { dollars: null, measured: false },
        usage: null,
        createdAt: clock(),
        updatedAt: clock(),
        leaseUntil: '',
        lastError: '',
        files: null,
        checks: null,
        review: null,
        publishedAt: '',
        replaces: null,
        history: [{ at: clock(), event: 'queued', by }],
      };
      records.push(record);
      save();
      return { record, created: true };
    },

    // A licensed photograph found for a recipe (for example on Wikimedia Commons) enters review like a generated
    // picture. It costs nothing, keeps its credit and license, and is shown only after a person approves it.
    addCandidate(recipe, { key, credit, license = '', sourceUrl = '', files, checks }, by = 'system') {
      if (!recipe?.id) throw new Error('A recipe id is required.');
      if (!credit) throw new Error('A licensed photograph needs its credit.');
      const open = records.find((record) => record.recipeId === recipe.id && record.source === 'photograph' && record.sourceUrl === sourceUrl && OPEN.has(record.state));
      if (open) return { record: open, created: false };
      const passed = Boolean(checks?.passed);
      const record = {
        id: `${recipe.id}:${key}:photo:${records.filter((item) => item.recipeId === recipe.id && item.source === 'photograph').length + 1}`,
        recipeId: recipe.id, title: recipe.title || '', key, promptVersion: 'photograph', promptHash: '',
        state: passed ? 'generated' : 'rejected', source: 'photograph', model: '', size: '',
        credit: String(credit).slice(0, 300), license: String(license).slice(0, 80), sourceUrl: String(sourceUrl).slice(0, 500),
        attempts: 1, cost: { dollars: 0, measured: true }, usage: null,
        createdAt: clock(), updatedAt: clock(), leaseUntil: '', lastError: '',
        files: passed ? files : null, checks: { auto: checks, vision: null },
        review: passed ? null : { decision: 'reject', reviewer: 'automatic checks', at: clock(), reason: (checks?.issues || []).join(', ') },
        publishedAt: '', replaces: null,
        history: [{ at: clock(), event: passed ? 'photo-found' : 'rejected', by }],
      };
      records.push(record);
      save();
      return { record, created: true };
    },

    lease(id, leaseMs = LEASE_MS) {
      const record = find(id);
      if (!record || record.state !== 'queued') return null;
      record.state = 'generating';
      record.attempts += 1;
      record.leaseUntil = new Date(Date.parse(clock()) + leaseMs).toISOString();
      log(record, 'generating');
      save();
      return record;
    },

    complete(id, { model, usage, dollars, files, checks, direction }) {
      const record = find(id);
      if (!record || record.state !== 'generating') return null;
      record.model = model || '';
      record.usage = usage || null;
      record.cost = { dollars: Number.isFinite(dollars) ? dollars : null, measured: Number.isFinite(dollars) };
      record.files = files;
      record.checks = { auto: checks, vision: null };
      if (direction) { record.promptHash = direction.promptHash; record.size = direction.size; }
      record.leaseUntil = '';
      record.lastError = '';
      if (checks.passed) { record.state = 'generated'; log(record, 'generated'); } else { record.state = 'rejected'; record.review = { decision: 'reject', reviewer: 'automatic checks', at: clock(), reason: checks.issues.join(', ') }; log(record, 'rejected', 'automatic checks', checks.issues.join(', ')); }
      save();
      return record;
    },

    fail(id, message, retryable = false) {
      const record = find(id);
      if (!record) return null;
      record.state = retryable ? 'queued' : 'failed';
      record.leaseUntil = '';
      record.lastError = String(message || 'Generation failed.').replace(/sk-[A-Za-z0-9_-]+/g, 'sk-…').slice(0, 300);
      log(record, retryable ? 'retry-queued' : 'failed', 'system', record.lastError);
      save();
      return record;
    },

    attachVision(id, vision) {
      const record = find(id);
      if (!record || !record.checks) return null;
      record.checks.vision = vision;
      log(record, 'vision-checked', 'vision model');
      save();
      return record;
    },

    // Approval is a person's decision, made on a record whose mechanical checks passed, with every box ticked.
    approve(id, { reviewer, checklist = {}, items = [], notes = '' }) {
      const record = find(id);
      if (!record) return { error: 'not-found' };
      if (record.state !== 'generated') return { error: `cannot-approve-${record.state}` };
      if (!reviewer) return { error: 'reviewer-required' };
      if (!record.checks?.auto?.passed) return { error: 'checks-failed' };
      const missing = items.filter((item) => checklist[item.id] !== true).map((item) => item.id);
      if (missing.length) return { error: 'checklist-incomplete', missing };
      record.state = 'approved';
      record.review = { decision: 'approve', reviewer, at: clock(), checklist, notes: String(notes).slice(0, 500) };
      log(record, 'approved', reviewer);
      save();
      return { record };
    },

    reject(id, { reviewer, reason }) {
      const record = find(id);
      if (!record) return { error: 'not-found' };
      if (!['generated', 'approved'].includes(record.state)) return { error: `cannot-reject-${record.state}` };
      if (!reviewer || !String(reason || '').trim()) return { error: 'reviewer-and-reason-required' };
      record.state = 'rejected';
      record.review = { decision: 'reject', reviewer, at: clock(), reason: String(reason).slice(0, 500) };
      log(record, 'rejected', reviewer, reason);
      save();
      return { record };
    },

    // Publishing makes the approved picture the one cooks see. The picture it replaces is remembered, never deleted.
    publish(id, { by = 'system', replaces = null } = {}) {
      const record = find(id);
      if (!record) return { error: 'not-found' };
      if (record.state !== 'approved') return { error: `cannot-publish-${record.state}` };
      if (!record.files?.variants?.length) return { error: 'files-missing' };
      for (const other of records) {
        if (other !== record && other.recipeId === record.recipeId && other.state === 'published') { other.state = 'superseded'; log(other, 'superseded', by, record.id); }
      }
      record.state = 'published';
      record.publishedAt = clock();
      record.replaces = replaces;
      log(record, 'published', by);
      save();
      return { record };
    },

    // Rollback: the recipe goes back to the picture it showed before.
    withdraw(recipeId, { by, reason }) {
      const record = records.find((item) => item.recipeId === recipeId && item.state === 'published');
      if (!record) return { error: 'not-published' };
      if (!by || !String(reason || '').trim()) return { error: 'reviewer-and-reason-required' };
      record.state = 'withdrawn';
      log(record, 'withdrawn', by, reason);
      save();
      return { record };
    },

    counts() {
      const counts = Object.fromEntries(STATES.map((state) => [state, 0]));
      for (const record of records) counts[record.state] = (counts[record.state] || 0) + 1;
      return counts;
    },

    dollarsSpent() {
      return records.reduce((sum, record) => sum + (Number(record.cost?.dollars) || 0), 0);
    },
  };
}
