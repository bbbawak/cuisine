import { chooseLicensedPhoto } from '../shared/licensed-dish-photo.js';
import { commonsPhotoFrom } from '../shared/commons-photo.js';

const AGENT = { 'User-Agent': 'CuisineApp/1.0 (recipe photographs; https://chefbuddy-gamma.vercel.app)' };
const fold = (value) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function fields(title, photo) {
  const name = String(title || '').trim() || 'This dish';
  return {
    image: photo.image,
    imageCredit: photo.credit || photo.imageCredit || '',
    imageSource: 'photograph',
    // Keep the cook's dish name on the label even when Wikipedia redirected (Pizza Fries → Cheese fries).
    imageLabel: `${name}. Wikimedia Commons photograph of this dish, not a photograph of this exact preparation.`,
  };
}

async function readJson(url, signal) {
  const response = await fetch(url, { headers: AGENT, signal });
  if (!response.ok) return null;
  return response.json();
}

// A stored Commons photograph is used first. Otherwise the English Wikipedia article for that dish is checked.
// Wikipedia redirects count: "Pizza Fries" → "Cheese fries" still uses that article's free lead photo.
// There is no invented URL and no call to the paid image model.
function lookupNames(title) {
  const name = String(title || '').trim().slice(0, 80);
  const shorter = name.split(/\s+\b(?:with|and|for|served|using)\b/i)[0].trim();
  return [...new Set([name, shorter].filter((item) => item.length >= 4))];
}

export function matchTitleForPage(asked, page, redirects = []) {
  const pageTitle = String(page?.title || '').trim();
  if (!pageTitle) return asked;
  const hop = redirects.find((row) => fold(row?.from) === fold(asked));
  if (hop && fold(hop.to) === fold(pageTitle)) return pageTitle;
  return asked;
}

export async function commonsDishPhoto(title) {
  const names = lookupNames(title);
  const shownAs = names[0] || String(title || '').trim();
  for (const asked of names) {
    const stored = chooseLicensedPhoto(asked);
    if (stored?.image) return fields(shownAs, stored);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    for (const asked of names) {
      const pageBody = await readJson(`https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=pageimages|description&piprop=name&titles=${encodeURIComponent(asked)}`, controller.signal);
      const page = Object.values(pageBody?.query?.pages || {}).find((item) => item?.pageimage);
      if (!page?.pageimage) continue;
      const infoBody = await readJson(`https://en.wikipedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url|extmetadata|size&iiurlwidth=960&titles=${encodeURIComponent(`File:${page.pageimage}`)}`, controller.signal);
      const info = Object.values(infoBody?.query?.pages || {})[0]?.imageinfo?.[0];
      if (!info) continue;
      const meta = info.extmetadata || {};
      const matchAs = matchTitleForPage(asked, page, pageBody?.query?.redirects || []);
      const photo = commonsPhotoFrom(matchAs, page, {
        thumburl: info.thumburl,
        width: Number(info.thumbwidth || info.width || 0),
        license: String(meta.LicenseShortName?.value || ''),
        artist: String(meta.Artist?.value || ''),
      });
      if (photo?.image) return fields(shownAs, photo);
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
