import { foldText } from './search-text.js';
import { weatherMealAsk } from './chloe-turn-repair.js';

/** A dropped voice link inside this window resumes the same task. */
export const SESSION_GAP_MS = 8 * 60 * 1000;

export function resumeAfterDisconnect(session = {}, elapsedMs = 0) {
  const active = Boolean(session.mealTask || session.activeRecipeId || session.pendingGrocery || session.returnTo || (session.allergies || []).length);
  if (!active) return { resume: false, say: 'Voice disconnected. Tap to reconnect and pick up here.' };
  const elapsed = Number(elapsedMs) || 0;
  if (elapsed <= SESSION_GAP_MS) {
    return { resume: true, say: 'I’m back. We’re still on the same task, with the same restrictions.' };
  }
  return { resume: true, say: 'That gap was longer than eight minutes. I still have the task and your restrictions. Tell me if you want to continue.' };
}

/**
 * A hello is not a dropped voice link. The resume sentence is only for an actual disconnect,
 * even when a dinner and a cook are already saved.
 */
export function spokenGreetingContext({ disconnected = false, session = {}, elapsedMs = 0 } = {}) {
  if (!disconnected) return '';
  const resumed = resumeAfterDisconnect(session, elapsedMs);
  return resumed.resume ? resumed.say : '';
}

const US_STATES = ['district of columbia', 'new hampshire', 'new jersey', 'new mexico', 'new york', 'north carolina', 'north dakota', 'rhode island', 'south carolina', 'south dakota', 'west virginia', 'alabama', 'alaska', 'arizona', 'arkansas', 'california', 'colorado', 'connecticut', 'delaware', 'florida', 'georgia', 'hawaii', 'idaho', 'illinois', 'indiana', 'iowa', 'kansas', 'kentucky', 'louisiana', 'maine', 'maryland', 'massachusetts', 'michigan', 'minnesota', 'mississippi', 'missouri', 'montana', 'nebraska', 'nevada', 'ohio', 'oklahoma', 'oregon', 'pennsylvania', 'tennessee', 'texas', 'utah', 'vermont', 'virginia', 'washington', 'wisconsin', 'wyoming'];

