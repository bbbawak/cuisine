export const ALLERGENS = [
  { id: 'milk', label: 'Milk / dairy' },
  { id: 'eggs', label: 'Eggs' },
  { id: 'peanuts', label: 'Peanuts' },
  { id: 'tree-nuts', label: 'Tree nuts' },
  { id: 'fish', label: 'Fish' },
  { id: 'shellfish', label: 'Shellfish / crustaceans' },
  { id: 'wheat', label: 'Wheat' },
  { id: 'soy', label: 'Soy' },
  { id: 'sesame', label: 'Sesame' },
  { id: 'mustard', label: 'Mustard' },
  { id: 'celery', label: 'Celery' },
  { id: 'lupin', label: 'Lupin' },
  { id: 'sulfites', label: 'Sulfites' },
  { id: 'mollusks', label: 'Mollusks' },
  { id: 'corn', label: 'Corn' },
];

const HARD = new Set(['allergy', 'intolerance', 'restriction', 'celiac']);

function peopleOf(life) {
  return Array.isArray(life?.people) ? life.people.filter((person) => person && typeof person === 'object') : [];
}

function rulesOf(life) {
  return peopleOf(life).flatMap((person) => (Array.isArray(person.rules) ? person.rules : []).map((rule) => ({
    ...rule,
    person: person.name || 'Someone',
    child: Boolean(person.child) || (Number(person.age) > 0 && Number(person.age) < 18),
  })));
}

function ingredientNames(recipe) {
  return (recipe?.ingredients || []).map((item) => String(item?.name || '').trim()).filter(Boolean);
}

export function allergenHit(name, id) {
  const text = String(name || '').toLowerCase();
  switch (id) {
    case 'milk': {
      const stripped = text.replace(/peanut butter|almond butter|cashew butter|cocoa butter|shea butter|nut butter/g, '');
      return /\bmilk\b|\bdairy\b|\bcheese\b|\bfeta\b|\byogurt\b|\byoghurt\b|\bcream\b|\bbutter\b|\bwhey\b|\bcasein\b|\bghee\b/.test(stripped);
    }
    case 'eggs':
      return /\beggs?\b/.test(text);
    case 'peanuts':
      return /\bpeanut|\bgroundnut/.test(text);
    case 'tree-nuts':
      return /\balmond\b|\bcashew\b|\bwalnut\b|\bpecan\b|\bpistachio\b|\bhazelnut\b|\bmacc?adamia\b|\bbrazil nut\b|\btree nut\b/.test(text);
    case 'fish': {
      const stripped = text.replace(/crayfish|shellfish/g, '');
      return /\bfish\b|\bsalmon\b|\btuna\b|\bcod\b|\banchov/.test(stripped);
    }
    case 'shellfish':
      return /\bshrimp\b|\bprawn\b|\bcrab\b|\blobster\b|\bcrayfish\b|\bcrustacean\b/.test(text);
    case 'wheat':
      if (/rice noodle/.test(text) && !/\bwheat\b|\bflour\b|\bbread\b|\bpasta\b/.test(text)) return false;
      return /\bwheat\b|\bflour\b|\bbread\b|\bpasta\b|\bspaghetti\b|\bnoodle\b|\btortilla\b|\bcouscous\b|\bgluten\b/.test(text);
    case 'soy':
      return /\bsoy\b|\btofu\b|\bmiso\b|\bedamame\b/.test(text);
    case 'sesame':
      return /\bsesame\b|\btahini\b/.test(text);
    case 'mustard':
      return /\bmustard\b/.test(text);
    case 'celery':
      return /\bcelery\b/.test(text);
    case 'lupin':
      return /\blupin\b|\blupine\b/.test(text);
    case 'sulfites':
      return /\bsulfite\b|\bsulphite\b/.test(text);
    case 'mollusks':
      return /\bmussel\b|\boyster\b|\bclam\b|\bsquid\b|\boctopus\b|\bscallop\b/.test(text);
    case 'corn':
      return /\bcorn\b|\bmaize\b/.test(text);
    default:
      return false;
  }
}

export function matchesRule(name, rule) {
  if (rule?.id === 'custom' || String(rule?.id || '').startsWith('custom:')) {
    const word = String(rule.custom || '').trim().toLowerCase();
    if (word.length < 3) return false;
    return String(name || '').toLowerCase().includes(word);
  }
  return allergenHit(name, rule?.id);
}

