// Recipe amounts become whole packages. A price is read from the product page, not from a sample total.
import { recipeForServings, sameFood } from '../shared/pantry-match.js';

const AGENT = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';
const SHELVES = {
  beans: 'https://www.walmart.com/browse/food/beans/great-value/976759_976794_4879140_6822160/YnJhbmQ6R3JlYXQgVmFsdWUie',
  cans: 'https://www.walmart.com/browse/food/canned-vegetables/976759/Y2F0ZWdvcnk6Q2FubmVkIFZlZ2V0YWJsZXMie',
  produce: 'https://www.walmart.com/browse/food/fresh-produce/976759_976793',
  spices: 'https://www.walmart.com/browse/food/herbs-spices/976759/Y2F0ZWdvcnk6SGVyYnMgJiiBTcGljZXMie',
  oil: 'https://www.walmart.com/c/kp/vegetable-oil',
  rice: 'https://www.walmart.com/browse/food/canned-beans/976759_976794_4879140',
  beef: 'https://www.walmart.com/c/kp/ground-beef',
  tortillas: 'https://www.walmart.com/c/kp/corn-tortillas',
  flourTortillas: 'https://www.walmart.com/c/kp/flour-tortillas',
  cheese: 'https://www.walmart.com/c/kp/cheddar-cheese',
  cumin: 'https://www.walmart.com/c/kp/cumin',
  chili: 'https://www.walmart.com/c/kp/chili-powder',
  garlic: 'https://www.walmart.com/c/kp/fresh-garlic',
  lime: 'https://www.walmart.com/c/kp/lime',
  pasta: 'https://www.walmart.com/c/kp/spaghetti-pasta',
};

