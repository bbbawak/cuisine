// Durable country discovery: a job queue and the candidates it finds, in one JSON file written atomically under a lock.
// On Vercel the data directory is /tmp and does not survive, so discovery is a script or a scheduled job there, not part of a request.
// supabase/migrations/20261110000000_dish_discovery.sql holds the same model for Postgres. It is NOT applied by anything in this repo.
import { mkdir, open, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { hostname } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DISCOVERY_ATTEMPTS = 3;
export const DISCOVERY_LEASE_MS = 5 * 60 * 1000;
export const DISCOVERY_FRESH_MS = 30 * 24 * 3600 * 1000;

const directory = () => process.env.VERCEL ? '/tmp' : process.env.DATA_DIR || path.dirname(fileURLToPath(import.meta.url));
const file = () => path.join(directory(), 'discovery.json');
const alive = (pid) => { if (!pid) return false; try { process.kill(Number(pid), 0); return true; } catch { return false; } };
const empty = () => ({ jobs: {}, candidates: {}, rejected: {}, countries: {} });

async function read() {
  try { return { ...empty(), ...JSON.parse(await readFile(file(), 'utf8')) }; }
  catch (error) { if (error.code === 'ENOENT') return empty(); throw error; }
}

async function update(mutator) {
  await mkdir(directory(), { recursive: true });
  const lock = `${file()}.lock`;
  for (let attempt = 0; attempt < 300; attempt += 1) {
    let handle;
    try { handle = await open(lock, 'wx'); }
    catch (error) {
      if (error.code !== 'EEXIST') throw error;
      const info = await stat(lock).catch(() => null);
      if (info && Date.now() - info.mtimeMs > 5000) await unlink(lock).catch(() => undefined);
      await new Promise((resolve) => setTimeout(resolve, 15));
      continue;
    }
    try {
      const state = await read();
      const result = await mutator(state);
      const temporary = `${file()}.${process.pid}.tmp`;
      await writeFile(temporary, JSON.stringify(state));
      await rename(temporary, file());
      return result;
    } finally { await handle.close().catch(() => undefined); await unlink(lock).catch(() => undefined); }
  }
  throw new Error('Discovery store is busy.');
}

export const jobId = (code) => `expand_country:${String(code).toUpperCase()}`;

function orphaned(job, now) {
  if (job.status !== 'claimed') return false;
  if (job.host === hostname() && job.pid && !alive(job.pid)) return true;
  return now - Number(job.claimedAt || 0) >= DISCOVERY_LEASE_MS;
}

// One job per country. Asking twice never creates a second job or a second run.
export function enqueueCountry(code, { now = Date.now(), force = false } = {}) {
  const id = jobId(code);
  return update((state) => {
    const job = state.jobs[id];
    const country = state.countries[String(code).toUpperCase()];
    if (job && (job.status === 'queued' || (job.status === 'claimed' && !orphaned(job, now)))) return { job, created: false, reason: 'already-active' };
    if (!force && job?.status === 'done' && country?.finishedAt && now - Date.parse(country.finishedAt) < DISCOVERY_FRESH_MS) return { job, created: false, reason: 'fresh' };
    state.jobs[id] = { id, type: 'expand_country', code: String(code).toUpperCase(), status: 'queued', attempt: job?.status === 'failed' && !force ? job.attempt : 0, enqueuedAt: now, notBefore: 0, lastError: '' };
    return { job: state.jobs[id], created: true, reason: 'queued' };
  });
}

export function claimNext({ now = Date.now() } = {}) {
  return update((state) => {
    const ready = Object.values(state.jobs)
      .filter((job) => (job.status === 'queued' && now >= Number(job.notBefore || 0)) || (orphaned(job, now) && job.attempt < DISCOVERY_ATTEMPTS))
      .sort((a, b) => a.enqueuedAt - b.enqueuedAt)[0];
    if (!ready) return null;
    ready.status = 'claimed'; ready.attempt = Number(ready.attempt || 0) + 1; ready.claimedAt = now; ready.host = hostname(); ready.pid = process.pid;
    return { ...ready };
  });
}

// Candidates are stored once. A person's review is never overwritten by a later discovery run.
export function completeCountry(job, result, { now = Date.now() } = {}) {
  return update((state) => {
    const code = job.code;
    let added = 0, refreshed = 0;
    for (const item of result.candidates) {
      const existing = state.candidates[item.id];
      if (existing) {
        const countries = [...new Set([...(existing.countries || []), ...item.countries])];
        state.candidates[item.id] = { ...existing, countries, description: existing.description || item.description, lastSeenAt: new Date(now).toISOString() };
        refreshed += 1;
      } else { state.candidates[item.id] = { ...item, review: 'unreviewed', discoveredAt: new Date(now).toISOString(), lastSeenAt: new Date(now).toISOString() }; added += 1; }
    }
    for (const item of result.rejected) {
      const existing = state.rejected[item.id];
      state.rejected[item.id] = existing ? { ...existing, countries: [...new Set([...(existing.countries || []), ...item.countries])] } : { ...item, discoveredAt: new Date(now).toISOString() };
    }
    state.countries[code] = { code, finishedAt: new Date(now).toISOString(), categories: result.categories, pagesRead: result.pagesRead, truncated: result.truncated, counts: { candidates: result.candidates.length, known: result.known.length, rejected: result.rejected.length }, knownDishIds: result.known.map((item) => item.dishId), source: result.source };
    state.jobs[job.id] = { ...state.jobs[job.id], status: 'done', finishedAt: now, lastError: '' };
    return { added, refreshed };
  });
}

// A failure is retried with a growing delay, and stops after DISCOVERY_ATTEMPTS.
export function failJob(job, error, { now = Date.now() } = {}) {
  return update((state) => {
    const current = state.jobs[job.id] || job;
    const final = Number(current.attempt || 1) >= DISCOVERY_ATTEMPTS;
    state.jobs[job.id] = { ...current, status: final ? 'failed' : 'queued', lastError: String(error?.message || error).slice(0, 300), notBefore: final ? 0 : now + 2 ** Number(current.attempt || 1) * 30000 };
    return state.jobs[job.id];
  });
}

export async function discoveryStatus(code) {
  const state = await read();
  const upper = String(code).toUpperCase();
  const job = state.jobs[jobId(upper)] || null;
  const country = state.countries[upper] || null;
  return { job, country, status: job?.status === 'claimed' ? 'running' : job?.status === 'queued' ? 'queued' : job?.status === 'failed' ? 'failed' : country ? 'done' : 'never-run' };
}

export async function candidatesForCountry(code) {
  const state = await read();
  const upper = String(code).toUpperCase();
  return Object.values(state.candidates).filter((item) => (item.countries || []).includes(upper) && item.review !== 'rejected').sort((a, b) => a.name.localeCompare(b.name));
}

export async function rejectedForCountry(code) {
  const state = await read();
  const upper = String(code).toUpperCase();
  return Object.values(state.rejected).filter((item) => (item.countries || []).includes(upper));
}

export async function reviewCandidate(id, review, { reviewer = 'unknown', now = Date.now() } = {}) {
  if (!['approved', 'rejected', 'unreviewed'].includes(review)) throw new Error('review must be approved, rejected or unreviewed');
  return update((state) => {
    if (!state.candidates[id]) return null;
    state.candidates[id] = { ...state.candidates[id], review, reviewedBy: reviewer, reviewedAt: new Date(now).toISOString() };
    return state.candidates[id];
  });
}

export async function resetDiscovery() { await unlink(file()).catch(() => undefined); }

export async function runNext({ discover, now = () => Date.now() }) {
  const job = await claimNext({ now: now() });
  if (!job) return { ran: false };
  try {
    const result = await discover(job);
    const stored = await completeCountry(job, result, { now: now() });
    return { ran: true, job, ...stored, counts: { candidates: result.candidates.length, known: result.known.length, rejected: result.rejected.length } };
  } catch (error) {
    const failed = await failJob(job, error, { now: now() });
    return { ran: true, job, failed: true, error: failed.lastError, status: failed.status };
  }
}
