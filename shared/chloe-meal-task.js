import { readCookRequest } from './cook-agent.js';
import { cuisinePlace } from './world.js';
import { foldText } from './search-text.js';

export function mealPlanningIntent(message) {
  const text = foldText(message).replace(/^(?:hey )?chloe /, '');
  if (!/^(?:what (?:do you think )?(?:i should|we should|should i|should we|can i|could i) (?:make|cook|eat)|help me (?:decide|pick|choose) (?:what to (?:make|cook|eat)|dinner|lunch|breakfast))\b/.test(text)) return '';
  return text.match(/\b(?:today|tonight|tomorrow|next week|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/)?.[0] || '';
}

export function mealTaskOptions(options) {
  return (Array.isArray(options) ? options : []).filter(option => option?.id && option?.title).slice(0, 3)
    .map(({ id, title, minutes, why }) => ({ id, title, minutes, why }));
}

export function selectMealOption(message, task) {
  const options = task?.options || [];
  const text = foldText(message);
  if (!text || /\b(?:don t|do not|skip|instead of|not the)\b/.test(text)) return null;
  const ordinal = text.match(/^(?:i ll take |let s do |let s make )?(?:the )?(first|second|third)(?: one)?$/);
  if (ordinal) return options[['first', 'second', 'third'].indexOf(ordinal[1])] || null;
  const picks = options.filter(option => {
    const title = foldText(option.title);
    return text === title || text.includes(' ' + title) || text.startsWith(title + ' ');
  });
  if (picks.length === 1) return picks[0];
  const kind = text.match(/\b(?:this|that|the) (soup|stew|salad|sandwich)\b/)?.[1];
  if (!kind) return null;
  const related = options.filter(option => foldText(option.title).split(' ').includes(kind));
  return related.length === 1 ? related[0] : null;
}

export function mealTaskAllowsPreview(task, preview) {
  if (!task || !preview || preview.name !== 'update_shopping_list') return true;
  return task.recipeId === preview.recipeId && (!task.revision || task.revision === preview.recipeRevision) &&
    (!task.servings || task.servings === preview.servings);
}

export function mealFamily(title) {
  const name = foldText(title);
  return name.match(/\b(stir fry|fried rice|fried noodles|pasta|risotto|omelette|ramen|sushi)\b/)?.[0] || '';
}

function uniqueRejected(rows) {
  const seen = new Set();
  return (Array.isArray(rows) ? rows : []).filter((item) => {
    const id = String(item?.id || '');
    if (!id || seen.has(id)) return false;
    seen.add(id);
    return Boolean(item?.title);
  }).map(({ id, title }) => ({ id, title: String(title) })).slice(-18);
}

/** Cuisine label for speech / cards. Japan → Japanese. */
export function mealCuisineLabel(cuisine = '', fallback = '') {
  const name = String(cuisine || fallback || '').trim();
  if (!name) return '';
  if (/^japan$/i.test(name)) return 'Japanese';
  return name;
}

/** Compact meal phrase: "Japanese late lunch", "dinner", etc. */
export function mealDecisionLabel(task = {}) {
  const cuisine = mealCuisineLabel(task.cuisine);
  const meal = task.lateLunch ? 'late lunch' : String(task.meal || '').trim();
  return [cuisine, meal].filter(Boolean).join(' ');
}

/**
 * Honest kitchen aside after a real My Kitchen lookup.
 * stocked / unlogged = lookup succeeded; unavailable = do not claim a check.
 * @param {string} status
 * @param {{ready?: boolean, missing?: Array<{name: string} | string>}} [review]
 */
export function mealKitchenAside(status, { ready = false, missing = [] } = {}) {
  if (status === 'stocked') {
    if (ready) return ' Your logged ingredients cover it.';
    if (missing.length) {
      const names = missing.slice(0, 3).map((item) => typeof item === 'string' ? item : item.name).filter(Boolean);
      return ` Your list may need ${names.join(', ')}${missing.length > 3 ? ', and a few more items' : ''}.`;
    }
    return '';
  }
  if (status === 'unlogged') return ' There’s nothing logged in My Kitchen yet.';
  return ' I couldn’t verify your kitchen inventory.';
}

/** Welcome shortcut copy — never claim a kitchen check unless lookup succeeded with stock. */
export function welcomeKitchenLine(status, fallback = '') {
  return status === 'stocked' ? 'I checked My Kitchen. Want a meal that uses what you have?' : fallback;
}

/** Spoken / transcript line for a delegated one-dish pick. */
export function mealRecommendationLine({
  task = {},
  title = '',
  minutes = null,
  kitchenAside = '',
  resume = false,
  kitchenKnown = false,
} = {}) {
  const label = mealDecisionLabel(task);
  const time = minutes ? ` It takes about ${minutes} minutes.` : '';
  const aside = resume && kitchenKnown ? '' : kitchenAside;
  const follow = resume
    ? (kitchenKnown || task.kitchenChecked
      ? ' Want me to walk you through it?'
      : ' Want me to check what you have or walk you through it?')
    : '';
  if (resume) {
    const lead = label ? `${label}, and I’ll pick this time.` : 'I’ll pick this time.';
    return `I’m here. ${lead} I’d make ${title}.${time}${aside}${follow}`.replace(/\s+/g, ' ').trim();
  }
  return `${label ? `${label}. ` : ''}I’d make ${title}.${time}${aside}${follow}`.replace(/\s+/g, ' ').trim();
}

/**
 * Persist delegated pick-one state across voice, typing, and reconnect.
 * Greeting with an active decision resumes (fresh pick), never restarts the open.
 */
export function mealDecision(message, previous, greeting = false) {
  const words = foldText(message).replace(/^(?:hey )?chloe /, '');
  const current = previous?.delegated ? previous : null;
  const pick = /\b(?:pick|choose|decide on|find me) (?:(?:a |an |my )?(?:[\p{L}]+ ){0,4}(?:meal|dinner|lunch|breakfast)(?=\b)|for (?:me|us)\b)/u.test(words)
    && !/\bpick something else\b/.test(words);
  const explicitDinner = /^plan dinner (?:for )?tonight$/.test(words);
  const reject = /\b(?:same thing|pick something else|something different|don t want (?:that|this)|you keep picking|not that one)\b/.test(words);
  const lateLunch = /\b(?:late lunch|(?:2|two) (?:in the )?afternoon.{0,40}(?:why|dinner)|why.{0,40}dinner.{0,40}afternoon)\b/.test(words);
  const parsed = readCookRequest(String(message || '').replace(/’/g, "'"));
  const correction = /^actually\b/.test(words);
  const onlySkillet = /\b(?:i |we )?(?:only have|just have|have only) (?:a |one |the )?(?:skillet|frying pan)\b/.test(words);
  const cuisineWords = words.match(/^(?:no )?(?:let s (?:make|have|cook)|make it|i want) (?:something )?([\p{L} ]{2,35})$/u)?.[1];
  const cuisine = cuisineWords ? cuisinePlace(cuisineWords)?.name || ''
    : pick || correction ? parsed.place?.name || '' : '';
  const hasLimits = Boolean(parsed.minutes || parsed.diets.length || parsed.gearMissing.length || onlySkillet);
  if (!(pick || explicitDinner || (current && (reject || lateLunch || cuisine || greeting || hasLimits || (correction && parsed.meal))))) return null;
  const meal = explicitDinner ? 'dinner' : lateLunch ? 'lunch'
    : (pick || correction) && parsed.meal ? parsed.meal : current?.meal || '';
  const equipment = onlySkillet ? 'skillet' : current?.equipment || '';
  const gearMissing = [...new Set([...(current?.gearMissing || []), ...parsed.gearMissing])];
  const bumpRejected = reject || cuisine || lateLunch || Boolean(greeting && current);
  const rejected = bumpRejected
    ? uniqueRejected([...(current?.rejected || []), ...(current?.options || [])])
    : uniqueRejected(current?.rejected || []);
  return {
    delegated: true,
    meal,
    lateLunch: lateLunch || (meal === 'lunch' && Boolean(current?.lateLunch)),
    cuisine: explicitDinner ? (cuisine || '') : (cuisine || current?.cuisine || ''),
    rejected,
    equipment,
    gearMissing,
    minutes: parsed.minutes || current?.minutes || null,
    diets: [...new Set([...(current?.diets || []), ...parsed.diets])],
    servings: parsed.servings || current?.servings || null,
    kitchenChecked: Boolean(current?.kitchenChecked),
    resume: Boolean(greeting && current),
  };
}
