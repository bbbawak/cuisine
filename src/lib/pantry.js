import { convertAmount, parseQuantity, sameFood as sameIngredient } from '../../shared/pantry-match.js';

const SPECIFIC = new Set(['paste', 'sauce', 'noodles', 'oil', 'butter', 'powder', 'stock', 'broth', 'cream', 'milk', 'cheese']);
const FILLER = new Set(['ground', 'fresh', 'dried', 'red', 'green', 'large', 'medium', 'chopped', 'whole', 'white', 'bag', 'of']);

const UNIT_ALIAS = {
  pc: 'piece', pcs: 'piece', piece: 'piece', pieces: 'piece',
  bag: 'bag', bags: 'bag',
  lb: 'lb', lbs: 'lb', pound: 'lb', pounds: 'lb',
  oz: 'oz', ounce: 'oz', ounces: 'oz',
  g: 'g', gram: 'g', grams: 'g',
  kg: 'kg',
  cup: 'cup', cups: 'cup',
  tbsp: 'tbsp', tablespoon: 'tbsp', tablespoons: 'tbsp',
  tsp: 'tsp', teaspoon: 'tsp', teaspoons: 'tsp',
  clove: 'clove', cloves: 'clove',
  can: 'can', cans: 'can',
  bunch: 'bunch', bunches: 'bunch',
  bottle: 'bottle', bottles: 'bottle',
  carton: 'carton', cartons: 'carton',
  ml: 'ml', milliliter: 'ml', milliliters: 'ml',
  l: 'l', liter: 'l', liters: 'l', litre: 'l', litres: 'l',
};

const BASE = {
  piece: ['count', 1],
  bag: ['bag', 1],
  bunch: ['bunch', 1],
  can: ['can', 1],
  bottle: ['bottle', 1],
  carton: ['carton', 1],
  clove: ['clove', 1],
  g: ['weight', 1],
  kg: ['weight', 1000],
  oz: ['weight', 28.3495],
  lb: ['weight', 453.592],
  tsp: ['volume', 1],
  tbsp: ['volume', 3],
  cup: ['volume', 48],
  ml: ['metric', 1],
  l: ['metric', 1000],
};

const GROUPS = [
  ['Produce', /spinach|tomato|onion|garlic|plantain|pepper|lettuce|carrot|banana|apple|potato|cucumber|greens|bitterleaf|fruit|herb/],
  ['Protein', /chicken|beef|pork|fish|egg|shrimp|tofu|bean|meat/],
  ['Dairy', /milk|cheese|yogurt|butter/],
  ['Grains', /rice|pasta|bread|flour|oat|noodle/],
];

function words(value) {
  return String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter((word) => word.length >= 3);
}

function stem(word) {
  if (SPECIFIC.has(word)) return word;
  if (word.endsWith('oes') && word.length > 4) return word.slice(0, -2);
  if (/(us|is|ss)$/.test(word)) return word;
  return word.endsWith('s') && word.length > 3 ? word.slice(0, -1) : word;
}

export function sameFood(a, b) {
  const left = words(a);
  const right = words(b);
  if (!left.length || !right.length) return false;
  const unmatched = right.filter((word) => SPECIFIC.has(stem(word)) && !left.some((piece) => stem(piece) === stem(word)));
  if (unmatched.length) return false;
  const core = right.filter((word) => !SPECIFIC.has(stem(word)) && !FILLER.has(word));
  if (core.length && core.every((word) => left.some((piece) => stem(piece) === stem(word)))) return true;
  return left.every((word) => right.some((piece) => stem(piece) === stem(word)));
}

export function canonicalUnit(value) {
  const key = String(value || '').toLowerCase().replace(/[^a-z]+/g, '');
  return UNIT_ALIAS[key] || '';
}

function familyOf(unit) {
  return BASE[unit] ? BASE[unit][0] : '';
}

function baseOf(unit) {
  return BASE[unit] ? BASE[unit][1] : 0;
}

// "12 eggs", "2 kg rice", "1 piece": counted food reads as a number and the food, not "12 piece Eggs".
export function amountPhrase(quantity, unit, name) {
  const amount = formatQty(quantity) || String(quantity || '');
  const counted = !unit || /^(pcs?|pieces?)$/i.test(String(unit).trim());
  const food = String(name || '').trim();
  const plain = food && food === food.replace(/\b\w/g, (c) => c.toUpperCase()) && !/\s/.test(food) ? food.toLowerCase() : food;
  if (counted) return food ? `${amount} ${plain}` : `${amount} ${Number(amount) === 1 ? 'piece' : 'pieces'}`;
  return [amount, unit, food].filter(Boolean).join(' ');
}