function isMeat(name) {
  const text = String(name || '').toLowerCase();
  return /\bchicken\b|\bbeef\b|\blamb\b|\bgoat\b|\bmeat\b|\bturkey\b|\bpork\b|\bbacon\b|\bham\b/.test(text)
    || allergenHit(text, 'fish')
    || allergenHit(text, 'shellfish')
    || allergenHit(text, 'mollusks');
}

function isUnlabeledStock(name) {
  const text = String(name || '').toLowerCase();
  return /\bstock\b|\bbroth\b/.test(text) && !/vegetable|veggie|\bveg\b/.test(text);
}

function dietHit(name, diet) {
  const text = String(name || '').toLowerCase();
  const pork = /\bpork\b|\bbacon\b|\bham\b|\blard\b/.test(text);
  const alcohol = /\bwine\b|\bbeer\b|\balcohol\b/.test(text);
  if (diet === 'vegetarian') return isMeat(text) || isUnlabeledStock(text);
  if (diet === 'vegan') return isMeat(text) || isUnlabeledStock(text) || allergenHit(text, 'milk') || allergenHit(text, 'eggs') || /\bhoney\b/.test(text);
  if (diet === 'halal') return pork || alcohol || isUnlabeledStock(text);
  if (diet === 'kosher') return pork || allergenHit(text, 'shellfish') || allergenHit(text, 'mollusks');
  if (diet === 'gluten-free') return allergenHit(text, 'wheat');
  return false;
}

function labelFor(rule) {
  if (rule.id === 'custom' || String(rule.id).startsWith('custom:')) return String(rule.custom || 'custom').trim();
  return ALLERGENS.find((item) => item.id === rule.id)?.label || rule.id;
}

export function blockReason(recipe, life) {
  if (!life || typeof life !== 'object') return '';
  const names = ingredientNames(recipe);
  const rules = rulesOf(life);
  const diets = Array.isArray(life.diets) ? life.diets : [];
  const hard = rules.filter((rule) => HARD.has(rule.kind || 'allergy'));
  const dislikes = rules.filter((rule) => rule.kind === 'dislike');
  if ((hard.length || diets.length || (life.medical || []).includes('celiac')) && !names.length) return 'The ingredient list is missing, so this recipe is not used.';
  for (const rule of [...hard, ...dislikes]) {
    const hit = names.find((name) => matchesRule(name, rule));
    if (!hit) continue;
    const how = rule.kind === 'dislike'
      ? 'a dislike'
      : rule.kind === 'intolerance'
        ? 'an intolerance'
        : rule.kind === 'celiac'
          ? 'celiac disease'
          : rule.kind === 'restriction'
            ? 'a dietary restriction'
            : 'an allergy';
    return `${hit} matches ${labelFor(rule)} for ${rule.person} (${how}).`;
  }
  for (const diet of diets) {
    const hit = names.find((name) => dietHit(name, diet));
    if (hit) {
      const because = isUnlabeledStock(hit) ? `${hit} does not say what it is made from` : hit;
      return `${because} does not fit ${diet}. This is not a certification.`;
    }
  }
  if ((life.medical || []).includes('celiac')) {
    const hit = names.find((name) => allergenHit(name, 'wheat'));
    if (hit) return `${hit} matches Wheat for celiac disease. This is not a gluten-free certification.`;
  }
  if (diets.includes('kosher')) {
    const meat = names.find((name) => isMeat(name));
    const dairy = names.find((name) => allergenHit(name, 'milk'));
    if (meat && dairy) return `${meat} and ${dairy} appear in the same ingredient list. This is not a kosher certification.`;
  }
  return '';
}

export function hasHardConstraint(life) {
  if (!life || typeof life !== 'object') return false;
  return rulesOf(life).some((rule) => HARD.has(rule.kind || 'allergy')) || (Array.isArray(life.diets) && life.diets.length > 0) || (life.medical || []).includes('celiac');
}

function unique(list) {
  return [...new Set(list.filter(Boolean))];
}

export function householdHasChild(life) {
  return peopleOf(life).some((person) => person.child || (Number(person.age) > 0 && Number(person.age) < 18));
}

