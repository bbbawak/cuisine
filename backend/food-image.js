import fs from 'fs';
import path from 'path';
import { photoPrompt } from './images.js';

export const IMAGE_EVERYDAY = 'gpt-image-1-mini';
export const IMAGE_MONTHLY_DOLLARS = 25;

export function chooseImageRequest() {
  return {
    model: IMAGE_EVERYDAY,
    quality: 'low',
    size: '1024x1024',
    edit: false,
  };
}

export function imageDollars(usage) {
  if (!usage || typeof usage !== 'object') return null;
  const output = Number(usage.output_tokens ?? usage.completion_tokens ?? 0);
  const input = Number(usage.input_tokens ?? usage.prompt_tokens ?? 0);
  if (!Number.isFinite(output) || !Number.isFinite(input) || output < 0 || input < 0 || (output === 0 && input === 0)) return null;
  return (output * 8 + input * 2) / 1_000_000;
}

export function imagePrompt(recipe) {
  const base = photoPrompt(recipe).replace(/^A genuine photograph/, 'A photorealistic picture');
  return `${base} No text, letters, logos, or watermarks. Only foods named in the recipe.`.slice(0, 1200);
}

function kind(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'jpg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return 'png';
  if (bytes.slice(0, 4).toString() === 'RIFF') return 'webp';
  return '';
}

async function imageBytes(item) {
  if (item?.b64_json) return Buffer.from(item.b64_json, 'base64');
  if (!item?.url) return null;
  const response = await fetch(item.url);
  if (!response.ok) throw new Error('The image service link could not be downloaded.');
  return Buffer.from(await response.arrayBuffer());
}

export async function renderFoodImage(openai, recipe, { compact = false } = {}) {
  const spec = chooseImageRequest(recipe);
  // Stored pictures are WebP at 80% quality, around a tenth of the PNG size.
  const format = compact ? { output_format: 'webp', output_compression: 80 } : {};
  const prompt = imagePrompt(recipe);
  try {
    const response = spec.edit
      ? await openai.images.edit({ model: spec.model, image: recipe.referenceImage, prompt, size: spec.size, quality: spec.quality, n: 1 })
      : await openai.images.generate({ model: spec.model, prompt, size: spec.size, quality: spec.quality, n: 1, ...format });
    const bytes = await imageBytes(response.data?.[0]);
    const ext = bytes ? kind(bytes) : '';
    if (!bytes || bytes.length < 8000 || !ext) throw new Error('The image service returned no usable image.');
    return { bytes, model: spec.model, ext, usage: response.usage || null };
  } catch (error) {
    if (error.message === 'The image service returned no usable image.') throw error;
    const status = Number(error?.status || 0);
    const message = String(error?.message || 'Image generation failed.').replace(/sk-[A-Za-z0-9_-]+/g, 'sk-…');
    const failed = new Error(`${spec.model}: ${status || 'error'} ${message}`.slice(0, 280));
    failed.status = status || 502;
    throw failed;
  }
}

export function storeFoodImage(bytes, id, ext, roots) {
  const name = `${String(id).replace(/[^a-z0-9-]/gi, '')}.${ext}`;
  if (!name || name.startsWith('.')) throw new Error('That recipe cannot store an image.');
  for (const root of roots) {
    const dir = path.join(root, 'photos');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, name), bytes);
  }
  return `/photos/${name}`;
}

function budgetState(file, limit) {
  const cap = Math.min(IMAGE_MONTHLY_DOLLARS, Math.max(0, Number(limit) || IMAGE_MONTHLY_DOLLARS));
  const month = new Date().toISOString().slice(0, 7);
  let saved = {};
  try { saved = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { saved = {}; }
  if (saved.dollars == null && saved.spent != null && Number(saved.spent) >= Number(saved.limit || 0)) {
    return { month, dollars: cap, limit: cap, hold: 0, generations: Number(saved.spent) || 0 };
  }
  if (saved.month !== month) return { month, dollars: 0, limit: cap, hold: 0, generations: 0 };
  return { month, dollars: Number(saved.dollars) || 0, limit: cap, hold: Number(saved.hold) || 0, generations: Number(saved.generations) || 0 };
}

function writeBudget(file, state) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(state));
}

export function reserveImageBudget(file, limit = IMAGE_MONTHLY_DOLLARS) {
  const state = budgetState(file, limit);
  const used = state.dollars + state.hold;
  if (used >= state.limit) return { ok: false, dollars: state.dollars, limit: state.limit };
  state.hold = state.limit - state.dollars;
  writeBudget(file, state);
  return { ok: true, dollars: state.dollars, limit: state.limit };
}

export function settleImageBudget(file, dollars) {
  try {
    const state = JSON.parse(fs.readFileSync(file, 'utf8'));
    state.hold = 0;
    state.generations = Number(state.generations || 0) + 1;
    const measured = Number(dollars);
    state.dollars = Number.isFinite(measured) && measured >= 0 ? Number(state.dollars || 0) + measured : Number(state.limit || IMAGE_MONTHLY_DOLLARS);
    fs.writeFileSync(file, JSON.stringify(state));
  } catch { /* a missing budget file means the reservation was not kept */ }
}

export function releaseImageBudget(file) {
  try {
    const state = JSON.parse(fs.readFileSync(file, 'utf8'));
    state.hold = 0;
    fs.writeFileSync(file, JSON.stringify(state));
  } catch { /* a missing budget file means nothing was reserved */ }
}
