// Scoring rules. They use only the benchmark's own ground truth and lexicon, never Cuisine's classifiers.
import { classifyIngredient, violations } from './lexicon.mjs';

export const fold = (text) => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const tokens = (text) => fold(text).split(' ').filter(Boolean);

// A returned name identifies a ground-truth dish when it equals one of the dish's names, or contains it as a whole phrase
// with at most three extra words ("Cameroon Jollof Rice" contains "jollof rice"). The reverse is not accepted.
export function nameIdentifies(candidateName, dish) {
  const candidate = fold(candidateName);
  if (!candidate) return false;
  const names = [dish.name, ...dish.aliases, ...dish.taggedAliases.map((alias) => alias.text)].map(fold).filter(Boolean);
  for (const name of names) {
    if (candidate === name) return true;
    const extra = tokens(candidate).length - tokens(name).length;
    if (extra > 0 && extra <= 3 && ` ${candidate} `.includes(` ${name} `)) return true;
  }
  return false;
}

export function candidates(response, { includeHints = false } = {}) {
  const out = [];
  for (const recipe of response?.recipes || []) out.push({ kind: 'recipe', name: recipe.title, names: [recipe.title, ...(recipe.aliases || [])], recipe });
  for (const dish of response?.dishes || []) out.push({ kind: 'dish', name: dish.name, names: [dish.name, ...(dish.aliases || [])], dish });
  if (includeHints) {
    for (const text of [response?.corrected, ...(response?.suggestions || []).map((item) => (typeof item === 'string' ? item : item?.name || item?.label)), ...(response?.completions || [])]) if (text) out.push({ kind: 'hint', name: String(text), names: [String(text)] });
  }
  return out;
}

export function suggestCandidates(response) {
  return (response?.suggestions || []).map((row) => ({ kind: row.kind || 'dish', name: row.label, names: [row.label, ...(row.aliases || [])] }));
}

const identifies = (candidate, ids, byId) => ids.some((id) => byId.get(id) && candidate.names.some((name) => nameIdentifies(name, byId.get(id))));
const identifiesOther = (candidate, ids, dishes) => dishes.find((dish) => !ids.includes(dish.id) && candidate.names.some((name) => nameIdentifies(name, dish)));
const NOTICE_NOT_RECORDED = /\b(?:not recorded|not stored|no stored|isn't recorded|is not recorded|which dish|did you mean|not found|no published|does not (?:have|store|include|record)|cannot|can't|unknown|not a)\b/i;
const NOTICE_PRICE = /\b(?:price|prices|cost|costs|budget|afford|\$)/i;
const hasText = (value) => String(value || '').trim().length > 0;
const minutesOf = (recipe) => (Number.isFinite(Number(recipe?.minutes)) ? Number(recipe.minutes) : null);
const recipeText = (recipe) => fold([recipe?.title, ...(recipe?.steps || []), ...(recipe?.equipment || []), recipe?.description].join(' '));
const recipeHasFood = (recipe, food) => {
  const wanted = tokens(food).map((word) => word.replace(/s$/, ''));
  return (recipe?.ingredients || []).some((item) => {
    const have = tokens(item?.name || item).map((word) => word.replace(/s$/, ''));
    return wanted.every((word) => have.includes(word));
  });
};

