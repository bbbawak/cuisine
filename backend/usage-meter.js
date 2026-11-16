// Usage and latency for the AI Chef routes, kept without keeping people.
// - A caller is counted through a hash salted per process, so the same person is one caller today and nobody tomorrow.
//   Neither the summary nor the log line holds an account id, an address, a question, a pantry or any audio.
// - Counts and timings are per route per day, in memory. A serverless instance forgets them when it stops, so this is a
//   live view for one instance, not a ledger. Cost per session needs the provider's own usage report; `units` only counts
//   what the route itself can count (for voice, the number of sessions started).
import crypto from 'node:crypto';

const salt = crypto.randomBytes(16).toString('hex');
const METERED = [
  ['/agent/cook', 'chef.plan'], ['/chef/action', 'chef.action'], ['/chef/photo', 'chef.photo'], ['/agent', 'chef.agent'],
  ['/assistant/message', 'chef.chat'], ['/voice/realtime', 'voice.session'], ['/voice/tts', 'voice.tts'], ['/voice/stt', 'voice.stt'],
  ['/cook-sessions', 'cook.session'],
];
const days = new Map();
const MAX_SAMPLES = 400;

export function meteredRoute(path) {
  const hit = METERED.find(([prefix]) => path === prefix || path.startsWith(`${prefix}/`));
  return hit ? hit[1] : '';
}

const day = (now) => new Date(now).toISOString().slice(0, 10);

export function recordUsage({ route, who = '', ms = 0, ok = true, units = 0, now = Date.now() }) {
  if (!route) return;
  const key = `${day(now)}|${route}`;
  let row = days.get(key);
  if (!row) {
    row = { day: day(now), route, calls: 0, errors: 0, units: 0, samples: [], callers: new Set() };
    days.set(key, row);
    // Keep three days. Older rows are dropped, so memory stays flat.
    for (const [old, value] of days) if (value.day < day(now - 3 * 86400000)) days.delete(old);
  }
  row.calls += 1;
  if (!ok) row.errors += 1;
  row.units += Number(units) || 0;
  row.samples.push(Math.max(0, Math.round(ms)));
  if (row.samples.length > MAX_SAMPLES) row.samples.shift();
  if (who) row.callers.add(crypto.createHash('sha256').update(`${salt}:${who}`).digest('hex').slice(0, 12));
}

const percentile = (values, p) => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];
};

export function usageSummary(now = Date.now()) {
  return [...days.values()].filter((row) => row.day === day(now)).map((row) => ({
    route: row.route, day: row.day, calls: row.calls, errors: row.errors, callers: row.callers.size, units: row.units,
    p50Ms: percentile(row.samples, 50), p95Ms: percentile(row.samples, 95), maxMs: row.samples.length ? Math.max(...row.samples) : null,
  })).sort((a, b) => a.route.localeCompare(b.route));
}

export function resetUsage() { days.clear(); }

// Express middleware. Reads the actor after the request finishes, so account routes are counted under their own caller.
export function usageMiddleware() {
  return (req, res, next) => {
    const route = meteredRoute(req.path);
    if (!route) return next();
    const started = Date.now();
    res.on('finish', () => {
      const who = req.actor?.id || req.socket?.remoteAddress || '';
      recordUsage({ route, who, ms: Date.now() - started, ok: res.statusCode < 400, units: Number(res.locals?.usageUnits) || (route === 'voice.session' && res.statusCode < 400 ? 1 : 0) });
    });
    next();
  };
}
