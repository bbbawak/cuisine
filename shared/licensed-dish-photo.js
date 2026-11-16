import { DISH_PHOTOS } from './dish-photos.js';

const fold = (value) => String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const HOST = /^https:\/\/(?:upload|thumb)\.wikimedia\.org\//;
const words = (value) => fold(decodeURIComponent(String(value || ''))).split(' ').filter((word) => word.length >= 4);
// A filename that names a different food is not used, even when the article title matched.
const CONFLICTS = ['banana', 'banane', 'eba', 'chicken', 'roti', 'plantain', 'plantin', 'fufu', 'fish'];
// A file that names one broth or diet is not a picture of a different one.
const STYLES = ['shoyu', 'shio', 'miso', 'tonkotsu', 'spicy', 'vegetarian', 'vegan'];
// These files depict a different plate from the recipe that would otherwise inherit them.
const SKIP = new Set(['green-curry', 'waakye', 'mbongo-tchobi', 'nasi-goreng', 'groundnut-soup', 'spaghetti-aglio-e-olio']);
// Short dish names never pass the four-letter check, so these point at a Commons file already stored for that dish.
const ALIASES = {
  'coq au vin': 'coq-au-vin',
  'tom yum shrimp soup': 'tom-yum',
  'classic beef burger': 'hamburger',
};

function usablePhoto(id, photo, photos) {
  if (!photo?.credit || !HOST.test(String(photo.image || ''))) return false;
  const nameText = fold(String(id).replace(/-/g, ' '));
  const nameWords = nameText.split(' ').filter((word) => word.length >= 4);
  const fileText = fold(decodeURIComponent(`${photo.file || ''} ${photo.image || ''}`));
  const article = fold(decodeURIComponent(photo.article || ''));
  const namedInFile = nameWords.some((word) => fileText.includes(word));
  const namedInArticle = nameWords.some((word) => article.includes(word));
  if (!namedInFile && !namedInArticle) return false;
  if (CONFLICTS.some((word) => fileText.includes(word) && !nameText.includes(word))) return false;
  // A lead image whose filename is another dish, such as fufu for groundnut soup, stays unused.
  if (!namedInFile) {
    const namesAnotherDish = Object.keys(photos || {}).some((otherId) => otherId !== id && fold(otherId.replace(/-/g, ' ')).split(' ').filter((word) => word.length >= 4).some((word) => fileText.includes(word)));
    if (namesAnotherDish) return false;
  }
  return true;
}

// A Commons photograph may stand in for a dish. It never replaces a cook's own picture,
// and a generated picture is never described as that photograph.
// The usable photo list and each title's answer are derived from the photo table alone, so they are computed once per table.
// The table size is part of the key, so a table that gains an entry is recomputed.
const RANKED = new WeakMap();
function rankedPhotos(photos) {
  const size = Object.keys(photos || {}).length;
  const cached = RANKED.get(photos);
  if (cached && cached.size === size) return cached;
  const ranked = Object.entries(photos || {}).filter(([id, photo]) => !SKIP.has(id) && usablePhoto(id, photo, photos));
  const entry = { size, ranked, answers: new Map() };
  RANKED.set(photos, entry);
  return entry;
}

// A two-word Latin name in a Commons credit is the photographer's username, not the subject.
// "Quercus acuta" is the person who photographed the shoyu ramen file. It is also a plant name.
export function explainPhotoCredit(credit, dishName = 'this dish') {
  const text = String(credit || '').replace(/\s+/g, ' ').trim();
  if (!text) return '';
  const author = (text.match(/^Photo:\s*([^·]+)/i) || [])[1]?.trim() || '';
  const license = (text.match(/\bCC(?:0| BY(?:-SA)?(?: [0-9.]+)?(?: [a-z]{2})?)\b/i) || [])[0] || '';
  const binomial = /^[A-Z][a-z]+ [a-z]+$/.test(author);
  if (!binomial) return text;
  const subject = String(dishName || 'this dish').trim() || 'this dish';
  return `Wikimedia Commons photograph of ${subject}. Photographer: ${author}.${license ? ` License: ${license}.` : ''}`;
}

function styleConflict(photo, title) {
  const file = fold(decodeURIComponent(`${photo?.file || ''} ${photo?.image || ''}`));
  const asked = fold(title);
  const askedStyles = STYLES.filter((word) => asked.includes(word));
  if (!askedStyles.length) return false;
  const fileStyles = STYLES.filter((word) => file.includes(word));
  return fileStyles.some((word) => !askedStyles.includes(word));
}

function credited(photo, title) {
  if (!photo || styleConflict(photo, title)) return null;
  return { ...photo, credit: explainPhotoCredit(photo.credit, title) };
}

export function chooseLicensedPhoto(title, photos = DISH_PHOTOS) {
  const text = fold(title);
  if (!text) return null;
  const alias = ALIASES[text];
  const named = alias ? photos[alias] : null;
  if (named?.credit && HOST.test(String(named.image || ''))) return credited(named, title);
  const table = rankedPhotos(photos);
  if (table.answers.has(text)) return table.answers.get(text);
  const exact = table.ranked.find(([id]) => id.replace(/-/g, ' ') === text);
  const edge = table.ranked.find(([id]) => {
    const name = id.replace(/-/g, ' ');
    return name.length >= 4 && (text.startsWith(`${name} `) || text.endsWith(` ${name}`));
  });
  const contained = table.ranked
    .map(([id, photo]) => ({ photo, name: id.replace(/-/g, ' ') }))
    .filter(({ name }) => name.length >= 4 && new RegExp(`(?:^| )${name}(?: |$)`).test(text))
    .sort((a, b) => b.name.length - a.name.length);
  const hit = [exact?.[1], edge?.[1], ...contained.map((item) => item.photo)].find((photo) => photo && !styleConflict(photo, title));
  const answer = hit ? credited(hit, title) : null;
  if (table.answers.size < 20000) table.answers.set(text, answer);
  return answer;
}
