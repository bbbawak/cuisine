const fold = (value) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const HOST = /^https:\/\/(?:upload|thumb)\.wikimedia\.org\//;
const NOT_PHOTO = /(map|flag|logo|location|icon|coat[_ ]of[_ ]arms|seal|locator|\.svg$|\.gif$|\.tif)/i;
const FOOD = /\b(dish|food|cuisine|soup|stew|sauce|bread|cake|pastry|dessert|snack|salad|porridge|dumpling|curry|noodle|rice|meat|fish|drink|beverage|meal|sandwich|pie|recipe|plat|stew|grill|roast)\b/i;

function titleMatches(pageTitle, asked) {
  const page = fold(String(pageTitle || '').replace(/\(.*\)/, ''));
  const name = fold(asked);
  return Boolean(name) && (page === name || page.startsWith(`${name} `));
}

// A Wikipedia lead image may illustrate the dish that was asked for.
// The page title has to be that dish, the file has to be a free photograph, and the filename has to name it.
export function commonsPhotoFrom(title, page, info) {
  const asked = String(title || '').trim();
  const name = fold(asked);
  if (name.length < 4 || !titleMatches(page?.title, asked)) return null;
  const file = String(page?.pageimage || '');
  if (!file || NOT_PHOTO.test(file)) return null;
  const fileText = fold(decodeURIComponent(file));
  const namedInFile = name.split(' ').filter((word) => word.length >= 4).some((word) => fileText.includes(word));
  const styles = ['shoyu', 'shio', 'miso', 'tonkotsu', 'spicy', 'vegetarian', 'vegan'];
  const askedStyles = styles.filter((word) => name.includes(word));
  const fileStyles = styles.filter((word) => fileText.includes(word));
  if (askedStyles.length && fileStyles.some((word) => !askedStyles.includes(word))) return null;
  const description = String(page?.description || '');
  if (description && !FOOD.test(description)) return null;
  if (!namedInFile) return null;
  const url = String(info?.thumburl || '');
  const width = Number(info?.width || 0);
  if (!HOST.test(url) || width < 320) return null;
  const license = String(info?.license || '').replace(/<[^>]+>/g, '').trim();
  if (!license || /fair use|non-free|all rights reserved/i.test(license) || !/cc|public domain|cc0|gfdl/i.test(license)) return null;
  const artist = String(info?.artist || 'Unknown author').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Unknown author';
  return {
    image: url,
    imageCredit: `Photo: ${artist} · ${license} · Wikimedia Commons`,
    imageSource: 'photograph',
    imageLabel: `${asked}. Wikimedia Commons photograph of this dish, not a photograph of this exact preparation.`,
  };
}