function namedForecastPlace(text) {
  const located = text.match(/\b(?:in|near|around|for)\s+([a-z][a-z' -]{1,48})$/);
  if (!located || /\b\d{5}\b/.test(text)) return { place: '', region: '' };
  const tail = located[1].trim();
  if (/^(?:my city|my town|my area|here|nearby)$/.test(tail)) return { place: '', region: '' };
  const state = US_STATES.find((name) => tail === name || tail.endsWith(` ${name}`));
  if (!state) return { place: tail, region: '' };
  return { place: tail.slice(0, tail.length - state.length).trim(), region: state };
}

export function weatherZipFollowUp(message, previousReply = '') {
  if (!/^Which US ZIP code should I check for/i.test(previousReply)) return '';
  const text = foldText(message).replace(/^(?:okay|ok|yeah|yep|yes) /, '');
  return text.match(/^(?:(?:check|use|try|its|my zip(?: code)? is) )?(?:zip(?: code)? )?(\d{5})(?: please)?$/)?.[1] || '';
}

/** A weather question during pantry or a meal does not replace that task. */
export function topicAside(message, session = {}, previousReply = '') {
  let text = foldText(message);
  const followUpZip = weatherZipFollowUp(message, previousReply);
  if (followUpZip) {
    text = 'weather ' + (/tomorrow/i.test(previousReply) ? 'tomorrow ' : '') + followUpZip;
  }
  const clock = (followUpZip ? foldText(previousReply) : text).match(/\bat (1[0-2]|0?[1-9])(?::| )?(?:00 )?(a ?m|p ?m)\b/);
  const hour = clock ? Number(clock[1]) % 12 + (clock[2][0] === 'p' ? 12 : 0) : null;
  const tomorrow = /\btomorrow\b/.test(text);
  const time = hour === null ? '' : ` at ${hour % 12 || 12} ${hour < 12 ? 'a.m.' : 'p.m.'}`;
  if (weatherMealAsk(message)) return null;
  if (!/\b(?:weather|forecast|raining|is it rain|temperature (?:outside|in my city)|how (?:hot|cold|warm) is it outside)\b/.test(text)) return null;
  const cooking = Boolean(session.mealTask || session.activeRecipeId || session.returnTo === 'pantry' || /\bpantry\b/.test(String(session.goal || '')));
  const located = namedForecastPlace(text);
  return {
    kind: 'weather',
    returnTo: cooking ? (session.returnTo || (session.mealTask || session.activeRecipeId ? 'meal' : 'pantry')) : session.returnTo || null,
    unsupportedPeriod: /\b(?:yesterday|last week|next week|tonight|weekend|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/.test(text),
    tomorrow,
    hour,
    zip: text.match(/\b\d{5}\b/)?.[0] || '',
    place: located.place,
    region: located.region,
    say: time ? `Which US ZIP code should I check for the forecast ${tomorrow ? 'tomorrow' : 'today'}${time}?`
      : tomorrow ? 'Which US ZIP code should I check for tomorrow’s forecast?' : 'Which US ZIP code should I check for the forecast?',
  };
}

export function returnFromAside(message, session = {}) {
  const text = foldText(message);
  if (!session.returnTo) return null;
  if (!/\b(?:back to|^(?:okay |ok )?continue$|^what can i make$)\b/.test(text)) return null;
  if (session.returnTo === 'pantry') {
    return { kind: 'pantry', say: 'Back to the pantry. I’ll use what you have saved.' };
  }
  return { kind: 'meal', say: 'Back to the meal we were on.' };
}

/**
 * Fine salt for one steak, both sides together.
 * About 1/4 teaspoon per 8 ounces when it is about an inch thick. Half of that when it is thin.
 */
export function steakSaltMeasure(message) {
  const text = foldText(message);
  if (/\d\s*\/\s*\d|\d\s*(?:to|–|-)\s*\d|[½¼¾]/i.test(message)) return null;
  const amount = String(message).match(/\b(\d+(?:\.\d+)?)[\s-]*(?:ounces?|oz)\b/i);
  if (/\b(?:coarse|flaky|kosher|seasoned|salted)\b/.test(text)) return null;
  if (!amount) return null;
  const ounces = Number(amount[1]);
  if (!Number.isFinite(ounces) || ounces <= 0 || ounces > 64) return null;
  const thin = /\bthin\b/.test(text);
  const thick = /\b(?:inch|finger thick|thick)\b/.test(text);
  if (!thin && !thick) return null;
  const perEight = thin && !thick ? 0.125 : 0.25;
  const teaspoons = Math.round((ounces / 8) * perEight * 4) / 4;
  if (!teaspoons) return null;
  const label = teaspoons === 0.25 ? '1/4 teaspoon' : teaspoons === 0.5 ? '1/2 teaspoon' : teaspoons === 0.75 ? '3/4 teaspoon' : teaspoons === 1 ? '1 teaspoon' : `${teaspoons} teaspoons`;
  return {
    ounces,
    thickness: thin && !thick ? 'thin' : 'about an inch thick',
    teaspoons,
    say: `Use ${label} of fine salt for both sides of this ${ounces} ounce steak, ${thin && !thick ? 'thin' : 'about an inch thick'}. Add a few grinds of black pepper. That is a starting measure for this size, not a guess, and it does not tell you the steak is safe to eat.`,
  };
}

export function foodSafetyReply(message) {
  const text = foldText(message);
  // USFA cooking fire guidance: https://www.usfa.fema.gov/prevention/home-fires/prevent-fires/cooking/
  if (/\b(?:something is burning|(?:my|the) (?:pan|stove|oven|kitchen|oil|food) (?:is |has caught )?(?:on fire|burning|smoking)|(?:there is|i see|i smell) (?:a fire|smoke))\b/.test(text)) return 'Stop cooking and switch off the heat if you can do so safely. For a small pan grease fire, slide a lid over it if safe; do not move the pan or use water. If there is spreading fire or you cannot safely control it, get outside and call emergency services.';
  if (/\b(?:chicken|turkey|poultry)\b/.test(text) && /\b(?:only|inside|internal|thermometer)\b/.test(text) && /\b(?:1[0-5]\d|16[0-4])\s*(?:f|fahrenheit)\b/.test(text)) return 'Do not serve it yet. Lower the heat if the outside is browning too quickly and keep cooking until the thickest part reaches 165°F (74°C).';
  const asks = /\b(?:is it safe|is this safe|looks? done|is this done|can i eat this|is it cooked)\b/.test(text);
  const appearance = /\b(?:look|looks|photo|picture|color|colour|pink|smell)\b/.test(text);
  if (/\b(?:chicken|turkey|poultry)\b/.test(text) && /\b(?:raw inside|raw in the middle|undercooked|pink inside)\b/.test(text)) return 'Keep cooking. If the outside is browning too fast, lower the heat. Check the thickest part with a food thermometer, away from bone, and cook to 165°F (74°C).';
  if (!asks || !appearance) return '';
  if (/\bsteak\b/.test(text)) return 'I can’t call it safe from appearance. For a whole beef steak, check for at least 145°F (63°C) in the thickest part, then rest it for at least three minutes.';
  return 'I can’t call it safe from how it looks, smells, or from a photo. Poultry and leftovers need 74°C / 165°F in the thickest part. For another food, tell me what you’re cooking.';
}

export function toolFailureReply(tool, kept = '') {
  const name = String(tool || 'step').slice(0, 80);
  const still = kept ? ` ${kept}` : '';
  return `${name} didn’t confirm. Please check the result before trying again.${still}`;
}

/** Turns Chloe must hear even when the room audio looks like background. */
export function isProductionCookTurn(message) {
  const text = foldText(message);
  if (!text) return false;
  if (/\bwhat s the weather\b|\bhow s the weather\b|\bis it raining\b|\bweather outside\b/.test(text)) return true;
  if (foodSafetyReply(message)) return true;
  if (steakSaltMeasure(message)) return true;
  if (/\bback to (?:the )?(?:pantry|meal)\b/.test(text)) return true;
  if (/^(?:wait|stop|hold on)\b/.test(text)) return true;
  return false;
}

/** A new cook request replaces an in-flight reply. Her own echo does not. */
export function interruptionReplaces(next, { echo = false } = {}) {
  if (echo) return false;
  const text = foldText(next);
  if (!text) return false;
  return /\b(?:wait|stop|hold on|actually|weather|pantry|how much|is it safe|kroger|cart)\b/.test(text);
}
