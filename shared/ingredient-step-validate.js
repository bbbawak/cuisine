// Read-only recipe quality checks: ingredient ↔ step consistency.
// Emits findings; does not rewrite production recipes.

const LIQUID = /\b(stock|broth|bouillon|cooking liquid|reserved liquid)\b/i;
const DISSOLVE_PASTE = /\b(peanut butter|groundnut paste|tahini|miso)\b[\s\S]{0,40}\bdissolv/i;
const FILLER = /^(prep(?:are)? the ingredients\.?|cook until done\.?|combine (?:all )?ingredients\.?|mix well\.?)$/i;

function names(recipe) {
  return (recipe.ingredients || []).map((item) => String(item.name || '').toLowerCase());
}

function optionalNames(recipe) {
  return (recipe.ingredients || []).filter((item) => item.optional).map((item) => String(item.name || '').toLowerCase());
}

/** @returns {{ severity: 'high'|'medium'|'critical', code: string, detail: string }[]} */
export function validateIngredientSteps(recipe = {}) {
  const findings = [];
  const listed = names(recipe);
  const optional = optionalNames(recipe);
  const steps = (recipe.steps || []).map((step) => String(step || ''));
  const text = steps.join('\n');

  const hasStockIngredient = listed.some((name) => LIQUID.test(name));
  const stockMentions = text.match(/\b(?:stock|broth|bouillon|cooking liquid|reserved liquid)\b/gi) || [];
  const affirmativeStock = stockMentions.some((word, index) => {
    const at = text.toLowerCase().indexOf(word.toLowerCase());
    const window = text.slice(Math.max(0, at - 48), at + word.length + 24);
    return !/\b(does not|don't|do not|without|no|not|never)\b[\s\S]{0,24}\b(stock|broth)\b/i.test(window)
      && !/\b(stock|broth)\b[\s\S]{0,16}\b(not|never)\b/i.test(window);
  });
  const notes = (recipe.ingredients || []).map((item) => String(item.note || '')).join('\n');
  const explainsStock = /reserv(?:e|ed)|from the (?:meat|beef|chicken|bones)|unsalted (?:stock|broth)|store-bought|does not cook the stock|not cook the stock from scratch/i.test(`${text}\n${notes}`);
  if (affirmativeStock && hasStockIngredient && !explainsStock) {
    findings.push({ severity: 'high', code: 'undefined-stock', detail: 'Stock/broth is listed or used without saying how it is made or what kind to use.' });
  }
  if (affirmativeStock && !hasStockIngredient && !explainsStock) {
    findings.push({ severity: 'high', code: 'stock-not-listed', detail: 'Steps mention stock/broth but no matching ingredient is listed.' });
  }

  if (DISSOLVE_PASTE.test(text)) {
    findings.push({ severity: 'medium', code: 'paste-dissolve', detail: 'A paste (e.g. peanut butter) is told to “dissolve”; prefer loosen / whisk smooth.' });
  }

  for (const [index, step] of steps.entries()) {
    if (FILLER.test(step.trim())) {
      findings.push({ severity: 'medium', code: 'filler-step', detail: `Step ${index + 1} is a filler instruction.` });
    }
  }

  for (const name of optional) {
    const re = new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    const unconditional = steps.some((step) => re.test(step) && !/\bonly if\b|\bif you (?:use|added|chose)|optional/i.test(step));
    if (unconditional) {
      findings.push({ severity: 'high', code: 'optional-as-required', detail: `Optional ingredient “${name}” appears as a required step action.` });
    }
  }

  const id = String(recipe.id || '');
  const title = String(recipe.title || '');
  if (/eru/i.test(id + title) && /bitterleaf|peanut|ndol/i.test(text)) {
    findings.push({ severity: 'critical', code: 'cross-dish', detail: 'Eru steps reference Ndolé/bitterleaf/peanut language.' });
  }
  if (/ndol/i.test(id + title) && /\beru\b|waterleaf/i.test(text) && !/not (?:eru|waterleaf)/i.test(text)) {
    findings.push({ severity: 'critical', code: 'cross-dish', detail: 'Ndolé steps reference Eru/waterleaf language.' });
  }

  return findings;
}

export function validateCatalogIngredientSteps(recipes = []) {
  return recipes.flatMap((recipe) => validateIngredientSteps(recipe).map((finding) => ({ id: recipe.id, title: recipe.title, ...finding })));
}
