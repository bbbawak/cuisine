// Cook sessions kept for a signed-in cook, so a cook can pick a recipe back up on another device.
// What is stored: one row per cook and recipe, holding the step, the steps marked done, the servings, the ingredients marked
// prepared, timers (label and absolute end time), screen preferences, the cooking mode, and timestamps. For the AI Chef it also holds
// what the cook reported about the food as short coded answers (for example grain=firm), thermometer readings in Celsius, swaps and
// adjustments the cook confirmed, safety warnings raised, and a short list of events. The rows expire after 30 days.
// What is never stored: audio or transcripts, photos or anything seen in a photo beyond the coded answer, the pantry, allergies,
// or free text the cook said to the assistant.
// The device copy stays the source of truth while offline. This copy is only for resuming elsewhere.
import crypto from 'node:crypto';

export const SESSION_LIMITS = { perAccount: 10, retentionDays: 30, maxBytes: 16000, steps: 80, timers: 12, prepared: 60, observations: 40, temperatures: 12, substitutions: 10, adjustments: 10, warnings: 10, history: 40 };
const ID = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}$/;
const STATUS = ['active', 'completed', 'abandoned'];
const UNITS = ['written', 'metric', 'us'];
const MODES = ['guided', 'ask', 'coach'];
const CODE = /^[a-z0-9][a-z0-9_-]{0,29}$/i;
const EVENTS = ['start', 'next', 'back', 'goto', 'timer', 'observe', 'temperature', 'photo', 'mode', 'hazard', 'pause', 'resume', 'finish'];
const stamp = (value) => (Number.isFinite(Number(value)) && Number(value) > 0 ? Math.floor(Number(value)) : 0);
const clip = (value, max) => String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const int = (value, min, max, fallback) => { const n = Math.floor(Number(value)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback; };

// Anything not listed here is dropped, so a hostile or oversized body cannot carry extra data into the table.
export function cleanSession(raw, { recipeId = '', now = Date.now() } = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, error: 'The cook session must be an object.' };
  const id = String(raw.recipeId || recipeId || '');
  if (!ID.test(id)) return { ok: false, error: 'The recipe id is not valid.' };
  if (recipeId && id !== recipeId) return { ok: false, error: 'The recipe id does not match.' };
  const status = STATUS.includes(raw.status) ? raw.status : 'active';
  const timers = (Array.isArray(raw.timers) ? raw.timers : []).slice(0, SESSION_LIMITS.timers).map((timer) => ({
    id: clip(timer?.id, 80),
    label: clip(timer?.label ?? timer?.purpose, 60),
    endsAt: Number.isFinite(Number(timer?.endsAt)) && Number(timer.endsAt) > 0 ? Math.floor(Number(timer.endsAt)) : null,
    remaining: Number.isFinite(Number(timer?.remaining)) && Number(timer.remaining) >= 0 ? Math.min(86400, Math.floor(Number(timer.remaining))) : null,
    running: timer?.running !== false,
  })).filter((timer) => timer.id);
  const stepOf = (value) => int(value, 0, SESSION_LIMITS.steps - 1, 0);
  const list = (value, max) => (Array.isArray(value) ? value : []).slice(0, max);
  const session = {
    sessionId: ID.test(String(raw.sessionId || '')) ? String(raw.sessionId) : `cook-${crypto.randomBytes(8).toString('hex')}`,
    recipeId: id,
    title: clip(raw.title, 120),
    status,
    step: int(raw.step, 0, SESSION_LIMITS.steps - 1, 0),
    completedSteps: [...new Set((Array.isArray(raw.completedSteps) ? raw.completedSteps : []).filter((n) => Number.isInteger(n) && n >= 0 && n < SESSION_LIMITS.steps))].slice(0, SESSION_LIMITS.steps),
    servings: int(raw.servings, 1, 24, 0) || null,
    prepared: [...new Set((Array.isArray(raw.prepared) ? raw.prepared : []).map((name) => clip(name, 60)).filter(Boolean))].slice(0, SESSION_LIMITS.prepared),
    timers,
    preferences: { units: UNITS.includes(raw.preferences?.units) ? raw.preferences.units : 'written', detail: raw.preferences?.detail === 'short' ? 'short' : 'full' },
    mode: MODES.includes(raw.mode) ? raw.mode : 'guided',
    guidancePaused: raw.guidancePaused === true,
    // Coded answers only. A photo is never kept: "image" says an answer came from a picture, and nothing more.
    observations: list(raw.observations, SESSION_LIMITS.observations).map((entry) => ({ id: String(entry?.id || ''), option: String(entry?.option || ''), step: stepOf(entry?.step), at: stamp(entry?.at), source: entry?.source === 'image' ? 'image' : 'user' })).filter((entry) => CODE.test(entry.id) && CODE.test(entry.option)),
    temperatures: list(raw.temperatures, SESSION_LIMITS.temperatures).map((entry) => ({ c: Number(entry?.c), step: stepOf(entry?.step), at: stamp(entry?.at) })).filter((entry) => Number.isFinite(entry.c) && entry.c > -30 && entry.c < 260).map((entry) => ({ ...entry, c: Math.round(entry.c * 10) / 10 })),
    substitutions: list(raw.substitutions, SESSION_LIMITS.substitutions).map((entry) => clip(typeof entry === 'string' ? entry : entry && typeof entry === 'object' && entry.from && entry.to ? `${clip(entry.from, 35)} -> ${clip(entry.to, 35)}` : '', 80)).filter(Boolean),
    adjustments: list(raw.adjustments, SESSION_LIMITS.adjustments).map((entry) => clip(entry, 120)).filter(Boolean),
    warnings: list(raw.warnings, SESSION_LIMITS.warnings).map((entry) => ({ id: String(entry?.id || ''), step: stepOf(entry?.step), at: stamp(entry?.at) })).filter((entry) => CODE.test(entry.id)),
    history: list(raw.history, SESSION_LIMITS.history).map((entry) => ({ type: String(entry?.type || ''), step: stepOf(entry?.step), at: stamp(entry?.at) })).filter((entry) => EVENTS.includes(entry.type)),
    startedAt: int(raw.startedAt, 0, 8.64e15, now),
    updatedAt: now,
  };
  if (Buffer.byteLength(JSON.stringify(session)) > SESSION_LIMITS.maxBytes) return { ok: false, error: 'The cook session is too large.' };
  return { ok: true, session };
}

