// One in-process resolution for one dish key. A failed job can be tried again.
// A ready job is reused. Two callers at the same time share one piece of work.
const jobs = new Map();

export function readResolution(key) {
  return jobs.get(String(key || '')) || null;
}

function stageOf(status) {
  if (status === 'queued') return 'queued';
  if (status === 'resolving' || status === 'validating') return 'running';
  if (status === 'ready') return 'completed';
  if (status === 'needs_clarification') return 'clarification';
  return 'failed';
}

export function publicResolution(job) {
  if (!job) return null;
  const stage = stageOf(job.status);
  return {
    status: job.status === 'queued' ? 'resolving' : job.status,
    stage,
    jobId: job.key,
    recipe: job.recipe || null,
    recipes: job.recipe ? [job.recipe] : [],
    clarifications: job.clarifications || [],
    error: job.error || '',
    retry: Boolean(job.retry),
    category: job.category || '',
    persisted: job.status === 'ready' && job.persisted !== false,
  };
}

function reusable(current) {
  if (!current) return null;
  if (current.status === 'ready' && current.recipe) return current;
  if (current.promise && (current.status === 'queued' || current.status === 'resolving' || current.status === 'validating')) return current;
  return null;
}

// Starts the same single-flight job and returns it before the model finishes.
// The promise stays on the job so a second request joins it instead of calling the model again.
export function beginResolution(key, work) {
  const id = String(key || '').slice(0, 200);
  const current = reusable(jobs.get(id));
  if (current) return current;
  const job = { key: id, status: 'queued', recipe: null, error: '', clarifications: [], retry: false, category: '', persisted: true, started: Date.now(), promise: null };
  const promise = settle(job, work);
  job.promise = promise;
  jobs.set(id, job);
  retain(promise);
  return job;
}

// On Vercel the response returns before the model finishes. waitUntil keeps this
// invocation alive up to the function's maxDuration. A long-running Node process
// keeps the promise either way. A missing package is not an error.
function retain(promise) {
  import('@vercel/functions').then((mod) => {
    if (typeof mod.waitUntil !== 'function') return;
    try { const kept = mod.waitUntil(promise); if (kept && typeof kept.catch === 'function') kept.catch(() => undefined); }
    catch { /* A long-running Node process keeps the promise without waitUntil. */ }
  }).catch(() => undefined);
}

export function runResolution(key, work) {
  const id = String(key || '').slice(0, 200);
  const current = jobs.get(id);
  if (current?.status === 'ready' && current.recipe) return Promise.resolve(current);
  if (current?.promise && (current.status === 'queued' || current.status === 'resolving' || current.status === 'validating')) return current.promise;
  const job = { key: id, status: 'resolving', recipe: null, error: '', clarifications: [], retry: false, category: '', persisted: true, started: Date.now(), promise: null };
  const promise = settle(job, work);
  job.promise = promise;
  jobs.set(id, job);
  return promise;
}

function settle(job, work) {
  return Promise.resolve().then(() => { if (job.status === 'queued') job.status = 'resolving'; return work(job); }).then((result) => {
    job.status = result?.status || 'failed';
    job.recipe = result?.recipe || null;
    job.error = result?.error || '';
    job.clarifications = result?.clarifications || [];
    job.retry = Boolean(result?.retry);
    job.category = result?.category || '';
    job.persisted = result?.persisted !== false;
    return job;
  }).catch((error) => {
    job.status = 'failed';
    job.error = error?.message || 'The recipe could not be prepared.';
    job.retry = true;
    // A failed save is a storage problem on every path, not a recipe-service problem.
    job.category = error?.category || (error?.status === 507 || /could not be saved|no space|enospc/i.test(job.error) ? 'storage' : 'provider');
    job.clarifications = error?.clarifications || [];
    return job;
  }).finally(() => { job.promise = null; });
}

export function clearResolutions() {
  jobs.clear();
}
