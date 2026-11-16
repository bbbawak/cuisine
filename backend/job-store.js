// Durable recipe jobs. Postgres is the store when the API has a database.
// A JSON file in the data directory is the store when it does not.
// A live worker renews its lease. A dead process is reclaimable at once on the same machine.
import { randomUUID } from 'node:crypto';
import { mkdir, open, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { hostname } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const JOB_ATTEMPTS = 3;
export const JOB_LEASE_MS = 15000;

let adapter = null;

export function useJobDatabase(database) {
  adapter = database || null;
}

function directory() {
  if (process.env.VERCEL) return '/tmp';
  if (process.env.DATA_DIR) return process.env.DATA_DIR;
  return path.dirname(fileURLToPath(import.meta.url));
}

function file() {
  return path.join(directory(), 'generation-jobs.json');
}

function alive(pid) {
  if (!pid) return false;
  try { process.kill(Number(pid), 0); return true; }
  catch { return false; }
}

function orphaned(row, now = Date.now()) {
  if (!row || row.status === 'ready') return false;
  const age = now - Number(row.claimedAt || row.claimed_at || 0);
  if (row.status === 'queued') return age > 2000;
  if (row.status !== 'claimed') return false;
  if (Number(row.attempt || 0) >= JOB_ATTEMPTS) return false;
  if (row.host === hostname() && row.pid && !alive(row.pid)) return true;
  return age >= JOB_LEASE_MS;
}

async function update(mutator) {
  await mkdir(directory(), { recursive: true });
  const lock = `${file()}.lock`;
  for (let attempt = 0; attempt < 200; attempt += 1) {
    let handle;
    try { handle = await open(lock, 'wx'); }
    catch (error) {
      if (error.code !== 'EEXIST') throw error;
      const info = await stat(lock).catch(() => null);
      if (info && Date.now() - info.mtimeMs > 2000) await unlink(lock).catch(() => undefined);
      await new Promise((resolve) => setTimeout(resolve, 20));
      continue;
    }
    try {
      let jobs = {};
      try { jobs = JSON.parse(await readFile(file(), 'utf8')); }
      catch { jobs = {}; }
      const next = await mutator(jobs);
      const temporary = `${file()}.${randomUUID()}.tmp`;
      await writeFile(temporary, JSON.stringify(next));
      await rename(temporary, file());
      return next;
    } finally {
      await handle.close();
      await unlink(lock).catch(() => undefined);
    }
  }
  throw Object.assign(new Error('The recipe queue is busy. Try again in a moment.'), { status: 503, category: 'quota' });
}

function blank(key, extra = {}) {
  return {
    key, jobId: extra.jobId || '', status: 'queued', recipeId: '', attempt: 0, query: extra.query || '',
    payload: String(extra.payload || '').slice(0, 4000), ownerId: String(extra.ownerId || '').slice(0, 80),
    detail: '', claimedAt: Date.now(), pid: 0, host: hostname(),
  };
}

export async function enqueueJob(key, record = {}) {
  const id = String(key || '').slice(0, 200);
  if (adapter?.enqueueGeneration) return adapter.enqueueGeneration(id, record);
  let result = { state: 'queued' };
  await update((jobs) => {
    const row = jobs[id];
    const now = Date.now();
    if (!row) {
      jobs[id] = blank(id, record);
      result = { state: 'queued' };
      return jobs;
    }
    if (row.status === 'ready' && row.recipeId) { result = { state: 'ready', recipeId: row.recipeId }; return jobs; }
    if (row.status === 'claimed' && !orphaned(row, now)) { result = { state: 'running' }; return jobs; }
    if (Number(row.attempt || 0) >= JOB_ATTEMPTS) {
      result = { state: 'failed', detail: row.detail || 'The recipe could not be prepared.', attempt: row.attempt };
      return jobs;
    }
    row.status = 'queued';
    row.jobId = record.jobId || row.jobId;
    row.query = record.query || row.query;
    row.payload = String(record.payload || row.payload || '').slice(0, 4000);
    row.ownerId = record.ownerId || row.ownerId || '';
    row.claimedAt = now;
    row.pid = 0;
    result = { state: 'queued' };
    return jobs;
  });
  return result;
}

export async function claimJob(key) {
  const id = String(key || '').slice(0, 200);
  if (adapter?.claimGeneration) return adapter.claimGeneration(id);
  let result = 'wait';
  await update((jobs) => {
    const now = Date.now();
    if (!jobs[id]) {
      const row = blank(id);
      row.status = 'claimed';
      row.attempt = 1;
      row.claimedAt = now;
      row.pid = process.pid;
      row.host = hostname();
      jobs[id] = row;
      result = 'claimed';
      return jobs;
    }
    const row = jobs[id];
    if (row.status === 'ready' && row.recipeId) { result = { ready: row.recipeId }; return jobs; }
    if (row.status === 'claimed' && !orphaned(row, now)) { result = 'wait'; return jobs; }
    if (Number(row.attempt || 0) >= JOB_ATTEMPTS) {
      row.status = 'failed';
      row.detail = row.detail || 'The recipe service took too long. Try again.';
      result = { failed: true, detail: row.detail };
      return jobs;
    }
    row.status = 'claimed';
    row.attempt = Number(row.attempt || 0) + 1;
    row.claimedAt = now;
    row.pid = process.pid;
    row.host = hostname();
    row.recipeId = '';
    result = 'claimed';
    return jobs;
  });
  return result;
}

export function watchJob(key) {
  const id = String(key || '').slice(0, 200);
  const timer = setInterval(() => { renewJob(id).catch(() => undefined); }, 5000);
  timer.unref?.();
  return () => clearInterval(timer);
}

export async function renewJob(key) {
  const id = String(key || '').slice(0, 200);
  if (adapter?.renewGeneration) return adapter.renewGeneration(id);
  await update((jobs) => {
    const row = jobs[id];
    if (row?.status === 'claimed' && Number(row.pid) === process.pid) row.claimedAt = Date.now();
    return jobs;
  });
}

export async function finishJob(key, recipeId) {
  const id = String(key || '').slice(0, 200);
  if (adapter?.finishGeneration) return adapter.finishGeneration(id, recipeId);
  await update((jobs) => {
    const row = jobs[id] || blank(id);
    jobs[id] = row;
    row.status = 'ready';
    row.recipeId = String(recipeId || '').slice(0, 120);
    row.detail = '';
    row.claimedAt = Date.now();
    row.pid = 0;
    return jobs;
  });
}

export async function reopenJob(key) {
  const id = String(key || '').slice(0, 200);
  if (adapter?.reopenGeneration) return adapter.reopenGeneration(id);
  await update((jobs) => {
    const row = jobs[id];
    if (!row || row.status === 'ready') return jobs;
    if (row.status !== 'failed' && Number(row.attempt || 0) < JOB_ATTEMPTS) return jobs;
    delete jobs[id];
    return jobs;
  });
}

export async function failJob(key, detail = '') {
  const id = String(key || '').slice(0, 200);
  if (adapter?.failGeneration) return adapter.failGeneration(id, detail);
  await update((jobs) => {
    const row = jobs[id];
    if (!row || row.status === 'ready') return jobs;
    if (row.pid && Number(row.pid) !== process.pid && alive(row.pid) && row.host === hostname()) return jobs;
    row.status = 'failed';
    row.recipeId = '';
    row.detail = String(detail || '').slice(0, 500);
    row.claimedAt = Date.now();
    row.pid = 0;
    return jobs;
  });
}

export async function readJob(key) {
  const id = String(key || '').slice(0, 200);
  if (adapter?.generationJob) return adapter.generationJob(id);
  let jobs = {};
  try { jobs = JSON.parse(await readFile(file(), 'utf8')); }
  catch { return null; }
  return jobs[id] || Object.values(jobs).find((row) => row.jobId === id) || null;
}

export function jobNeedsResume(row) {
  if (!row || (row.status !== 'queued' && row.status !== 'claimed')) return false;
  const claimedAt = Number(row.claimedAt || (row.claimed_at ? new Date(row.claimed_at).getTime() : 0));
  return orphaned({ ...row, claimedAt, status: row.status, pid: row.pid, host: row.host, attempt: row.attempt }, Date.now());
}

export async function recoverableJobs() {
  if (adapter?.recoverableGenerations) return adapter.recoverableGenerations();
  let jobs = {};
  try { jobs = JSON.parse(await readFile(file(), 'utf8')); }
  catch { return []; }
  const now = Date.now();
  return Object.values(jobs).filter((row) => orphaned(row, now) && Number(row.attempt || 0) < JOB_ATTEMPTS);
}