export function proteinAdvice(life) {
  const medical = Array.isArray(life?.medical) ? life.medical : [];
  if (medical.includes('kidney')) {
    return { grams: null, factor: null, weightKg: null, note: 'A protein number stays off. Use the target a clinician gave you for kidney disease.' };
  }
  if (householdHasChild(life)) {
    return { grams: null, factor: null, weightKg: null, note: 'Automatic protein and weight targets stay off when anyone in the household is under 18.' };
  }
  const weight = Number(life?.weightKg);
  if (!weight) return { grams: null, factor: null, weightKg: null, note: '' };
  if (weight < 30 || weight > 250) {
    return { grams: null, factor: null, weightKg: null, note: 'That body weight is outside the range this calculator accepts.' };
  }
  const factor = Math.min(2, Math.max(1.4, Number(life?.proteinFactor) || 1.6));
  const grams = Math.round(weight * factor);
  return {
    grams,
    factor,
    weightKg: weight,
    note: `Illustrative only: ${weight} kg × ${factor} g/kg = ${grams} g protein. These recipes are not labeled with verified protein grams, so the week is not checked against ${grams} g.`,
  };
}

export function namedProtein(recipe) {
  return ingredientNames(recipe).find((name) => /\bchicken\b|\beggs?\b|\bbeans?\b|\bpeanut\b|\btofu\b|\bpork\b|\bfish\b|\bchickpea\b|\bmeat\b|\bblack bean/i.test(name)) || '';
}

export function safetyNote(life, excluded = []) {
  if (!life || typeof life !== 'object') return '';
  const rules = rulesOf(life);
  const parts = [];
  const serious = rules.filter((rule) => HARD.has(rule.kind || 'allergy'));
  const dislikes = rules.filter((rule) => rule.kind === 'dislike');
  if (serious.length) {
    const labels = unique(serious.map(labelFor));
    parts.push(`Left out recipes whose ingredient names match ${labels.join(', ')}.`);
    if (serious.some((rule) => rule.severity === 'severe')) parts.push('A severe reaction is saved.');
    parts.push('Only written ingredient names were checked. Cross-contact, shared equipment, and manufacturing are unknown. This is not an allergy-safe label.');
  }
  if (dislikes.length && !serious.length) parts.push('Some recipes are hidden because a dislike matches an ingredient name. That is not an allergy check.');
  if (peopleOf(life).length > 1) parts.push("Every person's allergy and diet applies to the same meals. Separate additions are not written onto these recipes.");
  if (householdHasChild(life)) parts.push('Servings stay as written. Age-based portions are not calculated.');
  const goals = Array.isArray(life.goals) ? life.goals : [];
  if (householdHasChild(life) && goals.some((goal) => /lose-fat|recomp|weight/.test(goal))) {
    parts.push('Weight-loss targets stay off because a child is in this household.');
  }
  const medical = Array.isArray(life.medical) ? life.medical : [];
  if (medical.includes('celiac')) parts.push('Wheat ingredient names are left out for celiac disease. Cross-contact is unknown. This is not a gluten-free certification.');
  if (medical.length) parts.push("Carbohydrate, sodium, fat, and calorie targets are not on these recipes. Use a clinician's numbers. This plan does not invent them.");
  const modes = Array.isArray(life.modes) ? life.modes : [];
  if (modes.includes('budget') || goals.includes('save-money')) parts.push('Prices are not on these recipes, so a spending limit is not applied.');
  if (goals.some((goal) => /lose-fat|recomp/.test(goal)) && !householdHasChild(life)) parts.push('Fat-loss and calorie targets are not generated.');
  if (excluded.length && !serious.length && !dislikes.length && !medical.includes('celiac')) parts.push(`Left out ${excluded.length} recipes that do not fit the saved diet.`);
  return parts.join(' ');
}

export function screenRecipes(recipes, life) {
  const excluded = [];
  const kept = [];
  (recipes || []).forEach((recipe) => {
    const reason = blockReason(recipe, life);
    if (reason) excluded.push({ id: recipe.id, title: recipe.title, reason });
    else kept.push(recipe);
  });
  return { kept, excluded, note: safetyNote(life, excluded) };
}

export function goalWords(life) {
  const goals = Array.isArray(life?.goals) ? life.goals : [];
  const modes = Array.isArray(life?.modes) ? life.modes : [];
  const words = [];
  if (goals.some((goal) => /build-muscle|increase-protein|strength|recovery|performance/.test(goal)) || modes.includes('fit')) words.push('muscle protein');
  if (goals.some((goal) => /cook-faster|busy|meal-prep/.test(goal)) || modes.includes('quick')) words.push('quick');
  if ((life?.diets || []).includes('vegan')) words.push('vegan');
  if ((life?.diets || []).includes('vegetarian')) words.push('vegetarian');
  return words.join(' ');
}
