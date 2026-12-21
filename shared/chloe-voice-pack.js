// Fifteen-phase voice pack. Lines describe what Chloe can actually do.
// A price, a cart write, a timer, or an inventory change is claimed only after a tool result.

import { applyDinnerAction } from './dinner-plan.js';
import { resolveCookDish } from './world.js';

function fold(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s$]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function title(word) {
  const value = String(word || '').trim();
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : '';
}

const SPOKEN_MINUTES = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fortyfive: 45, fifty: 50, sixty: 60,
};
const NUMBER = 'forty five|\\d{1,3}|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|one|two|three|four|five|six|seven|eight|nine|ten';
const NOT_A_TIMER = new Set(['the', 'and', 'for', 'start', 'timer', 'timers', 'minute', 'minutes', 'please', 'chloe', 'chef', 'hands', 'with']);

export function voiceFold(message) {
  let text = fold(message);
  let previous = '';
  while (text && text !== previous) {
    previous = text;
    text = text
      .replace(/^(?:um+|uh+|erm+|so|well|please) /, '')
      .replace(/^(?:hey |hi |ok |okay )?(?:chloe |chef )/, '')
      .trim();
  }
  return text.replace(/ please$/, '').replace(/\s+/g, ' ').trim();
}

function minutesOf(raw) {
  const token = String(raw || '').toLowerCase().replace(/\s+/g, '');
  if (!token) return null;
  if (/^\d+$/.test(token)) {
    const value = Number(token);
    return value >= 1 && value <= 180 ? value : null;
  }
  return SPOKEN_MINUTES[token] || null;
}

export function namedTimerRequest(message) {
  const text = voiceFold(message);
  if (!text || /^(?:should|could|can|do|would) i\b/.test(text)) return null;
  const started = text.match(/^(?:my hands are (?:wet|full|messy) )?(?:chloe )?(start\b.*)$/);
  const command = started ? started[1] : text;
  const namedFor = [...command.matchAll(new RegExp(`\\b([a-z]{3,24}) for (${NUMBER})(?: minutes?)?`, 'g'))]
    .filter((match) => !NOT_A_TIMER.has(match[1]));
  if (namedFor.length >= 2) {
    const start = namedFor.slice(0, 4).map((match) => {
      const minutes = minutesOf(match[2]);
      return { label: title(match[1]), seconds: minutes ? minutes * 60 : null };
    });
    return { start, dropped: Math.max(0, namedFor.length - start.length) };
  }
  const minuteFirst = [...command.matchAll(new RegExp(`\\b(${NUMBER}) minutes? ([a-z]{3,24}) timer`, 'g'))]
    .filter((match) => !NOT_A_TIMER.has(match[2]));
  if (minuteFirst.length >= 1 && /\btimer\b/.test(command)) {
    const start = minuteFirst.slice(0, 4).map((match) => {
      const minutes = minutesOf(match[1]);
      return { label: title(match[2]), seconds: minutes ? minutes * 60 : null };
    });
    return { start, dropped: Math.max(0, minuteFirst.length - start.length) };
  }
  const duration = `([a-z]{3,24}) for (${NUMBER})`;
  const pair = command.match(new RegExp(`^(?:start (?:timers? for )?)?${duration} minutes? and ${duration}(?: minutes?)?$`));
  if (pair && ![pair[1], pair[3]].some(label => NOT_A_TIMER.has(label))) {
    return { start: [[pair[1], pair[2]], [pair[3], pair[4]]].map(([label, time]) => ({
      label: title(label), seconds: minutesOf(time) ? minutesOf(time) * 60 : null,
    })) };
  }
  const timed = [...command.matchAll(new RegExp(`\\b(?:a |an |the )?([a-z]{3,24}) timer(?: for (${NUMBER})(?: minutes?)?)?`, 'g'))]
    .filter((match) => !NOT_A_TIMER.has(match[1]));
  if (/^start\b/.test(command) && timed.length >= 2) {
    const start = timed.slice(0, 4).map((match) => {
      const minutes = minutesOf(match[2]);
      return { label: title(match[1]), seconds: minutes ? minutes * 60 : null };
    });
    return { start, dropped: Math.max(0, timed.length - start.length) };
  }
  const cancel = command.match(/^(?:actually )?cancel (?:the )?([a-z]{3,24}) timer$/);
  if (cancel && !NOT_A_TIMER.has(cancel[1])) return { cancel: title(cancel[1]) };
  return null;
}

