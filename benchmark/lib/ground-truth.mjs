// Loads the independent ground truth. Nothing here imports Cuisine's catalog, search, or ranking code.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const gt = (name) => path.join(ROOT, 'ground-truth', name);

const rows = (file) => readFileSync(gt(file), 'utf8').split('\n').filter((line) => line.trim() && !line.startsWith('#')).map((line) => line.split('|').map((part) => part.trim()));
const list = (value) => (value && value !== '-' ? value.split(';').map((part) => part.trim()).filter(Boolean) : []);

export function loadCountries() {
  const out = {};
  for (const [code, name, demonyms, continent, cities] of rows('countries.v1.txt')) {
    out[code] = { code, name, demonyms: list(demonyms), continent, cities: list(cities) };
  }
  return out;
}

export const slug = (value) => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Evidence is produced by verify-ground-truth.mjs. Without it every dish stays "curator-asserted".
export function loadEvidence() {
  const file = gt('evidence.v1.json');
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { checked: {} };
}

export function loadDishes({ verifiedOnly = false } = {}) {
  const evidence = loadEvidence().checked;
  const dishes = [];
  for (const [name, codes, aliases, defining, tier, wiki] of rows('dishes.v1.txt')) {
    const id = slug(name);
    const names = list(aliases);
    const latin = names.filter((alias) => !alias.startsWith('@'));
    const tagged = names.filter((alias) => alias.startsWith('@')).map((alias) => {
      const match = alias.match(/^@([a-z]{2,3}):(.*)$/);
      return match ? { lang: match[1], text: match[2] } : null;
    }).filter(Boolean);
    const check = evidence[id] || null;
    dishes.push({
      id,
      name,
      countries: list(codes.replace(/,/g, ';')),
      aliases: latin,
      taggedAliases: tagged,
      defining: list(defining),
      tier: tier === 'r' ? 'rare' : 'common',
      wikipedia: wiki === '~' || !wiki ? name : wiki,
      evidence: check ? check.status : 'curator-asserted',
      // A: Wikipedia names an asserted country. B: page exists, country not named. C: no usable Wikipedia page (provisional, reported separately).
      evidenceTier: check?.status === 'source-checked' ? 'A' : check?.status === 'page-exists-country-unconfirmed' ? 'B' : 'C',
      confirmedCountries: check?.confirmedCountries || [],
    });
  }
  return verifiedOnly ? dishes.filter((dish) => dish.evidenceTier !== 'C') : dishes;
}
