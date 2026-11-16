import { foldSearch } from './catalog-search.js';

// Country browsing groups a dish under a shorter dish from the same country when the shorter
// name is the whole ending of the longer one: "Kagoshima ramen" stays with Ramen.
// A few recorded styles do not contain the family name. They still belong with that family.
const STYLE_FAMILY = new Map([
  ['maki', 'sushi'],
  ['temaki', 'sushi'],
  ['uramaki', 'sushi'],
  ['chirashi', 'sushi'],
  ['nigiri', 'sushi'],
  ['gunkan', 'sushi'],
  ['inari zushi', 'sushi'],
  ['oshi zushi', 'sushi'],
]);

export const BROWSE_CATEGORIES = [
  { id: 'noodles', label: 'Noodles', pattern: /\b(ramen|udon|soba|noodle|noodles|yakisoba|pho|pasta)\b/ },
  { id: 'rice', label: 'Rice', pattern: /\b(rice|donburi|onigiri|sushi|pilaf|biryani|jollof|risotto|paella)\b/ },
  { id: 'soups', label: 'Soups and stews', pattern: /\b(soup|stew|broth|chowder|sauce|ndole|eru|mbongo|nkui|kwem|folon|keleng|fumbwa)\b/ },
  { id: 'grilled', label: 'Grilled', pattern: /\b(grill|grilled|yakitori|tempura|fried|kebab|roast|roasted|braise|soya)\b/ },
  { id: 'street', label: 'Street food', pattern: /\b(takoyaki|okonomiyaki|gyoza|dumpling|street|accra|puff|beignet|mekala|manioc)\b/ },
  { id: 'desserts', label: 'Desserts', pattern: /mochi|\b(dessert|cake|sweet|pudding|ice cream)\b/ },
  { id: 'starches', label: 'Starches', pattern: /\b(fufu|bobolo|miondo|garri|gari|achu|millet|plantain|cocoyam|ntouba)\b/ },
  { id: 'wraps', label: 'Leaf-wrapped', pattern: /\b(koki|ekoki|ekwang|kwacoco|ndomba|bitetam)\b/ },
  { id: 'drinks', label: 'Drinks', pattern: /\b(juice|wine|matango|bissap)\b/ },
];

export function browseCategory(name, kinds = []) {
  const text = foldSearch([name, ...(Array.isArray(kinds) ? kinds : [])].join(' '));
  return BROWSE_CATEGORIES.find((item) => item.pattern.test(text))?.id || '';
}

function suffixFamily(name, names) {
  const words = foldSearch(name).split(' ').filter(Boolean);
  for (let length = words.length - 1; length >= 1; length -= 1) {
    const tail = words.slice(words.length - length).join(' ');
    if (names.has(tail)) return tail;
  }
  return '';
}

// One card per dish family. Variants stay searchable by their own names.
export function browseCountry(hits, { kind = '' } = {}) {
  const list = Array.isArray(hits) ? hits.filter((hit) => hit?.name) : [];
  const names = new Set(list.map((hit) => foldSearch(hit.name)));
  const byName = new Map(list.map((hit) => [foldSearch(hit.name), hit]));
  const grouped = new Map();
  for (const hit of list) {
    const folded = foldSearch(hit.name);
    const family = (STYLE_FAMILY.get(folded) && names.has(STYLE_FAMILY.get(folded)) ? STYLE_FAMILY.get(folded) : '') || suffixFamily(hit.name, names);
    const headName = family && byName.has(family) ? family : folded;
    const head = byName.get(headName);
    const current = grouped.get(headName) || { hit: head, variants: 0 };
    if (headName !== folded) current.variants += 1;
    grouped.set(headName, current);
  }
  const heads = [...grouped.values()].map(({ hit, variants }) => ({ ...hit, variantCount: variants, category: browseCategory(hit.name, hit.kinds) }));
  const categories = BROWSE_CATEGORIES.map((item) => ({ id: item.id, label: item.label, count: heads.filter((hit) => hit.category === item.id).length })).filter((item) => item.count);
  const selected = BROWSE_CATEGORIES.some((item) => item.id === kind) ? kind : '';
  const visible = selected ? heads.filter((hit) => hit.category === selected) : heads;
  const buckets = new Map();
  for (const hit of visible) {
    const key = hit.category || 'other';
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(hit);
  }
  const rank = (hit) => (hit.image ? 0 : 4) + (hit.recipeId ? 0 : 1) + foldSearch(hit.name).split(' ').length;
  for (const bucket of buckets.values()) bucket.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  const order = [...BROWSE_CATEGORIES.map((item) => item.id), 'other'];
  const mixed = [];
  if (selected) mixed.push(...(buckets.get(selected) || []));
  else {
    let pending = true;
    while (pending) {
      pending = false;
      for (const id of order) {
        const bucket = buckets.get(id);
        if (bucket?.length) { mixed.push(bucket.shift()); pending = true; }
      }
    }
  }
  // A dish recorded for this country alone leads a dish that is only shared with other countries.
  const primary = mixed.filter((hit) => (hit.countryCodes || []).length <= 1);
  const shared = mixed.filter((hit) => (hit.countryCodes || []).length > 1);
  const results = primary.length && shared.length ? [...primary, ...shared] : mixed;
  return { results, total: results.length, categories };
}