function resumeTimerDurations(text, previous) {
  const pending = previous?.pendingTimers?.start;
  if (!Array.isArray(pending) || pending.length < 2) return null;
  const piece = `(?:${NUMBER})(?: minutes?)?`;
  if (!new RegExp(`^(?:${piece})(?: and (?:${piece}))+$`).test(text)) return null;
  const minutes = [...text.matchAll(new RegExp(NUMBER, 'g'))].map((match) => minutesOf(match[0]));
  if (minutes.length !== pending.length || minutes.some((value) => !value)) return null;
  return {
    id: '09-timers',
    kind: 'timers',
    line: '',
    timers: {
      start: pending.map((timer, index) => ({ label: timer.label, seconds: minutes[index] * 60 })),
    },
  };
}

export function applyNamedTimers(plan, request, now = Date.now()) {
  if (!request?.start) return { plan, ok: false, error: 'Name the timers to start.' };
  if (request.start.some((timer) => !Number.isFinite(timer.seconds) || timer.seconds <= 0)) {
    const which = request.start.length === 2 ? 'either' : 'them';
    return { plan, ok: false, error: `How many minutes should each timer run? I won’t start ${which} until I have a time.` };
  }
  let current = plan || null;
  const started = [];
  for (const timer of request.start) {
    const step = applyDinnerAction(current, 'start_dinner_timer', timer, now);
    if (!step.result?.ok) {
      const already = /already running/i.test(step.result?.error || '');
      const snap = current ? applyDinnerAction(current, 'get_dinner_plan', {}, now) : null;
      return {
        plan: current,
        ok: false,
        error: already
          ? `A ${timer.label} timer is already running. I didn’t start another one, and I didn’t reset it.`
          : (step.result?.error || `I couldn’t start the ${timer.label} timer.`),
        started,
        timers: snap?.result?.timers || [],
      };
    }
    current = step.plan;
    started.push(timer.label);
  }
  const snap = applyDinnerAction(current, 'get_dinner_plan', {}, now);
  return { plan: snap.plan, ok: true, timers: snap.result.timers || [], started };
}

function weekSlots(previous) {
  return previous?.kind === 'week-plan' && previous.slots ? previous.slots : null;
}

export function budgetZipReply(message, previous) {
  return previous?.pack === '06-budget' && /^(?:zip(?: code)?\s+)?\d{5}[.!]?$/i.test(String(message || '').trim());
}

/**
 * @param {string} message
 * @param {Record<string, unknown> | null} [previous]
 */
