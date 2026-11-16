// "25 min", "1 h 45 min", "10 h 35 min". Zero or missing reads as an empty string so callers can filter it out.
export function formatMinutes(minutes?: number | null) {
  const total = Math.round(Number(minutes) || 0);
  if (total <= 0) return '';
  if (total < 60) return `${total} min`;
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

const UNIT: Record<string, number> = { hour: 60, hr: 60, minute: 1, min: 1 };
const WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, eight: 8, ten: 10, twelve: 12 };

// The longest duration a step names, in minutes, matching backend/timing.js: "5 to 7 minutes" is 7,
// "1 hour 15 minutes" is 75, "half an hour" is 30. Overnight and unnamed waits return null; no timer is guessed.
export function stepMinutes(step: string) {
  const text = String(step || '').toLowerCase()
    .replace(/\b(an?|one) hour and a half\b|\b1\.5 hours?\b|\b1 1\/2 hours?\b/g, '90 minutes')
    .replace(/\bhalf an hour\b/g, '30 minutes');
  if (/\bovernight\b/.test(text)) return null;
  const pattern = /(\d+(?:\.\d+)?|an?|one|two|three|four|five|six|eight|ten|twelve)(?:\s*(?:to|-|–|or)\s*(\d+(?:\.\d+)?))?\s*(hours?|hrs?|minutes?|mins?)\b(?:\s*(?:and\s*)?(\d+)\s*(?:minutes?|mins?))?/g;
  let best = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text))) {
    const unit = UNIT[match[3].replace(/s$/, '')] || 0;
    const low = WORDS[match[1]] ?? Number(match[1]);
    const high = match[2] ? Number(match[2]) : low;
    best = Math.max(best, (Number.isFinite(high) ? high : 0) * unit + (match[4] ? Number(match[4]) : 0));
  }
  return best ? Math.round(best) : null;
}

// Active kitchen time for lists and shelves. Long soaks stay off the badge.
export function listMinutes(recipe: { minutes?: number | null; prepMinutes?: number | null; cookMinutes?: number | null; waitMinutes?: number | null }) {
  const wait = Number(recipe.waitMinutes) || 0;
  const written = Number(recipe.minutes) || 0;
  if (!written) return 0;
  const active = (Number(recipe.prepMinutes) || 0) + (Number(recipe.cookMinutes) || 0);
  if (wait >= 120 && active > 0) return active;
  return written;
}

// Keep active preparation separate from passive waiting. Never infer overnight duration.
export function cardTime(recipe: { minutes?: number; prepMinutes?: number; cookMinutes?: number; waitMinutes?: number; waitNote?: string }) {
  const wait = Number(recipe.waitMinutes) || 0;
  const written = Number(recipe.minutes) || 0;
  if (!written) return '';
  const active = (Number(recipe.prepMinutes) || 0) + (Number(recipe.cookMinutes) || 0) || Math.max(0, written - wait);
  if (wait >= 120 && active > 0) {
    return `${formatMinutes(active)} active · plus overnight soak`;
  }
  if (!wait) return formatMinutes(written);
  return `${formatMinutes(written)} total · ${formatMinutes(active) || 'Not listed'} active`;
}
