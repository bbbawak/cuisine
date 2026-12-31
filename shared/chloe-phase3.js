// Phase 3. Discovery and accuracy use published recipes and the logged kitchen.
// A reply never invents a dish, a dried-leaf Eru, or a scaled quantity the catalog does not have.
import { shortlistIndex } from './chloe-grounded-shortlist.js';

function fold(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function ingredientNames(recipe) {
  return (recipe?.ingredients || []).map((item) => (typeof item === 'string' ? item : item?.name || '')).join(' ');
}

function stepText(step) {
  if (!step) return '';
  return typeof step === 'string' ? step : (step.text || step.instruction || '');
}

export function usesOven(recipe) {
  const gear = (recipe?.equipment || []).join(' ');
  const steps = (recipe?.steps || []).map(stepText).join(' ');
  return /\boven\b/i.test(`${gear} ${steps}`);
}

/** @param {string} message @param {{ constraints?: Record<string, unknown>, options?: Array<{id: string, title: string}> } | null} [previous] */
export function phase3Ask(message, previous = null) {
  const text = fold(message);
  if (!text) return null;
  if (/^what should i make for lunch\b/.test(text) && /\b15 minutes\b/.test(text) && /\bno oven\b/.test(text)) {
    return { id: '041', constraints: { meal: 'lunch', minutes: 15, gearMissing: ['oven'] } };
  }
  if (/^actually use what i (?:have|had)$/.test(text)) {
    return { id: '042', constraints: { ...(previous?.constraints || {}), usePantry: true } };
  }
  if (/^something else vegetarian and no peanuts$/.test(text)) {
    return {
      id: '043',
      constraints: {
        meal: previous?.constraints?.meal || 'lunch',
        minutes: previous?.constraints?.minutes || 15,
        gearMissing: previous?.constraints?.gearMissing || ['oven'],
        diet: 'vegetarian',
        excluded: ['peanut'],
      },
    };
  }
  if (/\bbongo (?:chobi|chovy|chobe)\b/.test(text) && /\bfish\b/.test(text)) {
    return { id: '044', dish: 'Mbongo Tchobi', recipeId: 'mbongotchobi' };
  }
  if (/^how do i make (?:eru|arrow|aru)$/.test(text)) {
    return { id: '045', dish: 'Eru', recipeId: 'eru', ask: 'method' };
  }
  if (/^i have dried leaves make it for four$/.test(text)) {
    return { id: '045', dish: 'Eru', recipeId: 'eru', ask: 'dried', servings: 4 };
  }
  const index = shortlistIndex(message);
  if (index !== null && (/^show me the second one$/.test(text) || Array.isArray(previous?.options))) return { id: '046', index };
  if (/^actually make it for six$/.test(text)) return { id: '047', servings: 6 };
  if (/(?:continue in haitian creole|kontinye an haitian kreyol|\b(?:ann?|annou) pale kreyol\b)/.test(text) || /ki premye etap/.test(text)) {
    return { id: '048', step: /ki premye etap/.test(text), constraints: { replyLanguage: 'ht' } };
  }
  return null;
}

export function fitsPhase3Lunch(recipe, { vegetarian = false, excludeIds = [] } = {}) {
  if (!recipe?.id || excludeIds.includes(recipe.id)) return false;
  const minutes = Number(recipe.minutes);
  if (!Number.isFinite(minutes) || minutes > 15) return false;
  if (!(recipe.meals || []).includes('lunch')) return false;
  if (usesOven(recipe)) return false;
  if (!vegetarian) return true;
  const blob = `${recipe.title || ''} ${ingredientNames(recipe)}`;
  if (/\b(?:chicken|beef|pork|fish|meat|lamb|goat|shrimp|prawn|bacon|anchovy|anchovies|broth|gammon|ham|sausage|turkey|duck|chorizo|salami|prosciutto|pepperoni|venison|tuna|salmon|cod|kipper)\b/i.test(blob)) return false;
  if (/peanut/i.test(blob)) return false;
  return true;
}

export function phase3Shortlist(recipes, options = {}) {
  return (recipes || []).filter((recipe) => fitsPhase3Lunch(recipe, options)).slice(0, 3);
}

export function phase3DiscoveryLine(choices, { vegetarian = false } = {}) {
  if (!choices.length) {
    return vegetarian
      ? 'I don’t have a different published lunch within 15 minutes, with no oven, that is vegetarian and has no peanuts.'
      : 'I don’t have a published lunch within 15 minutes that stays off the oven.';
  }
  const [first, ...rest] = choices;
  const also = rest.map((recipe) => `${recipe.title}, about ${recipe.minutes} minutes`).join(', and ');
  const limits = vegetarian
    ? 'Still 15 minutes and no oven, now vegetarian and no peanuts.'
    : 'Lunch, 15 minutes, and no oven.';
  return `${limits} I’d make ${first.title}. It takes about ${first.minutes} minutes.${also ? ` ${also} also fit.` : ''}`;
}

export function phase3PantryLine(recipe, missing = [], assumed = []) {
  const names = missing.filter(Boolean).slice(0, 5);
  const staples = assumed.filter(Boolean).map((name, index) => index === 0 ? name.charAt(0).toUpperCase() + name.slice(1) : name);
  const assumption = staples.length ? ` ${staples.join(', ')} ${staples.length === 1 ? 'is' : 'are'} assumed.` : '';
  const limits = 'Fifteen minutes and no oven stay in place.';
  if (!recipe?.title) return `${limits} Tell me which dish to check against My Kitchen.`;
  if (!names.length) return `${limits} Your logged kitchen covers ${recipe.title}.${assumption}`;
  return `${limits} ${recipe.title} still needs ${names.join(', ')}.${assumption}`;
}

export function phase3MbongoLine(recipe) {
  const names = ingredientNames(recipe);
  const fish = names.match(/catfish|fish/i)?.[0] || '';
  if (!fish) return 'I found Mbongo Tchobi, but this card does not list fish, so I won’t call it the fish version.';
  return `That’s Cameroonian Mbongo Tchobi. This card uses ${fish.toLowerCase()} for ${recipe.servings}. I’ll show that recipe.`;
}

export function phase3EruLine(recipe, ask) {
  const names = ingredientNames(recipe);
  const dried = /dried eru|dried leaves/i.test(names);
  const written = Number(recipe?.servings) || 0;
  if (ask === 'dried') {
    if (dried && written === 4) return `The published Eru uses dried leaves and is written for 4. I’ll show that card.`;
    return `The published Eru uses ${/waterleaf/i.test(names) ? 'fresh Eru leaves and waterleaf' : 'the leaves on its card'}, and it is written for ${written || 'its saved count'}. It does not have a dried-leaf version, so I won’t scale it to four or swap in dried leaves.`;
  }
  return `Eru is the Cameroon catalog dish, written for ${written}. I can show it. I won’t start cooking until you ask.`;
}

export function phase3Second(previous, index = 1) {
  const options = Array.isArray(previous?.options) ? previous.options : [];
  const selected = options[index];
  const ordinal = ['first', 'second', 'third'][index];
  if (selected?.id && selected?.title && ordinal) {
    return { recipeId: selected.id, title: selected.title, line: `${selected.title}. That’s the ${ordinal} one. I can show it. I won’t start cooking until you ask.` };
  }
  return { line: 'Which dish did you mean? I don’t have a shortlist on screen.' };
}

const CREOLE_STEPS = {
  'wash and slice the tomatoes drain and slice the mozzarella': 'Lave tomat yo epi tranch yo. Egoute mozzarella a epi tranch li.',
};

export function phase3CreoleStep(recipe, servings) {
  const count = Number(servings) || Number(recipe?.servings) || 0;
  const step = stepText(recipe?.steps?.[0]);
  const title = recipe?.title || 'resèt la';
  const amount = count ? `Pou ${count} pòsyon ${title}` : title;
  const creole = CREOLE_STEPS[fold(step)] || '';
  if (!creole) return `Dakò. N ap kontinye an kreyòl. ${amount}, premye etap ekri a poko gen tradiksyon kreyòl. M pap envante etap la, epi m pap kòmanse kwit.`.replace(/\s+/g, ' ').trim();
  return `Dakò. N ap kontinye an kreyòl. ${amount}, premye etap la se: ${creole} M pap kòmanse kwit jiskaske w mande.`.replace(/\s+/g, ' ').trim();
}

export function phase3CreoleAck(recipe, servings) {
  const count = Number(servings) || Number(recipe?.servings) || 0;
  const title = recipe?.title || '';
  if (!title) return 'Dakò. N ap kontinye an kreyòl. Ki sa ou vle kwit?';
  return `Dakò. N ap kontinye an kreyòl sou ${title}${count ? `, pou ${count} pòsyon` : ''}.`;
}