export function packAsk(message, previous = null) {
  if (budgetZipReply(message, previous)) {
    return { id: '06-budget', kind: 'decide', packTool: 'constrained-meal', constraints: previous.constraints, query: 'beans rice', line: '' };
  }
  const text = voiceFold(message);
  if (!text) return null;
  const resumed = resumeTimerDurations(text, previous);
  if (resumed) return resumed;
  const dish = String(previous?.dish || previous?.pick || '').trim();
  const timers = namedTimerRequest(message);
  if (timers?.start) {
    const ready = timers.start.every((timer) => timer.seconds);
    const names = timers.start.map((timer) => timer.label).join(' and ');
    const held = timers.start.length === 2 ? 'either' : 'them';
    const extra = timers.dropped ? ' I can start four timers from one sentence. Say the rest next.' : '';
    return {
      id: '09-timers',
      packTool: ready ? '' : '',
      line: ready
        ? `I’ll start the ${names} timer${timers.start.length > 1 ? 's' : ''} only if the timer on this screen confirms them.${extra}`
        : `How many minutes should the ${names} timers run? I won’t start ${held} until I have a time.${extra}`,
      timers,
      kind: 'timers',
    };
  }
  if (timers?.cancel) {
    return {
      id: '09-cancel',
      line: `I’ll cancel the ${timers.cancel} timer only if a running timer with that name is on this screen. I won’t change any other timer.`,
      timers,
      kind: 'timers',
    };
  }
  if (text === 'something vegetarian for two no oven') {
    return {
      id: '01-narrow',
      packTool: 'constrained-meal',
      query: 'lentil soup',
      line: 'Vegetarian, two servings, no oven. I’ll only offer a published stovetop meal that keeps those limits.',
      constraints: { diet: 'vegetarian', guests: 2, gearMissing: 'oven', meal: previous?.constraints?.meal || 'dinner' },
    };
  }
  if (text === 'actually wednesday dinner') {
    return {
      id: '01-day',
      line: 'Wednesday dinner. I haven’t looked up a dish. Name one, or ask me to pick.',
      constraints: { meal: 'dinner', day: 'Wednesday' },
    };
  }
  if (text === 'does the buy two deal apply if i only need one') {
    return {
      id: '03-qty',
      line: previous?.coupon?.verified
        ? 'A buy-two offer applies only at the stated quantity. One item stays at the single price.'
        : 'I don’t have a verified buy-two offer in this turn. One item would stay at the single price, and I won’t apply a multi-buy discount.',
    };
  }
  if (/^how much did i spend on groceries last month$/.test(text)) {
    return { id: '04-spend', line: 'I don’t have grocery receipt or order records for last month, so I won’t give a total.' };
  }
  if (/^i scanned that receipt twice did it double my total$/.test(text)) {
    return { id: '04-dup', line: 'I don’t have two receipt imports to compare, so I won’t change a spending total.' };
  }
  if (text === 'use my spinach and mushrooms before they go bad') {
    return {
      id: '05-use',
      packTool: 'use-soon',
      foods: ['spinach', 'mushrooms'],
      line: 'I’ll use spinach and mushrooms only when those saved records exist. I won’t change the inventory from this sentence.',
    };
  }
  if (text === 'i used half the spinach') {
    return { id: '05-half', line: 'Which spinach record should I reduce, and what amount is saved? I won’t change My Kitchen until you confirm.' };
  }
  const budgetSaid = text.replace(/\btwenty dollars?\b/g, '20').replace(/\$/g, '').replace(/\s+/g, ' ');
  if (budgetSaid === 'dinner for four under 20 dairy free') {
    return {
      id: '06-budget',
      packTool: 'constrained-meal',
      query: 'beans rice',
      line: 'Dairy-free dinner for four. I won’t say it fits $20 until the missing items have store prices.',
      constraints: { guests: 4, diet: 'dairy-free', budget: 20, meal: 'dinner' },
    };
  }
  if (text === 'i already have rice swap the chicken for beans' && previous?.constraints?.budget) {
    return {
      id: '06-budget',
      packTool: 'constrained-meal',
      query: 'beans rice',
      line: 'I’ll look for a published bean recipe and leave rice off the shopping list.',
      have: ['rice'],
      constraints: { ...previous.constraints, required: ['beans'], excluded: ['chicken'] },
    };
  }
  if (text === 'vegetarian and no peanuts can you swap the sauce') {
    return {
      id: '07-swap',
      line: dish
        ? `I’ll keep ${dish} vegetarian and peanut-free. Tell me which sauce to replace. I won’t treat a packaged sauce as peanut-free unless the label says so.`
        : 'Which recipe’s sauce should I change? I’ll keep the swap vegetarian and peanut-free, and I won’t treat a packaged sauce as peanut-free unless the label says so.',
      constraints: { diet: 'vegetarian', excluded: ['peanuts'] },
    };
  }
  if (text === 'how much protein per serving after doubling it') {
    return { id: '07-protein', line: 'I don’t have a pinned recipe yield in this turn, so I won’t estimate the protein.' };
  }
  const weekDay = '(monday|tuesday|wednesday|thursday|friday|saturday|sunday)';
  const opened = text.match(new RegExp(`^lets plan next week start with ${weekDay}$`));
  if (opened) {
    return { id: '08-open', kind: 'week-plan', packTool: 'week-draft', action: 'open', day: opened[1], saved: false, line: '' };
  }
  if (text === 'what do you think i can eat' && weekSlots(previous)) {
    return { id: '08-meal-slot', kind: 'week-plan', packTool: 'week-draft', action: 'idea', saved: false, line: '' };
  }
  const moved = text.match(new RegExp(`^on ${weekDay}$`));
  if (moved && weekSlots(previous)) {
    return { id: '08-day', kind: 'week-plan', packTool: 'week-draft', action: 'move', day: moved[1], saved: false, line: '' };
  }
  if (text === 'make it vegetarian' && weekSlots(previous)) {
    return { id: '08-veg', kind: 'week-plan', packTool: 'week-draft', action: 'diet', diet: 'vegetarian', saved: false, line: '' };
  }
  if (text === 'where were we pale kreyol ave m' || text === 'where were we pale kreyol ave m') {
    return {
      id: '09-creole',
      line: dish ? `Nou te sou ${dish}. Di m si ou vle kontinye.` : 'Nou poko chwazi yon plat. Di m sa ou vle kwit.',
      constraints: { replyLanguage: 'ht', dish },
    };
  }
  if (text === 'is this sauce splitting') {
    return { id: '10-sauce', line: 'I don’t have a photo in this turn, so I won’t say the sauce is splitting. If you can see it separating, take it off the heat and whisk in a spoon of warm water, then tell me what you see.' };
  }
  if (text === 'is this chicken done') {
    return { id: '10-chicken', line: 'I can’t tell whether the chicken is done from this sentence. Check the thickest part with a thermometer. Poultry needs 165°F, or 74°C. I won’t call it done from a look.' };
  }
  if (text === 'four friends are coming at seven 70 one guest is dairy free' || text === 'four friends are coming at seven $70 one guest is dairy free') {
    return {
      id: '11-host',
      kind: 'hosting',
      guests: null,
      constraints: { budget: 70, diet: 'dairy-free', time: '7:00' },
      line: 'Four friends are coming at 7:00, and one guest is dairy-free. Are you eating too, so this is five people, or four including you? I won’t say the menu fits $70 until the prices come back.',
    };
  }
  if (text === 'one more guest same budget only one oven' && previous?.kind === 'hosting') {
    return {
      id: '11-revise',
      kind: 'hosting',
      constraints: { ...(previous.constraints || {}), gearMissing: 'second oven' },
      line: 'I’ll add one guest and keep the same budget and the dairy-free limit. Only one oven can be used. I won’t quote a new total until prices come back, and I’ll flag it if two dishes need the oven at once.',
    };
  }
  if (text === 'check flour at that one' && (previous?.kind === 'nearest-store' || previous?.kind === 'grocery-prices')) {
    return {
      id: '12-flour',
      packTool: 'price-item',
      item: 'flour',
      stores: [previous.store || 'Kroger'],
      zip: previous.zip || '',
      line: previous.zip
        ? `I’ll check flour at the ${previous.store || 'Kroger'} we just used near ${previous.zip}. I’ll only report a price the store sends.`
        : 'Which ZIP was that store in? I won’t check flour until I still have the branch.',
    };
  }
  if (text === 'my soup is too salty') {
    return { id: '13-salt', line: dish ? `For ${dish}, add a little unsalted liquid or a plain potato, simmer, and taste again. Tell me the batch size if you want a measured amount. I won’t change the recipe card.` : 'Add a little unsalted liquid or a plain potato, simmer, and taste again. Tell me the batch size if you want a measured amount. I won’t change a recipe card from this.' };
  }
  if (/\bbongo chobi\b/.test(text) && /\bfish\b/.test(text)) {
    const known = resolveCookDish('Mbongo Tchobi');
    return {
      id: '14-mbongo',
      packTool: 'recipe',
      recipeId: known?.recipeId || 'mbongotchobi',
      dish: 'Mbongo Tchobi',
      line: 'That’s Cameroonian Mbongo Tchobi. I’ll open that card and keep the fish variant only when the card lists fish.',
    };
  }
  if (text === 'give me a cameroonian breakfast with corn') {
    return {
      id: '14-breakfast',
      packTool: 'corn-breakfast',
      line: 'I’ll look for a published Cameroonian corn dish and say whether the catalog calls it breakfast.',
    };
  }
  if (text === 'add what im missing to my kroger cart') {
    return { id: '15-kroger', line: 'I’ll preview the missing products and quantities before anything is sent to Kroger. I won’t say the cart changed until Kroger confirms that update.' };
  }
  if (text === 'send this list to instacart') {
    return { id: '15-instacart', line: 'I can prepare a shopping-list handoff where Instacart supports it. I won’t say the list was sent, and I won’t start checkout.' };
  }
  if (text === 'order those groceries') {
    return { id: '15-order', line: 'I won’t place that order. Checkout stays unresolved until the retailer confirms it, and repeating this won’t create a second order.' };
  }
  return null;
}

