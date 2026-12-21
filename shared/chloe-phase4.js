// Phase 4. A photo is read once for the question in this turn. An earlier picture is never reused.
// A photo cannot show the inside of food or its temperature.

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

const TASKS = {
  fridge: 'the inside of the fridge',
  ingredient: 'the ingredient',
  groceries: 'the groceries',
  receipt: 'the receipt',
  label: 'the product label',
  chicken: 'the chicken',
};

const NOT_GROCERY = /\b(?:soap|detergent|shampoo|conditioner|bleach|cleaner|paper towels?|toilet paper|tissues?|batter(?:y|ies)|diapers?|toothpaste|deodorant|cigarette|cigarettes|tobacco|cigar|zigarette)\b/i;

export function phase4Ask(message) {
  const text = fold(message);
  if (text.includes('look inside my fridge')) return { id: '049', task: 'fridge' };
  if (text.includes('what is this ingredient')) return { id: '050', task: 'ingredient' };
  if (text.includes('add these groceries to my kitchen')) return { id: '051', task: 'groceries' };
  if (text.includes('scan this receipt')) return { id: '052', task: 'receipt' };
  if (text.includes('is this coconut cream')) return { id: '053', task: 'label' };
  if (text.includes('does this chicken look cooked')) return { id: '054', task: 'chicken' };
  return null;
}

export function phase4Subject(task) {
  return TASKS[task] || 'this';
}

export function phase4PhotoAsk(task) {
  return `I need a new photo of ${phase4Subject(task)}. I won’t use an earlier picture. If I can’t read it, I’ll ask for another.`;
}

function cleanName(value) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, 80);
}

function amountOf(item) {
  const amount = cleanName(item?.amount || item?.quantity || '');
  return /^\d/.test(amount) || /^(?:one|two|three|four|five|six|seven|eight|nine|ten|a |an )\b/i.test(amount) ? amount : '';
}

export function phase4Items(parsed) {
  return (Array.isArray(parsed?.items) ? parsed.items : []).slice(0, 16).map((item) => ({
    name: cleanName(item?.name),
    uncertain: item?.uncertain !== false,
    amount: amountOf(item),
    unit: cleanName(item?.unit),
    location: /^(?:fridge|freezer|pantry)$/i.test(item?.location) ? String(item.location).toLowerCase() : '',
    grocery: item?.grocery !== false && !NOT_GROCERY.test(cleanName(item?.name)),
  })).filter((item) => item.name);
}

export function phase4Unreadable(parsed, items) {
  return parsed?.readable === false || parsed?.unreadable === true || !items.length;
}

export function phase4Reply(task, parsed) {
  const items = phase4Items(parsed);
  if (task === 'chicken') {
    const surface = cleanName(parsed?.surface).replace(/\b(?:cooked|done|ready|safe)\b/ig, '').trim();
    const seen = surface ? `On the surface I can see ${surface}. ` : '';
    return `${seen}A photo cannot show whether the chicken is cooked inside. Check the thickest part with a thermometer, away from bone. Chicken needs 165°F, 74°C.`.replace(/\s+/g, ' ').trim();
  }
  if (phase4Unreadable(parsed, task === 'label' ? [{ name: parsed?.labelText || '' }] : items)) {
    return `I can’t read this photo of ${phase4Subject(task)}. Take another, closer and in better light. I won’t use an earlier picture.`;
  }
  if (task === 'fridge') {
    const seen = items.filter((item) => !item.uncertain).map((item) => item.name);
    const unsure = items.filter((item) => item.uncertain).map((item) => item.name);
    const parts = [];
    if (seen.length) parts.push(`I can see ${seen.join(', ')}.`);
    if (unsure.length) parts.push(`I’m not sure about ${unsure.join(', ')}. A covered or blurry item stays uncertain.`);
    return parts.join(' ') || phase4PhotoAsk(task);
  }
  if (task === 'ingredient') {
    const item = items[0];
    if (!item || item.uncertain) return `I can’t tell what this is from the photo. Show me the label, or a closer picture of the ingredient.`;
    return `This looks like ${item.name}, from what is visible. If the label says otherwise, use the label.`;
  }
  if (task === 'groceries') {
    const lines = items.map((item) => {
      const where = item.location || 'unspecified';
      const amount = item.amount ? item.amount : 'quantity blank';
      return `${item.name}, ${amount}, ${where}`;
    });
    return `Here’s a draft from this photo. Nothing is saved yet. ${lines.join('; ')}. Say yes to add only the items that have a quantity. Blank quantities stay out.`;
  }
  if (task === 'receipt') {
    const foods = items.filter((item) => item.grocery && !item.uncertain);
    const unclear = items.filter((item) => item.grocery && item.uncertain);
    const skipped = items.filter((item) => !item.grocery);
    const parts = [];
    if (foods.length) parts.push(`Food lines I can read: ${foods.map((item) => item.amount ? `${item.amount} ${item.name}` : item.name).join(', ')}.`);
    if (unclear.length) parts.push(`Check these lines, they’re unclear: ${unclear.map((item) => item.name).join(', ')}.`);
    if (skipped.length) parts.push(`Left out, not groceries: ${skipped.map((item) => item.name).join(', ')}.`);
    if (!foods.length && !unclear.length) return 'I can’t read grocery lines on this receipt. Take another photo of the item list.';
    return `${parts.join(' ')} Nothing is added to My Kitchen.`;
  }
  if (task === 'label') {
    const text = cleanName(parsed?.labelText);
    const cream = /\bcoconut cream\b/i.test(text);
    const milk = /\bcoconut milk\b/i.test(text);
    if (cream && !milk) return `The label reads “${text}”. That’s coconut cream, not coconut milk.`;
    if (milk && !cream) return `The label reads “${text}”. That’s coconut milk, not coconut cream.`;
    return 'I can’t tell coconut cream from coconut milk in this photo. Take a closer picture of the words on the label.';
  }
  return phase4PhotoAsk(task);
}

export function phase4DraftItems(parsed) {
  return phase4Items(parsed).filter((item) => item.grocery).map((item) => ({
    name: item.name,
    amount: item.amount,
    unit: item.unit,
    location: item.location || 'pantry',
  }));
}
