export type RuleKind = 'allergy' | 'intolerance' | 'dislike' | 'restriction' | 'celiac';
export type FoodRule = { id: string; kind: RuleKind; severity?: 'mild' | 'severe' | 'unknown'; custom?: string };
export type Person = { id: string; name: string; child: boolean; age: string; rules: FoodRule[] };
export type Life = {
  goals: string[];
  primary: string;
  modes: string[];
  people: Person[];
  diets: string[];
  medical: string[];
  maxMinutes: number;
  weightKg: string;
  proteinFactor: number;
};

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

export const GOAL_GROUPS = [
  { title: 'Fitness and body', items: [
    ['build-muscle', 'Build muscle'],
    ['lose-fat', 'Lose body fat'],
    ['gain-weight', 'Gain healthy weight'],
    ['maintain', 'Maintain current weight'],
    ['recomp', 'Body recomposition'],
    ['strength', 'Improve strength'],
    ['endurance', 'Improve endurance'],
    ['performance', 'Athletic performance'],
    ['recovery', 'Workout recovery'],
    ['fitness', 'General fitness'],
  ] },
  { title: 'Health', items: [
    ['balanced', 'Balanced meals'],
    ['increase-protein', 'Increase protein'],
    ['fiber', 'Increase fiber'],
    ['sodium', 'Reduce sodium'],
    ['sugar', 'Reduce added sugar'],
    ['heart', 'Heart health'],
    ['digestion', 'Digestive health'],
    ['variety', 'Food variety'],
    ['energy', 'Energy'],
    ['aging', 'Healthy aging'],
  ] },
  { title: 'Kitchen life', items: [
    ['save-money', 'Save money'],
    ['cook-faster', 'Cook faster'],
    ['meal-prep', 'Meal prep'],
    ['waste', 'Reduce food waste'],
    ['learn', 'Learn to cook'],
    ['explore', 'Explore cuisines'],
    ['family', 'Feed my family'],
    ['home', 'More home cooking'],
    ['busy', 'Busy schedule'],
    ['friends', 'Cook with friends'],
  ] },
];

export const MODES = [
  ['fit', 'Fit'],
  ['wellness', 'Wellness'],
  ['family', 'Family'],
  ['budget', 'Budget'],
  ['explore', 'Explore'],
  ['quick', 'Quick'],
];

export const DIETS = [
  ['vegetarian', 'Vegetarian'],
  ['vegan', 'Vegan'],
  ['halal', 'Halal'],
  ['kosher', 'Kosher'],
  ['gluten-free', 'Gluten-free'],
];

export const MEDICAL = [
  ['diabetes', 'Blood sugar'],
  ['pressure', 'Blood pressure'],
  ['cholesterol', 'Cholesterol'],
  ['kidney', 'Kidney disease'],
  ['celiac', 'Celiac disease'],
  ['pregnancy', 'Pregnancy'],
  ['breastfeeding', 'Breastfeeding'],
];

export const TIMES = [0, 10, 15, 20, 30, 45, 60];

export function emptyLife(): Life {
  return {
    goals: [],
    primary: '',
    modes: [],
    people: [{ id: 'you', name: 'You', child: false, age: '', rules: [] }],
    diets: [],
    medical: [],
    maxMinutes: 0,
    weightKg: '',
    proteinFactor: 1.6,
  };
}

export function goalLabel(id: string) {
  return GOAL_GROUPS.flatMap((group) => group.items).find((item) => item[0] === id)?.[1] || id;
}

function peopleOf(life: Life | null | undefined) {
  return Array.isArray(life?.people) ? life.people : [];
}

function rulesOf(life: Life | null | undefined) {
  return peopleOf(life).flatMap((person) => (person.rules || []).map((rule) => ({
    ...rule,
    person: person.name || 'Someone',
    child: person.child || (Number(person.age) > 0 && Number(person.age) < 18),
  })));
}

