// Deterministic checks that a recipe's picture belongs to that recipe. No model is called and nothing is guessed:
// a picture is "match" only when its file names the dish, "mismatch" when the file names a different dish, and
// "unverified" when the file name says nothing. Unverified pictures need the review record or a person.
//
// These checks cannot see the pixels. They catch wrong mappings (a rice file on a goat dish), shared files, missing
// provenance and byte-identical copies under two dishes. A vision check, when one is run, is a second signal.

const GENERIC = new Set([
  'the', 'and', 'with', 'of', 'in', 'a', 'an', 'to', 'for', 'style', 'recipe', 'dish', 'photo', 'photograph', 'image', 'img', 'jpg', 'jpeg', 'png', 'webp',
  'hol', 'thumb', 'commons', 'wikipedia', 'file', 'hot', 'fresh', 'homemade', 'traditional', 'classic', 'simple', 'easy', 'best', 'cm', 'ng',
  'meat', 'soup', 'stew', 'sauce', 'salad', 'bowl', 'plate', 'plated', 'cooked', 'food',
]);

const fold = (text) => String(text || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// "tomatoes" and "tomato", "peppered" and "pepper": a light stem so file names and titles meet.
export function stem(word) {
  let w = fold(word);
  if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (w.length > 4 && /(?:ches|shes|sses|xes)$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('es') && /(?:to|po)es$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) w = w.slice(0, -1);
  if (w.length > 5 && w.endsWith('ed')) w = w.slice(0, -2);
  return w;
}

export function tokens(text, { keepGeneric = false } = {}) {
  return [...new Set(fold(decodeURIComponentSafe(text)).split(/[^a-z]+/).filter((word) => word.length >= 3 && (keepGeneric || !GENERIC.has(word))).map(stem))];
}

function decodeURIComponentSafe(text) {
  try { return decodeURIComponent(String(text || '')); } catch { return String(text || ''); }
}

// The part of a picture's address that names its subject. Opaque names (hashes, "IMG_1234") name nothing.
export function fileSubject(url) {
  const clean = String(url || '').split('?')[0].split('#')[0];
  const base = clean.split('/').pop() || '';
  const name = decodeURIComponentSafe(base).replace(/\.[a-z0-9]{2,5}$/i, '').replace(/^(?:\d+px-|\d{4}_)/i, '').replace(/^dish-/i, '').replace(/\(\d+\)|%\d+/g, ' ');
  const found = tokens(name);
  const opaque = /^[0-9a-f]{8,}$/i.test(name) || /^img[_-]?\d+/i.test(name) || !found.length;
  return { name, tokens: opaque ? [] : found, opaque };
}

export function recipeTokens(recipe) {
  const own = new Set(tokens([recipe.title, ...(recipe.aliases || [])].join(' ')));
  for (const word of tokens(String(recipe.id || '').replace(/-(?:cm|ng|jm|ht)$/i, ''))) own.add(word);
  return own;
}

// A recipe's defining words are those that make it that dish, so a file that names only a shared word (pepper) is not enough.
export function identityVerdict(recipe, all = []) {
  const image = String(recipe.image || '');
  if (!image) return { status: 'none', reason: 'No picture is attached. The card shows a labelled placeholder, never another dish.' };
  const subject = fileSubject(image);
  if (!subject.tokens.length) return { status: 'unverified', reason: 'The file name names no dish, so only the review record or a person can confirm it.' };
  const own = recipeTokens(recipe);
  const shared = subject.tokens.filter((word) => own.has(word));
  if (shared.length) return { status: 'match', reason: `The file names ${shared.join(', ')}, which is in the recipe's title or aliases.`, shared };
  const rivals = all.filter((other) => other.id !== recipe.id).map((other) => ({ id: other.id, hits: subject.tokens.filter((word) => recipeTokens(other).has(word)).length })).filter((item) => item.hits > 0).sort((a, b) => b.hits - a.hits);
  if (rivals.length) return { status: 'mismatch', reason: `The file names ${subject.tokens.join(', ')}, which fits ${rivals[0].id} and shares nothing with ${recipe.id}.`, rival: rivals[0].id };
  return { status: 'unverified', reason: `The file names ${subject.tokens.join(', ')}, which is in neither this recipe nor any other.` };
}

// A picture must say what it is. A generated picture is labelled as AI. A photograph names its credit.
export function provenanceProblems(recipe) {
  if (!recipe.image) return [];
  const problems = [];
  // A credit counts as a source only when it names who made the picture or which Commons file it is, and the licence.
  // "Wikimedia Commons, CC BY-SA" names neither, so nobody can check it or credit the photographer.
  const credit = String(recipe.credit || recipe.imageCredit || '');
  const specificCredit = /\b(?:CC0|CC BY|public domain)/i.test(credit) && (/\bFile:/i.test(credit) || credit.split(/[,·]/).filter((part) => part.trim()).length >= 3);
  const source = String(recipe.imageSource || (specificCredit ? 'photograph' : ''));
  if (!source) problems.push('The picture has no source recorded.');
  if (source === 'photograph' && !specificCredit) problems.push('The photograph has no credit.');
  if (source === 'photograph' && /^https?:/i.test(recipe.image) && !recipe.imageLicense) problems.push('The photograph hosted elsewhere has no licence recorded.');
  if (source === 'generated' && recipe.imageCredit) problems.push('A generated picture carries a photographer credit.');
  return problems;
}

// Two different dishes may never share one picture file.
export function sharedPictures(recipes) {
  const byImage = new Map();
  for (const recipe of recipes) if (recipe.image) byImage.set(recipe.image, [...(byImage.get(recipe.image) || []), recipe.id]);
  return [...byImage].filter(([, ids]) => ids.length > 1).map(([image, ids]) => ({ image, ids }));
}

// Pictures a person has looked at and recorded as correct, or as wrong. Reviewed entries settle an "unverified" file name.
export function applyReview(verdict, review) {
  if (!review) return verdict;
  if (review.status === 'rejected') return { status: 'mismatch', reason: `Reviewed and rejected: ${review.note || 'shows a different dish'}.`, reviewed: true };
  if (review.status === 'approved' && verdict.status === 'unverified') return { status: 'match', reason: `Reviewed and approved${review.by ? ` by ${review.by}` : ''}.`, reviewed: true };
  return verdict;
}