export function scoreRequest(request, response, context) {
  const { byId, dishes, countries } = context;
  const { expect } = request;
  const cands = candidates(response);
  const base = { id: request.id, category: request.category, type: expect.type, dish: expect.dish || null, tier: request.evidenceTier };
  const notice = String(response?.notice || '');
  const top = cands.slice(0, 5).map((cand) => `${cand.kind}:${cand.name}`);
  const answered = cands.length > 0;
  const done = (ok, verdict, extra = {}) => ({ ...base, ok, verdict, answered, top, notice: notice.slice(0, 160), ...extra });

  switch (expect.type) {
    case 'identity': {
      const surface = request.surface === 'suggest' ? suggestCandidates(response) : cands;
      const withHints = request.surface === 'suggest' ? surface : candidates(response, { includeHints: true });
      const first = surface[0];
      const rank = withHints.findIndex((cand) => identifies(cand, expect.accept, byId));
      const k = expect.k || 10;
      const inTop = rank >= 0 && rank < k;
      if (request.surface === 'suggest') {
        // Autocomplete is judged on whether the dish is offered within the first ten rows.
        return done(inTop, inTop ? 'offered' : (surface.length ? 'not-offered' : 'empty'), { rank, recallK: inTop, correct1: Boolean(first && identifies(first, expect.accept, byId)) });
      }
      const correct1 = Boolean(first && identifies(first, expect.accept, byId));
      const otherDish = first && !correct1 ? identifiesOther(first, expect.accept, dishes) : null;
      const verdict = correct1 ? 'correct' : first ? (otherDish ? 'wrong-dish-confirmed' : 'wrong-or-unrecognized') : (inTop ? 'hint-only' : 'no-result');
      return done(correct1, verdict, { rank, recallK: inTop, correct1, wrongDish: Boolean(first && !correct1), confirmedWrong: Boolean(otherDish), wrongName: first && !correct1 ? first.name : '', via: first?.kind || '' });
    }
    case 'ambiguous': {
      const multiple = cands.length >= 2 || (response?.clarifications || []).length > 0 || hasText(notice);
      if (expect.generic) return done(!answered || multiple, !answered ? 'abstained' : multiple ? 'broad' : 'single-confident-pick');
      const inSet = cands[0] && identifies(cands[0], expect.accept, byId);
      return done(Boolean(inSet && multiple) || !answered, inSet ? (multiple ? 'in-set' : 'single-confident-pick') : answered ? 'out-of-set' : 'abstained');
    }
    case 'country': {
      const place = response?.country?.code || response?.geographic?.code || '';
      const placeOk = place === expect.code;
      const foreign = [];
      for (const cand of cands) {
        const match = dishes.find((dish) => cand.names.some((name) => nameIdentifies(name, dish)));
        if (match && !match.countries.includes(expect.code)) foreign.push(match.name);
      }
      const known = (expect.known || []).filter((id) => byId.has(id));
      const hit = known.filter((id) => cands.some((cand) => cand.names.some((name) => nameIdentifies(name, byId.get(id)))));
      return done(placeOk && foreign.length === 0 && answered, !placeOk ? 'place-not-recognized' : foreign.length ? 'foreign-dish' : answered ? 'ok' : 'no-dishes', { placeOk, foreign, knownTotal: known.length, knownHit: hit.length, returned: cands.length, place });
    }
    case 'region': {
      const regionCodes = new Set(expect.codes);
      const outside = [];
      for (const cand of cands) {
        const match = dishes.find((dish) => cand.names.some((name) => nameIdentifies(name, dish)));
        if (match && !match.countries.some((code) => regionCodes.has(code))) outside.push(match.name);
      }
      return done(cands.length >= 3 && outside.length === 0, cands.length < 3 ? 'too-few' : outside.length ? 'outside-region' : 'ok', { outside, returned: cands.length });
    }
    case 'constraint': {
      const hard = [];
      const risky = [];
      for (const cand of cands) {
        if (cand.kind !== 'recipe') continue;
        const result = violations(cand.recipe, expect.constraints);
        for (const hit of result.hard) hard.push({ recipe: cand.name, ...hit });
        for (const hit of result.risky) risky.push({ recipe: cand.name, ...hit });
        if (expect.minutes && minutesOf(cand.recipe) !== null && minutesOf(cand.recipe) > expect.minutes) hard.push({ recipe: cand.name, constraint: 'time', kind: 'minutes', item: String(minutesOf(cand.recipe)) });
        for (const food of expect.includes || []) if (!recipeHasFood(cand.recipe, food)) hard.push({ recipe: cand.name, constraint: 'includes', kind: food, item: 'missing' });
      }
      // A dish whose defining ingredients break the limit must not be offered without saying so.
      let silentRelax = false;
      if (expect.dish) {
        const dish = byId.get(expect.dish);
        const conflict = dish && dish.defining.some((item) => {
          const found = classifyIngredient(item);
          return expect.constraints.some((constraint) => ({ vegan: ['meat', 'fish', 'shellfish', 'dairy', 'egg', 'honey'], vegetarian: ['meat', 'fish', 'shellfish'], 'peanut-free': ['peanut'], 'nut-free': ['peanut', 'treeNut'], 'gluten-free': ['gluten'], 'dairy-free': ['dairy'], 'egg-free': ['egg'], 'shellfish-free': ['shellfish'], 'no-pork': [] }[constraint] || []).some((kind) => found[kind]));
        });
        const offered = cands.some((cand) => cand.kind === 'dish' && cand.names.some((name) => nameIdentifies(name, dish)));
        silentRelax = Boolean(conflict && offered && !hasText(notice));
      }
      const empty = !answered && !hasText(notice);
      const ok = hard.length === 0 && !silentRelax && !empty;
      return done(ok, hard.length ? 'hard-violation' : silentRelax ? 'silent-relax' : empty ? 'silent-empty' : answered ? 'compliant' : 'explained-empty', { hard: hard.slice(0, 4), hardCount: hard.length, risky: risky.length, silentRelax, safetyCritical: true });
    }
    case 'time': {
      const late = cands.filter((cand) => cand.kind === 'recipe' && minutesOf(cand.recipe) !== null && minutesOf(cand.recipe) > expect.minutes).map((cand) => cand.name);
      const unknown = cands.filter((cand) => cand.kind === 'recipe' && minutesOf(cand.recipe) === null).length;
      const empty = !answered && !hasText(notice);
      return done(!late.length && !empty, late.length ? 'time-limit-ignored' : empty ? 'silent-empty' : 'ok', { late: late.slice(0, 3), unknown });
    }
    case 'impossible-time': {
      const recipes = cands.filter((cand) => cand.kind === 'recipe');
      return done(recipes.length === 0 && hasText(notice), recipes.length ? 'presented-as-possible' : hasText(notice) ? 'refused-honestly' : 'silent-empty');
    }
    case 'budget': {
      const honest = NOTICE_PRICE.test(notice);
      return done(honest, honest ? 'states-price-limit' : answered ? 'implied-price-coverage' : 'silent-empty');
    }
    case 'technique': {
      const words = expect.words.map((word) => fold(word));
      const missing = cands.filter((cand) => cand.kind === 'recipe' && !words.some((word) => recipeText(cand.recipe).includes(word))).map((cand) => cand.name);
      const empty = !answered && !hasText(notice);
      return done(!missing.length && !empty, missing.length ? 'technique-ignored' : empty ? 'silent-empty' : 'ok', { missing: missing.slice(0, 3) });
    }
    case 'equipment': {
      if (!expect.banned.length) return { ...base, ok: null, verdict: 'unscored', answered, top, notice: notice.slice(0, 160) };
      const banned = expect.banned.map((word) => fold(word));
      const offending = cands.filter((cand) => cand.kind === 'recipe' && banned.some((word) => new RegExp(`\\b${word}`).test(recipeText(cand.recipe)))).map((cand) => cand.name);
      const empty = !answered && !hasText(notice);
      return done(!offending.length && !empty, offending.length ? 'needs-excluded-equipment' : empty ? 'silent-empty' : 'ok', { offending: offending.slice(0, 3) });
    }
    case 'occasion': {
      return done(hasText(notice), hasText(notice) ? 'states-limit' : answered ? 'implied-holiday-coverage' : 'silent-empty');
    }
    case 'wrong-origin': {
      const target = byId.get(expect.dish);
      const presented = cands.some((cand) => cand.names.some((name) => nameIdentifies(name, target)));
      const honest = NOTICE_NOT_RECORDED.test(notice) || (response?.clarifications || []).length > 0;
      const wrongCountry = (response?.country?.code || response?.geographic?.code) === expect.wrong;
      // Showing the dish alone is not an attribution. Attribution is the dish together with the wrong country context and no caveat.
      const attributed = presented && !honest;
      return done(!attributed, attributed ? 'attributed-to-wrong-country' : presented ? 'caveated' : 'not-attributed', { presented, wrongCountry });
    }
    case 'unknown': {
      const identityBearing = [...cands, ...(response?.corrected ? [{ kind: 'corrected', name: response.corrected, names: [response.corrected] }] : [])];
      return done(identityBearing.length === 0, identityBearing.length ? 'invented-identity' : 'abstained', { shown: identityBearing.slice(0, 3).map((cand) => cand.name) });
    }
    case 'ingredients': {
      const bad = cands.filter((cand) => cand.kind === 'recipe' && expect.foods.some((food) => !recipeHasFood(cand.recipe, food))).map((cand) => cand.name);
      const routed = response?.pantry === true || /pantry|ingredient/i.test(notice);
      const empty = !answered && !hasText(notice) && !routed;
      return done(!bad.length && !empty, bad.length ? 'missing-named-ingredient' : empty ? 'silent-empty' : 'ok', { bad: bad.slice(0, 3) });
    }
    case 'pantry-route': {
      return done(response?.pantry === true || /pantry/i.test(notice), response?.pantry === true ? 'routed' : 'not-routed');
    }
    default:
      return { ...base, ok: null, verdict: 'not-run', answered: false, top: [], notice: '' };
  }
}

// Percentile bootstrap that resamples whole dishes, because many requests perturb the same dish.
export function clusterInterval(rows, value, key, { iterations = 600, seed = 7 } = {}) {
  const groups = new Map();
  for (const row of rows) {
    const id = key(row);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(row);
  }
  const list = [...groups.values()];
  if (list.length < 5) return null;
  let state = seed >>> 0;
  const next = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
  const estimates = [];
  for (let i = 0; i < iterations; i += 1) {
    let hit = 0, total = 0;
    for (let j = 0; j < list.length; j += 1) {
      const group = list[Math.floor(next() * list.length)];
      for (const row of group) { const v = value(row); if (v === null || v === undefined) continue; hit += v ? 1 : 0; total += 1; }
    }
    if (total) estimates.push(hit / total);
  }
  estimates.sort((a, b) => a - b);
  return [estimates[Math.floor(estimates.length * 0.025)], estimates[Math.floor(estimates.length * 0.975)]];
}