export function formatQty(value) {
  const rounded = Math.round(Number(value) * 10) / 10;
  if (!Number.isFinite(rounded)) return '';
  return String(rounded).replace(/\.0$/, '');
}

export function titleCase(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

const NOT_EDIBLE = /(?:^|[^a-z])(?:soaps?|detergents?|bleach|shampoos?|conditioners?|toothpastes?|lotions?|deodorants?|diapers?|batter(?:y|ies)|medicines?|vitamins?|supplements?|laundry|cleaners?|sponges?|tissues?|toilet papers?|paper towels?|trash bags?|light ?bulbs?|candles?|cosmetics?|makeups?|pet foods?|dog foods?|cat foods?|motor oils?|aluminum foils?|plastic wraps?|napkins?|charcoals?|pesticides?|razors?|body wash|hand soaps?|dish soaps?|fabric softeners?|air fresheners?|wipes|bandages?|pain reliefs?|magazines?)(?:[^a-z]|$)|^(?:tax|total|subtotal|change|cash|visa|mastercard|debit|credit|discount|coupon|deposit|bags?|fee|balance|payment|tender|cash back|change due|amount due)$/i;

export function isEdible(name) {
  const text = String(name || '').replace(/\s+/g, ' ').trim();
  if (text.length < 2) return false;
  if (NOT_EDIBLE.test(text)) return false;
  if (/^(food|item|prepared dish|meal|dish|grocery|unknown|misc|miscellaneous)$/i.test(text)) return false;
  return true;
}

const SHELF = /\b(rice|pasta|noodle|flour|sugar|oil|spice|seasoning|salt|broth|stock|paste|sauce|canned|dried|powder|bean|beans|lentil|plantain|onion|garlic|potato|oat|cereal|cracker|tea|coffee|honey|vinegar|coconut milk|condensed milk|evaporated milk|powdered milk|milk powder)\b/i;
const COLD = /\b(milk|yogurt|yoghurt|cheese|butter|cream|eggs?|chicken|beef|pork|fish|shrimp|salmon|tuna|tofu|spinach|lettuce|kale|greens|cilantro|parsley|basil|mint|dill|berr(?:y|ies)|grapes?|hummus|sausage|bacon|ham|turkey|lamb|goat|prawns?|crab|mussels?|oysters?|mozzarella|cheddar|ricotta|feta|cottage|kefir|juice|tomatoes?|peppers?|cucumber|carrots?)\b/i;

export function groceryStore(name) {
  const text = String(name || '');
  if (/\bfrozen\b/i.test(text)) return 'freezer';
  if (/\b(bell pepper|green pepper|scotch bonnet|jalapenos?|jalapeños?|habaneros?)\b/i.test(text)) return 'fridge';
  if (SHELF.test(text)) return 'pantry';
  if (COLD.test(text)) {
    if (/\b(black pepper|white pepper|peppercorn|cayenne|chili powder|chilli powder|pepper flakes|crushed pepper)\b/i.test(text)) return 'pantry';
    return 'fridge';
  }
  return 'pantry';
}

function voidTarget(name) {
  const text = String(name || '').replace(/\s+/g, ' ').trim();
  const marked = text.match(/^(?:void|return|refund|cancelled|canceled)\s+(.+)$/i);
  if (marked) return marked[1];
  if (/^(?:void|return|refund)$/i.test(text)) return '';
  return null;
}

export function reviewScannedGroceries(rows, kind) {
  if (!Array.isArray(rows)) return [];
  const voids = [];
  const kept = [];
  for (const row of rows.slice(0, 40)) {
    const name = String(row?.name || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    const negative = String(row?.quantity ?? '').trim().startsWith('-');
    const target = voidTarget(name);
    if (target !== null || negative) {
      voids.push(target || name.replace(/^(?:void|return|refund|cancelled|canceled)\s+/i, ''));
      continue;
    }
    if (!isEdible(name) || /^(?:(?:sales )?tax|sub\s*total|grand total|total|change due|amount due|balance due|discount|coupon|deposit|payment|tender|visa|cash|debit|mastercard|bag fee|loyalty|rewards?)\b/i.test(name)) continue;
    const amount = parseQuantity(row.quantity);
    const quantity = Number.isFinite(amount) && amount > 0 ? String(Number(amount.toPrecision(8))) : '';
    const pack = String(row.unit || '').trim().match(/^x\s*(\d+(?:\.\d+)?)\s+(.+)$/i);
    const packageSize = pack ? `${pack[1]} ${pack[2]}`.replace(/\s+/g, ' ').slice(0, 40) : '';
    kept.push({
      name,
      quantity: pack ? quantity : quantity,
      unit: pack ? '' : (quantity ? String(row.unit || '').trim().slice(0, 20) : ''),
      packageCount: pack ? quantity : '',
      packageSize,
      price: kind === 'receipt' ? String(row.price || '').slice(0, 20) : '',
      uncertain: row.uncertain === true || !quantity,
      location: groceryStore(name),
    });
  }
  for (const name of voids) {
    if (!name) continue;
    const index = kept.findIndex((item) => sameFood(item.name, name) || item.name.toLowerCase() === name.toLowerCase());
    if (index >= 0) kept.splice(index, 1);
  }
  return kept;
}

export function scanStamp(now = new Date()) {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function draft(partial) {
  return {
    name: titleCase(partial.name),
    quantity: partial.quantity || '',
    unit: partial.unit || '',
    location: partial.location || groceryStore(partial.name),
    purchased: partial.purchased || '',
    expires: '',
    uncertain: Boolean(partial.uncertain),
    note: partial.note || '',
    price: partial.price || '',
    source: partial.source || 'manual',
  };
}

/** @returns {Array<NonNullable<ReturnType<typeof parseChunk>>>} */
export function parseQuickAdd(text) {
  return String(text || '')
    .split(/[,;\n]|\band\b/i)
    .map((chunk) => parseChunk(chunk))
    .filter(Boolean);
}

function parseChunk(raw) {
  const text = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!text || /^\d+(?:\.\d+)?$/.test(text)) return null;
  const dozen = text.match(/^(a|an|\d+(?:\.\d+)?)\s+dozen\s+(.+)$/i);
  if (dozen) {
    const count = /a|an/i.test(dozen[1]) ? 1 : Number(dozen[1]);
    return draft({ name: dozen[2], quantity: formatQty(count * 12), unit: 'piece', source: 'manual' });
  }
  const match = text.match(/^(?:(a|an|\d+(?:\.\d+)?)\s+)?(?:(bags?|lbs?|pounds?|oz|ounces?|grams?|g|kg|cups?|pieces?|pcs?|pc|bunche?s?|cloves?|cans?|bottles?|cartons?)\s+)?(?:of\s+)?(.+)$/i);
  if (!match) return draft({ name: text, uncertain: true, source: 'manual' });
  const amount = match[1] ? (/a|an/i.test(match[1]) ? '1' : match[1]) : '';
  const unit = canonicalUnit(match[2] || '');
  const name = match[3];
  if (!name || /^(bags?|lbs?|of)$/i.test(name)) return null;
  return draft({
    name,
    quantity: amount,
    unit: unit || (amount ? 'piece' : ''),
    uncertain: !amount,
    source: 'manual',
  });
}

export function normalizeItem(item) {
  return {
    id: item.id || `pan-${Date.now()}`,
    name: item.name || 'Food',
    amount: item.amount || '',
    unit: item.unit || '',
    location: item.location || 'pantry',
    expires: item.expires || '',
    purchased: item.purchased || '',
    source: item.source || 'manual',
    lowAt: item.lowAt || '',
    updatedAt: item.updatedAt || '',
    uncertain: Boolean(item.uncertain),
    barcode: item.barcode || '',
    brand: item.brand || '',
    packageSize: item.packageSize || '',
    note: item.note || '',
    allergens: Array.isArray(item.allergens) ? item.allergens : [],
    labelPer100g: item.labelPer100g || null,
  };
}

export function mergeDrafts(existing, drafts) {
  const items = (existing || []).map(normalizeItem);
  const notes = [];
  drafts.forEach((entry, index) => {
    const name = titleCase(entry.name);
    if (!name) return;
    const unit = canonicalUnit(entry.unit) || entry.unit || '';
    const location = entry.location || 'pantry';
    const expires = entry.expires || '';
    const qty = parseQuantity(entry.quantity);
    const match = items.find((row) => sameFood(row.name, name)
      && (canonicalUnit(row.unit) || row.unit) === unit
      && (row.location || 'pantry') === location
      && (row.expires || '') === expires
      && parseQuantity(row.amount) > 0 && !row.uncertain
      && qty > 0 && !entry.uncertain);
    if (match) {
      const sum = parseQuantity(match.amount) + qty;
      notes.push(`${match.name} in the ${location}: ${match.amount} + ${formatQty(qty)} = ${formatQty(sum)}${unit ? ` ${unit}` : ''}.`);
      match.amount = formatQty(sum);
      match.updatedAt = new Date().toISOString();
      return;
    }
    items.push(normalizeItem({
      id: `pan-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      amount: qty > 0 ? formatQty(qty) : '',
      unit,
      location,
      expires,
      purchased: entry.purchased || '',
      source: entry.source || 'manual',
      uncertain: Boolean(entry.uncertain) || !(qty > 0),
      barcode: entry.barcode || '',
      brand: entry.brand || '',
      packageSize: entry.packageSize || '',
      note: entry.note || '',
      allergens: Array.isArray(entry.allergens) ? entry.allergens : [],
      labelPer100g: entry.labelPer100g || null,
      updatedAt: new Date().toISOString(),
    }));
  });
  return { items, notes };
}

export function quantityGaps(recipe, stock) {
  const gaps = [];
  (recipe.ingredients || []).forEach((item) => {
    const need = parseQuantity(item.amount);
    if (!Number.isFinite(need) || need <= 0) return;
    const batches = (stock || []).filter((row) => sameFood(row.name, item.name));
    if (!batches.length) return;
    const needUnit = canonicalUnit(item.unit) || 'piece';
    const family = familyOf(needUnit);
    if (!family) return;
    let have = 0;
    for (const batch of batches) {
      const unit = canonicalUnit(batch.unit) || (batch.unit ? '' : 'piece');
      const qty = Number(batch.amount);
      if (!unit || familyOf(unit) !== family || !Number.isFinite(qty)) return;
      have += qty * baseOf(unit);
    }
    const needBase = need * baseOf(needUnit);
    if (have + 0.05 >= needBase) return;
    const short = (needBase - have) / baseOf(needUnit);
    gaps.push({
      line: `${formatQty(short)} ${needUnit} ${item.name}`,
      sentence: `You have ${formatQty(have / baseOf(needUnit))} ${needUnit} ${item.name}. This recipe lists ${formatQty(need)} ${needUnit}.`,
    });
  });
  return gaps;
}

export function applyStock(recipe, stock) {
  if (!recipe?.availability || !stock?.length) return recipe;
  const gaps = quantityGaps(recipe, stock);
  if (!gaps.length) return recipe;
  const availability = {
    ...recipe.availability,
    missing: [...(recipe.availability.missing || [])],
    definingMissing: [...(recipe.availability.definingMissing || [])],
  };
  gaps.forEach((gap) => {
    if (!availability.missing.includes(gap.line)) availability.missing.push(gap.line);
  });
  if (availability.status === 'cook') availability.status = gaps.length <= 2 ? 'almost' : 'explore';
  else if (availability.status === 'almost' && availability.missing.length > 2) availability.status = 'explore';
  availability.quantityNote = gaps.map((gap) => gap.sentence).join(' ');
  return { ...recipe, availability };
}

export function deduct(items, uses) {
  const next = (items || []).map((item) => normalizeItem(item));
  const notes = [];
  const emptied = new Set();
  (uses || []).forEach((use) => {
    const qty = parseQuantity(use.quantity);
    const unit = canonicalUnit(use.unit) || (!use.unit ? 'piece' : '');
    if (!Number.isFinite(qty) || qty <= 0 || !familyOf(unit)) {
      notes.push(`${use.name} was left as it is because the amount could not be compared.`);
      return;
    }
    // Each batch is drawn down in its own unit: 3 tbsp of oil from a 1 l bottle, 3 cups of rice from a 2 kg bag.
    const inRow = (row) => { const rowUnit = canonicalUnit(row.unit) || (!row.unit ? 'piece' : ''); return rowUnit === unit ? qty : rowUnit ? convertAmount(qty, unit, rowUnit, row.name) : null; };
    let remaining = 1;
    const batches = next
      .filter((row) => sameIngredient(row.name, use.name) && !row.uncertain && inRow(row) !== null && parseQuantity(row.amount) > 0)
      .sort((a, b) => String(a.expires || '9999').localeCompare(String(b.expires || '9999')));
    if (!batches.length) {
      notes.push(`${use.name} has no matching measured stock in My Kitchen.`);
      return;
    }
    batches.forEach((row) => {
      if (remaining <= 1e-9) return;
      const have = parseQuantity(row.amount);
      const wanted = inRow(row) * remaining;
      const take = Math.min(have, wanted);
      // Three decimals, so 3 tbsp from a 1 l bottle is kept as 0.956 l instead of rounding back to 1.
      row.amount = String(Math.round((have - take) * 1000) / 1000);
      if (Number(row.amount) <= 0) emptied.add(row);
      row.updatedAt = new Date().toISOString();
      remaining -= wanted > 0 ? remaining * (take / wanted) : 0;
    });
    if (remaining > 0.02) notes.push(`${use.name} is now at 0. The recipe still listed more.`);
  });
  return { items: next.filter((row) => !emptied.has(row)), notes };
}

export function attention(item, today = new Date()) {
  if (!item?.expires || !/^\d{4}-\d{2}-\d{2}$/.test(item.expires)) return null;
  const exp = new Date(`${item.expires}T00:00:00`);
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const days = Math.round((exp.getTime() - start.getTime()) / 86400000);
  if (Number.isNaN(days)) return null;
  if (days < 0) return { kind: 'past', label: `Best-before date was ${item.expires}. Check it yourself.` };
  if (days <= 3) return { kind: 'soon', label: `Best before ${item.expires}.` };
  return null;
}

export function isLow(item) {
  if (item?.lowAt === undefined || item.lowAt === '') return false;
  const qty = Number(item.amount);
  const low = Number(item.lowAt);
  return Number.isFinite(qty) && Number.isFinite(low) && qty <= low;
}

export function foodGroup(name) {
  const text = String(name || '').toLowerCase();
  const found = GROUPS.find(([, pattern]) => pattern.test(text));
  return found ? found[0] : 'Other';
}

const NUMBER_WORDS = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, half: 0.5,
};

function numberWord(token) {
  const key = String(token || '').toLowerCase();
  if (NUMBER_WORDS[key] != null) return NUMBER_WORDS[key];
  const value = Number(key);
  return Number.isFinite(value) ? value : null;
}

// What a "used …" sentence would remove, checked against what My Kitchen records before anything is confirmed.
function consumeReview(food, stock) {
  const unit = canonicalUnit(food.unit) || 'piece';
  const rows = batchesOf(stock, food.name);
  const recorded = rows.reduce((sum, row) => {
    const rowUnit = canonicalUnit(row.unit) || 'piece';
    const amount = Number(row.amount);
    if (!Number.isFinite(amount)) return sum;
    const value = rowUnit === unit ? amount : convertAmount(amount, rowUnit, unit, row.name);
    return value === null ? sum : sum + value;
  }, 0);
  const said = amountPhrase(food.quantity, food.unit, food.name);
  if (rows.length && Number(food.quantity) > recorded + 1e-9) {
    const have = amountPhrase(recorded, food.unit, food.name);
    return { short: true, recorded, summary: `Only ${have} ${recorded === 1 ? 'is' : 'are'} recorded in My Kitchen, but you said ${said}. Confirming sets ${food.name.toLowerCase()} to zero. If you have more than My Kitchen shows, say “I actually have …” to correct the amount first.`, confirm: true };
  }
  return { summary: `Subtract ${said}.`, confirm: true };
}

function batchesOf(stock, name) {
  return (stock || []).filter((row) => sameFood(row.name, name));
}

function describeBatches(rows) {
  return rows.map((row) => `${amountPhrase(row.amount, row.unit, '')} in the ${row.location || 'pantry'}`).join(', ');
}

const UNIT_PATTERN = 'bags?|bunche?s?|bottles?|cartons?|cans?|lbs?|pounds?|ounces?|oz|grams?|kg|milliliters?|liters?|litres?|cups?|pieces?|pcs?|teaspoons?|tablespoons?|cloves?|tbsp|tsp|ml|lb|g|l';

function parseFoodAmount(text) {
  const original = String(text || '').trim().replace(/\s+/g, ' ');
  const another = /^another\b/i.test(original);
  const phrase = original.replace(/^(?:another|some)\s+/i, '').replace(/^(?:spoiled|rotten)\s+/i, '');
  const match = phrase.match(new RegExp(`^(half|\\d+(?:\\.\\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\\s+(?:a\\s+|an\\s+)?(?:(${UNIT_PATTERN})\\s+)?(?:of\\s+)?(?:the\\s+|my\\s+)?(.+)$`, 'i'));
  if (match) {
    const quantity = match[1].toLowerCase() === 'half' ? 0.5 : numberWord(match[1]);
    const unit = canonicalUnit(match[2] || '');
    const name = titleCase(match[3].replace(/^(?:spoiled|rotten)\s+/i, ''));
    if (!name || quantity == null) return null;
    return { name, quantity, unit: unit || 'piece', another };
  }
  const bag = phrase.match(new RegExp(`^(${UNIT_PATTERN})\\s+(?:of\\s+)?(.+)$`, 'i'));
  if (bag) {
    return { name: titleCase(bag[2]), quantity: 1, unit: canonicalUnit(bag[1]) || 'bag', another: true };
  }
  return null;
}

function findRecipe(name, recipes) {
  const needle = String(name || '').toLowerCase().trim();
  if (!needle) return null;
  return (recipes || []).find((recipe) => recipe.title.toLowerCase() === needle)
    || (recipes || []).find((recipe) => recipe.title.toLowerCase().includes(needle) || needle.includes(recipe.title.toLowerCase()));
}

export function cookUsage(recipe, servings, stock) {
  const base = Number(recipe.servings) || 1;
  const scale = (Number(servings) || base) / base;
  return (recipe.ingredients || []).map((item) => {
    const amount = Number(String(item.amount || '').replace(/[^0-9.]/g, ''));
    if (!amount) return null;
    const unit = canonicalUnit(item.unit) || 'piece';
    return {
      name: item.name,
      quantity: formatQty(amount * scale),
      unit,
      inKitchen: batchesOf(stock, item.name).length > 0,
    };
  }).filter(Boolean);
}

// The proposal's shape depends on what was said, so callers read it loosely.
/** @returns {any} */
export function parseStatement(text, stock = [], recipes = []) {
  const phrase = String(text || '').trim().replace(/[.?!]+$/g, '').replace(/\s+/g, ' ');
  if (!phrase) return { type: 'unknown', summary: 'Tell the kitchen what changed.', confirm: false };
  const lower = phrase.toLowerCase().replace(/^(?:i|we)\s+/, '').replace(/\s+(?:this morning|today|tonight|yesterday)$/i, '');
  if (/^how much\b/.test(lower)) {
    const name = titleCase(lower.replace(/^how much\s+(?:of\s+)?(?:the\s+|my\s+)?/, '').replace(/\s+do i have$/, ''));
    const rows = batchesOf(stock, name);
    return { type: 'query', name, summary: rows.length ? `${name}: ${describeBatches(rows)}.` : `No ${name} is in My Kitchen.`, confirm: false };
  }
  const moved = lower.match(/^(?:moved|move)\s+(?:the\s+|my\s+)?(.+?)\s+to\s+(?:the\s+)?(fridge|freezer|pantry)$/);
  if (moved) {
    const name = titleCase(moved[1]);
    const rows = batchesOf(stock, name);
    if (!rows.length) return { type: 'transfer', name, to: moved[2], summary: `No ${name} is in My Kitchen.`, confirm: false, blocked: true };
    return { type: 'transfer', name, to: moved[2], summary: `Move ${name} to the ${moved[2]}. The total stays ${describeBatches(rows)}.`, confirm: true };
  }
  if (/^(?:actually have|only have)\b/.test(lower) || /\bleft$/.test(lower)) {
    const body = lower.replace(/^(?:actually have|only have|have)\s+/, '').replace(/\s+left$/, '').replace(/,?\s+not\s+.+$/, '');
    const food = parseFoodAmount(body);
    if (!food) return { type: 'unknown', summary: 'Say the amount you actually have, such as “I actually have 8 eggs.”', confirm: false };
    const rows = batchesOf(stock, food.name);
    return { type: 'set', ...food, summary: `Set ${food.name} to ${amountPhrase(food.quantity, food.unit, '')}. This replaces ${rows.length ? describeBatches(rows) : 'what is stored'}, and does not add more.`, confirm: true };
  }
  if (/^have\s+/.test(lower)) {
    return { type: 'clarify', summary: 'Say “I bought …” to add food, or “I actually have …” to set the amount you have now.', confirm: false };
  }
  if (/^(?:threw away|thrown away|discarded|tossed)\b/.test(lower)) {
    const food = parseFoodAmount(lower.replace(/^(?:threw away|thrown away|discarded|tossed)\s+/, ''));
    if (!food) return { type: 'unknown', summary: 'Say what you threw away, and how much.', confirm: false };
    if (/half\s+(?:of\s+)?(?:the|my)\b/.test(lower) && food.unit === 'piece') return fractionAction('discard', food.name, stock);
    return { type: 'discard', ...food, summary: `Throw away ${amountPhrase(food.quantity, food.unit, food.name)}. This is recorded as food waste.`, confirm: true };
  }
  const finished = lower.match(/^finished\s+(?:the\s+|my\s+)?(.+)$/);
  if (finished) {
    const name = titleCase(finished[1]);
    const rows = batchesOf(stock, name);
    if (!rows.length) return { type: 'consume', name, summary: `No ${name} is in My Kitchen.`, confirm: false, blocked: true };
    return { type: 'consume', name, all: true, summary: `Remove all the ${name}: ${describeBatches(rows)}.`, confirm: true };
  }
  if (/^(?:used|ate|cooked)\s+half\b/.test(lower)) {
    const rest = lower.replace(/^(?:used|ate|cooked)\s+/, '');
    const food = parseFoodAmount(rest);
    if (food && !/^half\s+(?:of\s+)?(?:the|my)\b/.test(rest)) {
      return { type: 'consume', ...food, ...consumeReview(food, stock) };
    }
    return fractionAction('consume', rest.replace(/^half\s+(?:of\s+)?(?:the\s+|my\s+)?/, ''), stock);
  }
  const made = lower.match(/^(?:cooked|made)\s+(.+?)(?:\s+for\s+(\w+)\s+(?:people|persons|servings))?$/);
  if (made) {
    const food = parseFoodAmount(made[1]);
    if (food && /^\d|^(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|half)\b/i.test(made[1])) {
      return { type: 'consume', ...food, ...consumeReview(food, stock) };
    }
    const people = made[2] ? numberWord(made[2]) : null;
    const recipe = findRecipe(made[1], recipes);
    if (!recipe) return { type: 'cook', title: titleCase(made[1]), servings: people, summary: `Look up ${titleCase(made[1])} and review the amounts before anything is removed.`, confirm: true };
    const servings = people || recipe.servings || 1;
    return { type: 'cook', title: recipe.title, recipeId: recipe.id, servings, lines: cookUsage(recipe, servings, stock), summary: `Cook ${recipe.title} for ${servings}. Review these amounts before anything is removed.`, confirm: true };
  }
  if (/^(?:bought|added|got)\b/.test(lower)) {
    const body = lower.replace(/^(?:bought|added|got)\s+/, '');
    // An explicitly measured shopping update is one reviewed transaction. Do not
    // silently interpret an unknown second quantity as part of the first food.
    const chunks = body.split(/,\s*|\s+and\s+/i).map(x => x.replace(/^and\s+/i, '').trim()).filter(Boolean);
    if (chunks.length > 1) {
      const foods = chunks.map(parseFoodAmount);
      if (foods.some(row => !row || !(row.quantity > 0) || !isEdible(row.name))) {
        return { type:'unknown', summary:'Please give a measured amount for every food in that pantry update. Nothing was added.', confirm:false };
      }
      const entries = foods.map(food => ({...food, location:batchesOf(stock, food.name)[0]?.location || groceryStore(food.name)}));
      return {type:'batch-add', entries, confirm:true, summary:'Add '+entries.map(food=>amountPhrase(food.quantity, food.unit, food.name)+' to the '+food.location).join('; ')+'.'};
    }
    const food = parseFoodAmount(body);
    if (!food) return { type: 'unknown', summary: 'Say what you bought and how much.', confirm: false };
    const rows = batchesOf(stock, food.name);
    const where = rows[0]?.location || 'pantry';
    const sizeNote = food.another && rows[0] && familyOf(canonicalUnit(rows[0].unit)) && familyOf(canonicalUnit(rows[0].unit)) !== familyOf(food.unit)
      ? ` The ${food.unit} is kept as its own amount, because the size of that package is not known.`
      : '';
    return { type: 'add', ...food, location: where, summary: `Add ${amountPhrase(food.quantity, food.unit, food.name)} to the ${where}.${sizeNote}`, confirm: true };
  }
  if (/^(?:used|ate)\b/.test(lower)) {
    const food = parseFoodAmount(lower.replace(/^(?:used|ate)\s+/, ''));
    if (!food) return { type: 'unknown', summary: 'Say what you used and how much.', confirm: false };
    return { type: 'consume', ...food, ...consumeReview(food, stock) };
  }
  return { type: 'unknown', summary: 'Try “I bought 12 eggs”, “I used 3 eggs”, or “I cooked Jollof Rice for four people.”', confirm: false };
}

function fractionAction(type, nameText, stock) {
  const name = titleCase(String(nameText || '').replace(/^(?:of\s+)?(?:the\s+|my\s+)?/, ''));
  const rows = batchesOf(stock, name);
  if (!rows.length) return { type, name, summary: `No ${name} is in My Kitchen.`, confirm: false, blocked: true };
  const unit = canonicalUnit(rows[0].unit) || 'piece';
  if (rows.some((row) => (canonicalUnit(row.unit) || 'piece') !== unit && familyOf(canonicalUnit(row.unit) || 'piece') !== familyOf(unit))) {
    return { type, name, summary: `${name} is stored in more than one kind of unit. Say the amount to ${type === 'discard' ? 'throw away' : 'use'}.`, confirm: false, blocked: true };
  }
  const total = rows.reduce((sum, row) => sum + Number(row.amount) * baseOf(canonicalUnit(row.unit) || unit), 0) / baseOf(unit);
  return { type, name, quantity: Number(formatQty(total / 2)), unit, summary: `${type === 'discard' ? 'Throw away' : 'Subtract'} ${formatQty(total / 2)} ${unit}, half of the ${formatQty(total)} ${unit} of ${name}.`, confirm: true };
}

export function applyStatement(stock, action) {
  if (!action || action.blocked || action.type === 'query' || action.type === 'unknown' || action.type === 'clarify') {
    return { items: stock || [], summary: action?.summary || '', notes: [] };
  }
  if (action.type === 'batch-add') {
    const rows = action.entries || [];
    if (!rows.length) return {items:stock || [], summary:'No measured items were added.', notes:[]};
    const result = mergeDrafts(stock, rows.map(food=>({name:food.name, quantity:food.quantity, unit:food.unit, location:food.location, source:'speech'})));
    return {items:result.items, summary:action.summary, notes:result.notes};
  }
  if (action.type === 'add') {
    const result = mergeDrafts(stock, [{ name: action.name, quantity: action.quantity, unit: action.unit, location: action.location || 'pantry', source: 'speech' }]);
    return { items: result.items, summary: result.notes[0] || action.summary, notes: result.notes };
  }
  if (action.type === 'set') {
    const unit = canonicalUnit(action.unit) || action.unit;
    const family = familyOf(unit);
    const rows = batchesOf(stock, action.name);
    const comparable = rows.filter((row) => familyOf(canonicalUnit(row.unit) || 'piece') === family);
    if (rows.length && !comparable.length) {
      return { items: stock, summary: `${action.name} is not stored in ${unit}. Nothing was changed.`, notes: [] };
    }
    const kept = (stock || []).filter((row) => !comparable.includes(row));
    const location = comparable[0]?.location || 'pantry';
    if (Number(action.quantity) > 0) {
      kept.push(normalizeItem({ id: `pan-set-${Date.now()}`, name: titleCase(action.name), amount: formatQty(action.quantity), unit, location, source: 'correction', updatedAt: new Date().toISOString() }));
    }
    return { items: kept, summary: action.summary, notes: [] };
  }
  if (action.type === 'transfer') {
    const items = (stock || []).map((row) => (sameFood(row.name, action.name) ? { ...row, location: action.to, updatedAt: new Date().toISOString() } : row));
    return { items, summary: action.summary, notes: [] };
  }
  if (action.type === 'cook') {
    const uses = (action.lines || []).filter((line) => line.inKitchen && line.checked !== false);
    if (!uses.length) return { items: stock || [], summary: 'None of those ingredients are in My Kitchen, so nothing was removed.', notes: [] };
    const result = deduct(stock, uses);
    return { items: result.items, summary: action.summary, notes: result.notes };
  }
  const uses = action.all
    ? batchesOf(stock, action.name).map((row) => ({ name: row.name, quantity: row.amount, unit: row.unit || 'piece' }))
    : [{ name: action.name, quantity: action.quantity, unit: action.unit }];
  const result = deduct(stock, uses);
  return { items: result.items, summary: action.summary, notes: result.notes };
}

export function alreadyRecorded(log, key) {
  return Boolean(key && (log || []).some((entry) => entry.key === key));
}

export function proposals(recipe, stock) {
  return (recipe?.ingredients || []).map((item) => {
    const batches = (stock || []).filter((row) => sameIngredient(row.name, item.name) && !row.uncertain && parseQuantity(row.amount) > 0);
    if (!batches.length) return null;
    const amount = parseQuantity(item.amount);
    const unit = canonicalUnit(item.unit) || (!item.unit ? 'piece' : '');
    if (!Number.isFinite(amount) || amount <= 0 || !unit) return null;
    if (!batches.some(row => {
      const storedUnit = canonicalUnit(row.unit) || (!row.unit ? 'piece' : '');
      return storedUnit === unit || (storedUnit && convertAmount(amount, unit, storedUnit, row.name) !== null);
    })) return null;
    return {
      name: item.name,
      quantity: String(amount),
      unit,
      checked: !item.optional,
    };
  }).filter(Boolean);
}
