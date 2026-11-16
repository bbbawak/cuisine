import { chooseLicensedPhoto } from '../shared/licensed-dish-photo.js';
import { commonsPhotoFrom } from '../shared/commons-photo.js';

const AGENT = { 'User-Agent': 'CuisineApp/1.0 (recipe photographs; https://chefbuddy-gamma.vercel.app)' };

function fields(title, photo) {
  return {
    image: photo.image,
    imageCredit: photo.credit || photo.imageCredit || '',
    imageSource: 'photograph',
    imageLabel: photo.imageLabel || `${title}. Wikimedia Commons photograph of this dish, not a photograph of this exact preparation.`,
  };
}

async function readJson(url, signal) {
  const response = await fetch(url, { headers: AGENT, signal });
  if (!response.ok) return null;
  return response.json();
}

// A stored Commons photograph is used first. Otherwise the English Wikipedia article for that exact dish is checked.
// There is no invented URL and no call to the paid image model.
function lookupNames(title) {
  const name = String(title || '').trim().slice(0, 80);
  const shorter = name.split(/\s+\b(?:with|and|for|served|using)\b/i)[0].trim();
  return [...new Set([name, shorter].filter((item) => item.length >= 4))];
}

export async function commonsDishPhoto(title) {
  const names = lookupNames(title);
  const name = names[0] || '';
  for (const asked of names) {
    const stored = chooseLicensedPhoto(asked);
    if (stored?.image) return fields(asked, stored);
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
      const photo = commonsPhotoFrom(asked, page, {
        thumburl: info.thumburl,
        width: Number(info.thumbwidth || info.width || 0),
        license: String(meta.LicenseShortName?.value || ''),
        artist: String(meta.Artist?.value || ''),
      });
      if (photo?.image) return photo;
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