export function recipeFits(recipe, constraints = {}) {
  const ingredients = (recipe?.ingredients || []).map(item => typeof item === 'string' ? item : item?.name || '').join(' ').toLowerCase();
  const blob = `${recipe?.title || ''} ${ingredients} ${(recipe?.steps || []).join(' ')}`.toLowerCase();
  if (constraints.diet === 'vegetarian' && /\b(?:chicken|beef|pork|fish|meat|lamb|goat|shrimp|crayfish|prawn|anchovy|stockfish|snail)\b/.test(blob)) return false;
  const dairy = blob.replace(/\b(?:coconut|oat|soy|almond) (?:milk|cream)\b/g, '');
  if (constraints.diet === 'dairy-free' && /\b(?:milk|buttermilk|cheese|cream|butter|yogurt|ghee|whey|casein)\b/.test(dairy)) return false;
  const gear = blob.replace(/\bdutch ovens?\b/g, 'pot').replace(/\boven mitts?\b/g, 'mitts');
  if (constraints.gearMissing === 'oven' && /\b(?:oven|bake|roast)\b/.test(gear)) return false;
  const names = (recipe?.ingredients || []).map(item => typeof item === 'string' ? item : item?.name || '');
  const hasFood = (food) => names.some((name) => {
    if (food === 'beans') return /\bbeans?\b/i.test(name) && !/\b(?:sprouts?|threads?|curd|vanilla|coffee)\b/i.test(name);
    return new RegExp(`\\b${String(food).replace(/[^a-z ]/gi, '')}\\b`, 'i').test(name);
  });
  if ((constraints.required || []).some(food => !hasFood(food))) return false;
  if ((constraints.excluded || []).some((food) => blob.includes(String(food).toLowerCase()))) return false;
  return true;
}
