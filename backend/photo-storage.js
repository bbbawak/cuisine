// Cloud storage for recipe pictures made while the site runs. Vercel cannot keep new files, so a
// picture for a recipe written on the live site is uploaded to a Supabase Storage bucket instead.
// Nothing here runs until SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set on the server; the key
// stays on the server and is never sent to the browser.

const TYPES = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

export function storageSettings(env = process.env) {
  const url = String(env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = String(env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const bucket = String(env.CUISINE_PHOTO_BUCKET || 'recipe-photos').trim();
  if (!url || !key || !/^https:\/\//.test(url) || !/^[a-z0-9][a-z0-9-]{1,61}$/.test(bucket)) return null;
  return { url, key, bucket, publicBase: `${url}/storage/v1/object/public/${bucket}/` };
}

// A stored picture is trusted only when it lives in this project's own public bucket.
export function isStoredPhoto(url, settings = storageSettings()) {
  return Boolean(settings && typeof url === 'string' && url.startsWith(settings.publicBase) && !url.slice(settings.publicBase.length).includes('..'));
}

export function photoName(id, ext) {
  const safe = String(id || '').toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
  if (!safe || !TYPES[ext]) throw new Error('That recipe cannot store an image.');
  return `recipes/${safe}-${Date.now().toString(36)}.${ext}`;
}

export async function uploadPhoto(bytes, id, ext, { settings = storageSettings(), fetcher = fetch } = {}) {
  if (!settings) throw Object.assign(new Error('Photo storage is not connected.'), { status: 503 });
  if (!bytes || !bytes.length) throw new Error('There is no picture to store.');
  const name = photoName(id, ext);
  const response = await fetcher(`${settings.url}/storage/v1/object/${settings.bucket}/${name}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${settings.key}`, apikey: settings.key, 'Content-Type': TYPES[ext], 'Cache-Control': '31536000', 'x-upsert': 'false' },
    body: bytes,
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw Object.assign(new Error(`Photo storage refused the picture (${response.status}). ${detail.slice(0, 160)}`.trim()), { status: 502 });
  }
  return `${settings.publicBase}${name}`;
}

// A picture at a fixed path, so a repeated job writes the same object instead of a new one. Used by the image
// pipeline: the path names the recipe, its content fingerprint, the prompt version and the variant.
export async function uploadObject(bytes, objectPath, contentType, { settings = storageSettings(), fetcher = fetch, upsert = true } = {}) {
  if (!settings) throw Object.assign(new Error('Photo storage is not connected.'), { status: 503 });
  if (!bytes || !bytes.length) throw new Error('There is no picture to store.');
  if (!/^[a-z0-9][a-z0-9/_.-]{2,200}$/i.test(objectPath) || objectPath.includes('..') || objectPath.includes('//')) throw new Error('That storage path is not allowed.');
  if (!Object.values(TYPES).includes(contentType)) throw new Error('That picture type is not allowed.');
  // The bucket refuses files over 5 MB. Say so here, in words, before the upload.
  if (bytes.length > 5 * 1024 * 1024) throw Object.assign(new Error('That picture is over the 5 MB the storage bucket allows.'), { status: 413 });
  const response = await fetcher(`${settings.url}/storage/v1/object/${settings.bucket}/${objectPath}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${settings.key}`, apikey: settings.key, 'Content-Type': contentType, 'Cache-Control': '31536000', 'x-upsert': upsert ? 'true' : 'false' },
    body: bytes,
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw Object.assign(new Error(`Photo storage refused the picture (${response.status}). ${detail.slice(0, 160)}`.trim()), { status: 502 });
  }
  return `${settings.publicBase}${objectPath}`;
}
