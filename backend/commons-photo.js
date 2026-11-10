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
export async function commonsDishPhoto(title) {
  const name = String(title || '').trim().slice(0, 80);
  const stored = chooseLicensedPhoto(name);
  if (stored?.image) return fields(name, stored);
  if (name.length < 4) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const pageBody = await readJson(`https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=pageimages|description&piprop=name&titles=${encodeURIComponent(name)}`, controller.signal);
    const page = Object.values(pageBody?.query?.pages || {}).find((item) => item?.pageimage);
    if (!page?.pageimage) return null;
    const infoBody = await readJson(`https://en.wikipedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url|extmetadata|size&iiurlwidth=960&titles=${encodeURIComponent(`File:${page.pageimage}`)}`, controller.signal);
    const info = Object.values(infoBody?.query?.pages || {})[0]?.imageinfo?.[0];
    if (!info) return null;
    const meta = info.extmetadata || {};
    return commonsPhotoFrom(name, page, {
      thumburl: info.thumburl,
      width: Number(info.thumbwidth || info.width || 0),
      license: String(meta.LicenseShortName?.value || ''),
      artist: String(meta.Artist?.value || ''),
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