export function createCookSessions(db, { now = () => Date.now() } = {}) {
  const row = (record) => ({ ...record.payload, version: Number(record.version), status: record.status, updatedAt: new Date(record.updated_at).getTime() });
  const cutoff = () => new Date(now() - SESSION_LIMITS.retentionDays * 86400000).toISOString();
  return {
    // A lazy purge: every read for a cook removes that cook's sessions that nobody touched for 30 days.
    async list(accountId) {
      await db.query('delete from cuisine_cook_sessions where account_id=$1 and updated_at < $2', [accountId, cutoff()]);
      const rows = (await db.query('select payload,version,status,updated_at from cuisine_cook_sessions where account_id=$1 order by updated_at desc limit $2', [accountId, SESSION_LIMITS.perAccount])).rows;
      return rows.map(row);
    },
    async get(accountId, recipeId) {
      await db.query('delete from cuisine_cook_sessions where account_id=$1 and updated_at < $2', [accountId, cutoff()]);
      const found = (await db.query('select payload,version,status,updated_at from cuisine_cook_sessions where account_id=$1 and recipe_id=$2', [accountId, recipeId])).rows[0];
      return found ? row(found) : null;
    },
    // One row per cook and recipe, so two devices cannot start two sessions for the same dish. A write must name the version it
    // started from: if the other device saved first, this one is told (409) and nothing is overwritten.
    async put(accountId, recipeId, raw, baseVersion) {
      // One clock for the whole write: the stamp, the purge cutoff and the cleaned session all read the same `now`, so the order and
      // the 30-day purge cannot disagree with each other (the database's own now() once did, under a test clock).
      const at = now();
      const stamp = new Date(at).toISOString();
      const clean = cleanSession(raw, { recipeId, now: at });
      if (!clean.ok) return { status: 400, error: clean.error };
      const base = int(baseVersion, 0, 1e9, -1);
      if (base < 0) return { status: 400, error: 'Send the version this session started from, or 0 for a new one.' };
      return db.transaction(async ({ query }) => {
        const current = (await query('select payload,version,status,updated_at from cuisine_cook_sessions where account_id=$1 and recipe_id=$2', [accountId, recipeId])).rows[0];
        if ((current ? Number(current.version) : 0) !== base) return { status: 409, error: 'This cook was changed on another device.', current: current ? row(current) : null };
        if (!current) {
          const count = Number((await query('select count(*)::int as n from cuisine_cook_sessions where account_id=$1', [accountId])).rows[0].n);
          if (count >= SESSION_LIMITS.perAccount) await query('delete from cuisine_cook_sessions where account_id=$1 and recipe_id=(select recipe_id from cuisine_cook_sessions where account_id=$1 order by updated_at asc limit 1)', [accountId]);
          const payload = clean.session;
          const made = (await query('insert into cuisine_cook_sessions(account_id,recipe_id,session_id,status,payload,version,updated_at) values($1,$2,$3,$4,$5::jsonb,1,$6::timestamptz) on conflict(account_id,recipe_id) do nothing returning payload,version,status,updated_at', [accountId, recipeId, payload.sessionId, payload.status, JSON.stringify(payload), stamp])).rows[0];
          return made ? { status: 200, session: row(made) } : { status: 409, error: 'This cook was started on another device.' };
        }
        const payload = { ...clean.session, sessionId: current.payload.sessionId, startedAt: current.payload.startedAt };
        const saved = (await query('update cuisine_cook_sessions set status=$3,payload=$4::jsonb,version=version+1,updated_at=$6::timestamptz where account_id=$1 and recipe_id=$2 and version=$5 returning payload,version,status,updated_at', [accountId, recipeId, payload.status, JSON.stringify(payload), base, stamp])).rows[0];
        return saved ? { status: 200, session: row(saved) } : { status: 409, error: 'This cook was changed on another device.' };
      });
    },
    async remove(accountId, recipeId) {
      const result = await db.query('delete from cuisine_cook_sessions where account_id=$1 and recipe_id=$2', [accountId, recipeId]);
      return { status: 200, removed: Number(result.rowCount ?? result.affectedRows ?? 0) > 0 };
    },
  };
}