export function allergenHit(name: string, id: string) {
  const text = String(name || '').toLowerCase();
  switch (id) {
    case 'milk': {
      const stripped = text.replace(/peanut butter|almond butter|cashew butter|cocoa butter|shea butter|nut butter/g, '');
      return /\bmilk\b|\bdairy\b|\bcheese\b|\bfeta\b|\byogurt\b|\byoghurt\b|\bcream\b|\bbutter\b|\bwhey\b|\bcasein\b|\bghee\b/.test(stripped);
    }
    case 'eggs':
      return /\beggs?\b/.test(text);
    case 'peanuts':
      return /\bpeanut/.test(text);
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

function matchesRule(name: string, rule: FoodRule) {
  if (rule.id === 'custom' || rule.id.startsWith('custom:')) {
    const word = String(rule.custom || '').trim().toLowerCase();
    return word.length >= 3 && name.toLowerCase().includes(word);
  }
  return allergenHit(name, rule.id);
}

function isMeat(name: string) {
  const text = name.toLowerCase();
  return /\bchicken\b|\bbeef\b|\blamb\b|\bgoat\b|\bmeat\b|\bturkey\b|\bpork\b|\bbacon\b|\bham\b/.test(text)
    || allergenHit(text, 'fish') || allergenHit(text, 'shellfish') || allergenHit(text, 'mollusks');
}

function isUnlabeledStock(name: string) {
  const text = name.toLowerCase();
  return /\bstock\b|\bbroth\b/.test(text) && !/vegetable|veggie|\bveg\b/.test(text);
}

function dietHit(name: string, diet: string) {
  const text = name.toLowerCase();
  const pork = /\bpork\b|\bbacon\b|\bham\b|\blard\b/.test(text);
  const alcohol = /\bwine\b|\bbeer\b|\balcohol\b/.test(text);
  if (diet === 'vegetarian') return isMeat(text) || isUnlabeledStock(text);
  if (diet === 'vegan') return isMeat(text) || isUnlabeledStock(text) || allergenHit(text, 'milk') || allergenHit(text, 'eggs') || /\bhoney\b/.test(text);
  if (diet === 'halal') return pork || alcohol || isUnlabeledStock(text);
  if (diet === 'kosher') return pork || allergenHit(text, 'shellfish') || allergenHit(text, 'mollusks');
  if (diet === 'gluten-free') return allergenHit(text, 'wheat');
  return false;
}

const HARD = new Set(['allergy', 'intolerance', 'restriction', 'celiac']);

export function blockedReason(recipe: { ingredients?: { name: string }[] }, life: Life | null | undefined) {
  if (!life) return '';
  const names = (recipe.ingredients || []).map((item) => String(item?.name || '').trim()).filter(Boolean);
  const rules = rulesOf(life);
  const diets = life.diets || [];
  const hard = rules.filter((rule) => HARD.has(rule.kind || 'allergy'));
  const dislikes = rules.filter((rule) => rule.kind === 'dislike');
  if ((hard.length || diets.length || (life.medical || []).includes('celiac')) && !names.length) return 'The ingredient list is missing, so this recipe is not used.';
  for (const rule of [...hard, ...dislikes]) {
    const hit = names.find((name) => matchesRule(name, rule));
    if (!hit) continue;
    const label = rule.id === 'custom' || rule.id.startsWith('custom:') ? (rule.custom || 'custom') : (ALLERGENS.find((item) => item.id === rule.id)?.label || rule.id);
    const how = rule.kind === 'dislike' ? 'a dislike' : rule.kind === 'intolerance' ? 'an intolerance' : rule.kind === 'celiac' ? 'celiac disease' : rule.kind === 'restriction' ? 'a dietary restriction' : 'an allergy';
    return `${hit} matches ${label} for ${rule.person} (${how}).`;
  }
  for (const diet of diets) {
    const hit = names.find((name) => dietHit(name, diet));
    if (hit) return `${isUnlabeledStock(hit) ? `${hit} does not say what it is made from` : hit} does not fit ${diet}. This is not a certification.`;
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

export function householdHasChild(life: Life | null | undefined) {
  return peopleOf(life).some((person) => person.child || (Number(person.age) > 0 && Number(person.age) < 18));
}

export function proteinAdvice(life: Life | null | undefined) {
  if (!life) return { grams: null as number | null, note: '' };
  if ((life.medical || []).includes('kidney')) return { grams: null, note: 'A protein number stays off. Use the target a clinician gave you for kidney disease.' };
  if (householdHasChild(life)) return { grams: null, note: 'Automatic protein and weight targets stay off when anyone in the household is under 18.' };
  const weight = Number(life.weightKg);
  if (!weight) return { grams: null, note: '' };
  if (weight < 30 || weight > 250) return { grams: null, note: 'That body weight is outside the range this calculator accepts.' };
  const factor = Math.min(2, Math.max(1.4, Number(life.proteinFactor) || 1.6));
  const grams = Math.round(weight * factor);
  return { grams, note: `Illustrative only: ${weight} kg × ${factor} g/kg = ${grams} g protein. These recipes are not labeled with verified protein grams, so a week is not checked against ${grams} g.` };
}
