// Recipe time comes from what the recipe writes. A catalog recipe states prep, cook, and wait
// (soaking, marinating, resting) separately; any other recipe is checked against the durations its
// own steps name, so a total is never shorter than the steps it describes.

const UNIT = { second: 1 / 60, sec: 1 / 60, minute: 1, min: 1, hour: 60, hr: 60 };
const WORDS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, eight: 8, ten: 10, twelve: 12, half: 0.5 };

function number(token) {
  const text = String(token || '').toLowerCase();
  if (WORDS[text] != null) return WORDS[text];
  return Number(text);
}

// The longest single duration a step names, in minutes. "5 to 7 minutes" counts as 7,
// "1 hour 15 minutes" as 75, "overnight" as 8 hours. Steps with no duration return 0.
export function stepMinutes(step) {
  const text = String(step || '').toLowerCase()
    .replace(/\b(an?|one) hour and a half\b|\b1\.5 hours?\b|\b1 1\/2 hours?\b/g, '90 minutes')
    .replace(/\bhalf an hour\b/g, '30 minutes');
  if (/\bovernight\b/.test(text)) return 480;
  const pattern = /(\d+(?:\.\d+)?|an?|one|two|three|four|five|six|eight|ten|twelve|half)(?:\s*(?:to|-|–|or)\s*(\d+(?:\.\d+)?))?\s*(hours?|hrs?|minutes?|mins?|seconds?|secs?)\b(?:\s*(?:and\s*)?(\d+)\s*(minutes?|mins?))?/g;
  let best = 0;
  let match;
  while ((match = pattern.exec(text))) {
    const unit = UNIT[match[3].replace(/s$/, '')] || 0;
    const low = number(match[1]);
    const high = match[2] ? Number(match[2]) : low;
    let total = (Number.isFinite(high) ? high : 0) * unit;
    if (match[4]) total += Number(match[4]);
    best = Math.max(best, total);
  }
  return Math.round(best);
}

// Soaking, marinating, proving, and resting name waiting time that a cook must plan around.
const WAITING = /\b(soak|marinat|proof|chill|refrigerat)|\bprov(e|ing)\b|\brest(s|ing)?\b(?!\s+of)|\blet (it|the dough) rise\b/i;

// A step that happens "while" another runs adds no time of its own.
function alongside(step) {
  return /^\s*(while|meanwhile|as )/i.test(step);
}

function sumSteps(steps, named) {
  return named.reduce((sum, value, index) => sum + (alongside(steps[index]) ? 0 : value), 0);
}

function hasUnnamedWait(steps, named) {
  return steps.some((step, index) => {
    // "Chilled butter" and "the rest of the salt" are not waiting steps.
    const text = step
      .replace(/\b(?:was|already|previously)\s+(?:refrigerated|chilled)\b/gi, '')
      .replace(/\bchilled\b/gi, '')
      .replace(/\bdip\b[^.!?]*?\buntil (?:it is )?soaked\b/gi, '')
      .replace(/\bthe rest (?:of|on top|underneath|on the side)\b/gi, '');
    return WAITING.test(text) && !named[index];
  });
}

export function timingOf(recipe) {
  const steps = (recipe?.steps || []).map((step) => String(step || ''));
  const named = steps.map(stepMinutes);
  const fromSteps = sumSteps(steps, named);
  const stated = Number(recipe?.minutes) || 0;
  if (recipe?.prepMinutes != null && recipe?.cookMinutes != null) {
    const prep = Number(recipe.prepMinutes) || 0;
    const cook = Number(recipe.cookMinutes) || 0;
    const wait = Number(recipe.waitMinutes) || 0;
    // A written split that is shorter than its own steps is not trusted; the steps decide below.
    if (prep + cook + wait >= fromSteps) return { minutes: prep + cook + wait, prepMinutes: prep, cookMinutes: cook, waitMinutes: wait, waitNote: recipe.waitNote || '', timeSource: 'written', stepMinutes: named };
  }
  const unnamedWait = hasUnnamedWait(steps, named);
  if (stated && stated >= fromSteps) {
    return { minutes: stated, timeSource: 'stated', timeNote: unnamedWait ? 'A step asks you to soak, marinate, or rest without saying for how long. That time is not in the total.' : '', stepMinutes: named };
  }
  if (fromSteps) {
    return { minutes: fromSteps, timeSource: 'steps', timeNote: `The written total${stated ? ` (${stated} min)` : ''} was shorter than the times named in the steps, so this is what the steps add up to. Prep may add more.`, stepMinutes: named };
  }
  return { minutes: stated, timeSource: stated ? 'stated' : 'unknown', timeNote: stated ? '' : 'No time is written for this recipe.', stepMinutes: named };
}

export function withTiming(recipe) {
  return { ...recipe, ...timingOf(recipe) };
}

// Problems an editor should fix: a total shorter than its steps, or waiting time with no length.
export function timingIssues(recipe) {
  const issues = [];
  const steps = (recipe?.steps || []).map((step) => String(step || ''));
  const named = steps.map(stepMinutes);
  const fromSteps = sumSteps(steps, named);
  const total = recipe?.prepMinutes != null
    ? (Number(recipe.prepMinutes) || 0) + (Number(recipe.cookMinutes) || 0) + (Number(recipe.waitMinutes) || 0)
    : Number(recipe?.minutes) || 0;
  if (total && fromSteps > total) issues.push(`The total time (${total} min) is shorter than the ${fromSteps} minutes the steps name.`);
  if (hasUnnamedWait(steps, named)) issues.push('A step asks for soaking, marinating, or resting without saying how long.');
  return issues;
}
