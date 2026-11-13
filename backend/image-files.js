// Turns one generated master picture into the files the app serves, and checks the picture before a person
// spends time reviewing it. Nothing here calls a paid service.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { storageSettings, uploadObject } from './photo-storage.js';

export const VARIANT_WIDTHS = [320, 640, 1280];

export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

// A 9x8 grayscale difference hash. Two pictures of different dishes should not look almost the same.
export async function differenceHash(bytes) {
  const { data } = await sharp(bytes).grayscale().resize(9, 8, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
  let bits = '';
  for (let y = 0; y < 8; y += 1) for (let x = 0; x < 8; x += 1) bits += data[y * 9 + x] > data[y * 9 + x + 1] ? '1' : '0';
  return BigInt(`0b${bits}`).toString(16).padStart(16, '0');
}

export function hammingDistance(a, b) {
  let diff = BigInt(`0x${a}`) ^ BigInt(`0x${b}`);
  let count = 0;
  while (diff) { count += Number(diff & 1n); diff >>= 1n; }
  return count;
}

// Mechanical checks. A pass does not mean the picture is right; it means a person can look at it.
export async function checkImage(bytes, { others = [], minLongSide = 1024 } = {}) {
  const issues = [];
  let meta;
  try { meta = await sharp(bytes).metadata(); } catch { return { passed: false, issues: ['not-an-image'], sha256: sha256(bytes) }; }
  const long = Math.max(meta.width || 0, meta.height || 0);
  const short = Math.min(meta.width || 0, meta.height || 0);
  if (!['jpeg', 'png', 'webp'].includes(meta.format)) issues.push(`format-${meta.format || 'unknown'}`);
  if (long < minLongSide) issues.push(`too-small-${meta.width}x${meta.height}`);
  if (short && long / short > 2) issues.push('aspect-too-wide');
  if (bytes.length < 20_000) issues.push('file-too-small');
  const stats = await sharp(bytes).stats();
  const spread = stats.channels.slice(0, 3).reduce((sum, channel) => sum + channel.stdev, 0) / 3;
  if (spread < 12) issues.push('flat-or-blank');
  const hash = sha256(bytes);
  const dhash = await differenceHash(bytes);
  for (const other of others) {
    if (other.sha256 && other.sha256 === hash) { issues.push(`same-file-as-${other.recipeId}`); continue; }
    if (other.dhash && hammingDistance(other.dhash, dhash) <= 4) issues.push(`looks-like-${other.recipeId}`);
  }
  return { passed: issues.length === 0, issues, width: meta.width, height: meta.height, format: meta.format, bytes: bytes.length, sha256: hash, dhash };
}

// The master is kept as a high-quality webp. Each variant is a smaller webp of the same picture.
export async function makeFiles(bytes) {
  const meta = await sharp(bytes).metadata();
  const master = await sharp(bytes).rotate().webp({ quality: 92 }).toBuffer();
  const variants = [];
  for (const width of VARIANT_WIDTHS) {
    const target = Math.min(width, meta.width || width);
    const data = await sharp(bytes).rotate().resize({ width: target, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
    variants.push({ name: width === 320 ? 'thumb' : width === 640 ? 'card' : 'hero', width, bytes: data });
  }
  return { master: { bytes: master, width: meta.width, height: meta.height }, variants };
}

export function objectBase(recipeId, key, promptVersion) {
  const safe = String(recipeId).toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
  if (!safe) throw new Error('That recipe cannot store an image.');
  return `recipe-images/${safe}/${key}-${String(promptVersion).replace(/[^a-z0-9-]/gi, '')}`;
}

// Supabase Storage when it is connected, otherwise a folder served beside the web app.
// The same fixed paths are used in both, so a repeated job rewrites the same files.
export function createImageStorage({ settings = storageSettings(), localRoots = [], fetcher } = {}) {
  const kind = settings ? 'supabase' : 'local';
  async function put(objectPath, bytes) {
    if (settings) return uploadObject(bytes, objectPath, 'image/webp', { settings, fetcher });
    if (!localRoots.length) throw Object.assign(new Error('Photo storage is not connected and no local folder is set.'), { status: 503 });
    for (const root of localRoots) {
      const target = path.join(root, 'photos', 'managed', objectPath);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, bytes);
    }
    return `/photos/managed/${objectPath}`;
  }
  return {
    kind,
    async store(recipeId, key, promptVersion, files) {
      const base = objectBase(recipeId, key, promptVersion);
      const master = await put(`${base}-master.webp`, files.master.bytes);
      const variants = [];
      for (const variant of files.variants) variants.push({ name: variant.name, width: variant.width, url: await put(`${base}-w${variant.width}.webp`, variant.bytes) });
      return { master, variants };
    },
  };
}