function cups(amount) {
  const value = Number(amount);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function choice(name) {
  const food = String(name || '').toLowerCase();
  if (/ground beef|\bbeef\b/.test(food)) return { shelf: 'beef', match: /ground beef(?!.*turkey)/i, note: 'Ground beef, bought as the package on the page.' };
  if (/flour tortilla/.test(food)) return { shelf: 'flourTortillas', match: /flour tortilla/i, note: 'Flour tortillas. The package may hold more than the card asks for.' };
  if (/tortilla/.test(food)) return { shelf: 'tortillas', match: /corn tortilla/i, note: 'Corn tortillas. The package may hold more than the card asks for.' };
  if (/cheddar|cheese/.test(food)) return { shelf: 'cheese', match: /cheddar cheese/i, note: 'Cheddar. An 8 oz bag is the package on the page, not a weighed cup from the card.' };
  if (/cumin/.test(food)) return { shelf: 'cumin', match: /ground cumin/i, note: 'Ground cumin.' };
  if (/chili powder/.test(food)) return { shelf: 'chili', match: /chili powder/i, note: 'Chili powder.' };
  if (/^garlic\b|\bgarlic clove/.test(food)) return { shelf: 'garlic', match: /fresh (?:whole )?garlic|garlic bulb fresh/i, note: 'Fresh garlic. The bulb is larger than the cloves on the card.' };
  if (/\blimes?\b/.test(food)) return { shelf: 'lime', match: /fresh limes?\b/i, note: 'Fresh limes.' };
  if (/cilantro|coriander leaves/.test(food)) return { shelf: 'produce', match: /cilantro/i, note: 'Fresh cilantro.' };
  if (/spaghetti|pasta/.test(food) && !/sauce/.test(food)) return { shelf: 'pasta', match: /spaghetti/i, note: 'Dry spaghetti.' };
  if (/white bean|great northern|navy/.test(food)) return { shelf: 'beans', match: /great northern beans(?!.*dried).*oz can/i, note: 'Canned white beans. One 15.5 oz can is under 2 cups, so the basket buys whole cans.' };
  if (/black bean/.test(food)) return { shelf: 'beans', match: /black beans.*oz can/i, note: 'Canned black beans, bought as whole cans.' };
  if (/bean/.test(food)) return { shelf: 'beans', match: /beans.*oz can/i, note: 'Bought as whole cans.' };
  if (/tomato/.test(food)) return { shelf: 'cans', match: /diced tomatoes/i, note: 'The recipe says tomato. Canned diced tomatoes are the packaged swap.' };
  if (/onion/.test(food) && !/green onion|spring onion/.test(food)) return { shelf: 'produce', match: /yellow onions?(?!.*powder)/i, note: 'One onion on the card. The package may be larger than one onion.' };
  if (/^salt$/.test(food)) return { shelf: 'spices', match: /plain salt|iodized salt|table salt/i, note: 'Salt is in the basket because My Kitchen does not confirm it.' };
  if (/oil/.test(food)) return { shelf: 'oil', match: /vegetable oil/i, note: 'Oil is in the basket because My Kitchen does not confirm it.' };
  if (/rice/.test(food)) return { shelf: 'rice', match: /long grain.*rice/i, note: 'Rice package.' };
  return null;
}

function unwanted(name, food) {
  if (/\b(?:3 pack|variety pack|24 pack)\b/i.test(name)) return true;
  if (/salt/.test(food) && /\b(?:garlic|onion|celery|seasoned|himalayan|pepper|tomato|sauce)\b/i.test(name)) return true;
  if (/oil/.test(food) && /\b(?:olive|sesame|spray)\b/i.test(name)) return true;
  if (/beef/.test(food) && /\b(?:turkey|chicken|plant|broth|meatless|sauce)\b/i.test(name)) return true;
  if (/tortilla/.test(food) && /\bchips?\b/i.test(name)) return true;
  if (/cheese|cheddar/.test(food) && /\b(?:sauce|cracker|mac|soup)\b/i.test(name)) return true;
  if (/garlic/.test(food) && /\b(?:powder|salt|seed|plant|grow|garden)\b/i.test(name)) return true;
  if (/chili/.test(food) && /\b(?:seasoning mix|beans|soup)\b/i.test(name)) return true;
  if (/pasta|spaghetti/.test(food) && /\bsauce\b/i.test(name)) return true;
  return false;
}

function countFor(item, picked) {
  const food = String(item.name || '').toLowerCase();
  const amount = cups(item.amount);
  if (/bean|tomato/.test(food) && /cup/.test(item.unit || '')) {
    const drained = /drained/i.test(`${item.note || ''} ${item.name || ''}`);
    const perCan = /tomato/.test(food) ? 1.75 : (drained ? 1.5 : 15.5 / 8);
    return Math.max(1, Math.ceil((amount || 1) / perCan - 1e-9));
  }
  if (/oz can/i.test(picked || '') && amount > 1 && /cup/.test(item.unit || '')) return Math.ceil(amount / (15.5 / 8) - 1e-9);
  return 1;
}

async function page(url, fetcher) {
  const response = await fetcher(url, {
    headers: { 'User-Agent': AGENT, Accept: 'text/html' },
    signal: AbortSignal.timeout(12000),
  }).catch(() => null);
  if (!response?.ok || typeof response.text !== 'function') return '';
  return response.text().catch(() => '');
}

function listed(html) {
  const seen = new Set();
  const rows = [];
  for (const match of String(html || '').matchAll(/\/ip\/([^"\\/]+)\/(\d+)/g)) {
    const path = match[0];
    if (seen.has(path)) continue;
    seen.add(path);
    rows.push({ name: decodeURIComponent(match[1]).replace(/-/g, ' '), url: `https://www.walmart.com${path}` });
  }
  return rows;
}

async function quote(url, fetcher) {
  const html = await page(url, fetcher);
  const price = html.match(/itemProp=["']price["'][^>]*>\s*(?:Now\s*)?\$(\d+\.\d{2})/i);
  const title = html.match(/<title>([^<]+)<\/title>/i)?.[1]?.replace(/\s+/g, ' ').trim() || '';
  const cents = price ? Math.round(Number(price[1]) * 100) : null;
  if (!cents) return null;
  return { title, priceCents: cents, url, checkedAt: new Date().toISOString() };
}

export async function priceRecipeBasket(recipe, { servings = 0, have = [], fetcher = fetch } = {}) {
  const scaled = recipeForServings(recipe, Number(servings) > 0 ? Number(servings) : Number(recipe?.servings) || 1);
  const shelves = new Map();
  const lines = [];
  for (const item of scaled.ingredients || []) {
    const name = item?.name || '';
    if (!name) continue;
    if (/^water$/i.test(name)) {
      lines.push({ name, role: 'prep', note: 'Tap water is for cooking, not a purchase.' });
      continue;
    }
    if ((have || []).some((food) => sameFood(food, name) || name.toLowerCase().includes(String(food || '').toLowerCase()))) {
      lines.push({ name, role: 'on-hand', note: 'Already on hand, so it is not in the basket.' });
      continue;
    }
    const plan = choice(name);
    if (!plan) {
      lines.push({ name, role: 'buy', quantity: 1, note: 'No packaged match yet, so this line is unpriced.', amount: item.amount, unit: item.unit || '' });
      continue;
    }
    if (!shelves.has(plan.shelf)) shelves.set(plan.shelf, page(SHELVES[plan.shelf], fetcher));
    const html = await shelves.get(plan.shelf);
    const candidates = listed(html).filter((row) => plan.match.test(row.name) && !unwanted(row.name, name));
    candidates.sort((a, b) => Number(/great value/i.test(b.name)) - Number(/great value/i.test(a.name)));
    candidates.splice(3);
    let product = null;
    let priced = null;
    for (const candidate of candidates) {
      product = candidate;
      priced = await quote(candidate.url, fetcher);
      if (priced) break;
    }
    const quantity = countFor(item, product?.name || '');
    lines.push({
      name,
      role: 'buy',
      quantity,
      packageName: priced?.title || product?.name || '',
      priceCents: priced?.priceCents || null,
      lineCents: priced?.priceCents ? priced.priceCents * quantity : null,
      url: priced?.url || product?.url || '',
      checkedAt: priced?.checkedAt || '',
      note: plan.note,
      scope: priced ? 'walmart-online-reference' : '',
    });
  }
  const priced = lines.filter((line) => Number.isInteger(line.lineCents));
  return {
    title: recipe?.title || '',
    servings: scaled.servings,
    lines,
    subtotalCents: priced.reduce((sum, line) => sum + line.lineCents, 0),
    unpriced: lines.filter((line) => line.role === 'buy' && !Number.isInteger(line.lineCents)).map((line) => line.name),
    scope: 'Walmart online reference. Not a branch pickup or shelf total. Tax and fees are not included.',
    checkedAt: new Date().toISOString(),
  };
}

export function basketSpeech(basket, budget) {
  if (!basket) return '';
  const parts = basket.lines.map((line) => {
    if (line.role === 'prep' || line.role === 'on-hand') return `${line.name}: ${line.note}`;
    const money = Number.isInteger(line.lineCents) ? ` $${(line.lineCents / 100).toFixed(2)} for ${line.quantity}` : ' price not on the page';
    const pack = line.packageName ? ` ${line.packageName}.` : '';
    return `${line.name}:${pack}${money}. ${line.note}${line.url ? ` ${line.url}` : ''}`;
  });
  const subtotal = basket.subtotalCents > 0 ? `Online reference subtotal $${(basket.subtotalCents / 100).toFixed(2)} before tax and fees.` : 'No online reference subtotal, because a package price was missing.';
  const gap = basket.unpriced.length ? `Still unpriced: ${basket.unpriced.join(', ')}.` : '';
  const cap = Number(budget) > 0
    ? (basket.subtotalCents > budget * 100
      ? `That online reference is already over the ${budget}-dollar basket, before tax, fees, and any unpriced line.`
      : `I won’t say the local ${budget}-dollar basket is confirmed.`)
    : '';
  return `${parts.join(' ')} ${subtotal} ${gap} ${basket.scope} ${cap}`.replace(/\s+/g, ' ').trim();
}
