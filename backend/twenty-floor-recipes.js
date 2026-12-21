// Brings every catalog country to at least 20 written recipes.
// A country that already had more than 20 gets 20 more.
// Home versions. Not kitchen-tested. A picture is attached only when a real Commons photo exists.

import { COUNTRY_PACKS } from './fill-dishes.js';
import { buildCountryRecipe } from './fill-country-recipes.js';
import { twentyFloorCuisineRows, twentyFloorExtraRows } from '../shared/twenty-floor-extra.js';
import { DISH_PHOTOS } from '../shared/dish-photos.js';
import { assessRecipe, servesRawFish } from '../shared/recipe-quality.js';
import { validateRecipe } from '../shared/recipe-contract.js';
import { normalizeRecipe } from '../shared/recipe-normalize.js';
import { matchCountry } from '../shared/world.js';
import { countryOf } from '../shared/cuisine.js';

function fold(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function slug(value) {
  return fold(value).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function placeOf(recipe) {
  return matchCountry(recipe.country)?.name || matchCountry(countryOf(recipe.cuisine))?.name || matchCountry(recipe.cuisine)?.name || '';
}

const RAW_NOTE = 'Buy the fish from a supplier who can confirm it is suitable for raw eating, including parasite control. Sushi-grade is not a US regulatory certification. Freezing does not remove every pathogen. Keeping fish cold does not make unsafe fish safe. Pregnant people, young children, older adults, and immunocompromised people should not eat this raw.';

function finishRecipe(pack, dish, usedIds) {
  const raw = buildCountryRecipe(pack, dish, usedIds, { prefix: 'n20', keepTitle: true });
  const noted = servesRawFish(raw) ? { ...raw, safetyNotes: [RAW_NOTE] } : raw;
  const recipe = normalizeRecipe(noted);
  const quality = assessRecipe(recipe);
  const contract = validateRecipe(recipe);
  const blocking = quality.findings.filter((finding) => finding.severity === 'critical' || finding.severity === 'major');
  if (blocking.length || contract.failed.length) {
    const why = [...blocking.map((finding) => finding.message), ...contract.failed.map((item) => `${item.id}: ${item.detail}`)].join(' | ');
    throw new Error(`${recipe.id}: ${why}`);
  }
  const photo = DISH_PHOTOS[slug(dish[1])];
  if (!photo?.image) return recipe;
  return {
    ...recipe,
    image: photo.image,
    imageSource: 'photograph',
    imageCredit: photo.credit || '',
    imageLabel: `${dish[1]}. Wikimedia Commons photograph of this dish.`,
  };
}

export function buildTwentyFloorRecipes(existing) {
  const titles = new Set(existing.map((recipe) => fold(recipe.title)));
  const countryCounts = new Map();
  for (const recipe of existing) {
    const name = placeOf(recipe);
    if (name) countryCounts.set(name, (countryCounts.get(name) || 0) + 1);
  }
  const packs = new Map();
  for (const pack of COUNTRY_PACKS) {
    if (!packs.has(pack.country)) packs.set(pack.country, { ...pack, dishes: [] });
    packs.get(pack.country).dishes.push(...pack.dishes);
  }
  const chosen = [];
  const short = [];
  for (const [country, have] of countryCounts) {
    const need = have < 20 ? 20 - have : have > 20 ? 20 : 0;
    if (!need) continue;
    const pack = packs.get(country);
    const pool = [];
    if (pack) {
      const seen = new Set();
      for (const dish of pack.dishes) {
        const key = fold(dish[1]);
        if (titles.has(key) || seen.has(key)) continue;
        seen.add(key);
        pool.push({ pack, dish });
      }
    }
    let taken = 0;
    for (const item of pool) {
      if (taken >= need) break;
      titles.add(fold(item.dish[1]));
      chosen.push(item);
      taken += 1;
    }
    if (taken < need) short.push({ country, cuisine: pack?.cuisine || '', code: pack?.code || '', left: need - taken });
  }
  const extras = twentyFloorExtraRows();
  for (const gap of short) {
    const rows = extras.filter((row) => row.country === gap.country && !titles.has(fold(row.title)));
    const pack = { country: gap.country, cuisine: rows[0]?.cuisine || gap.cuisine, code: (rows[0]?.code || gap.code || 'xx').toLowerCase() };
    let taken = 0;
    for (const row of rows) {
      if (taken >= gap.left) break;
      titles.add(fold(row.title));
      chosen.push({ pack, dish: [row.kind, row.title, row.extra] });
      taken += 1;
    }
    gap.left -= taken;
  }
  const unmet = short.filter((gap) => gap.left > 0);
  if (unmet.length) {
    throw new Error(`Twenty-floor countries still short:\n${unmet.map((gap) => `${gap.country} short ${gap.left}`).join('\n')}`);
  }
  const cuisineSources = [
    { label: 'Jamaican', countries: ['Jamaica'], keep: true },
    { label: 'Israeli', countries: ['Israel'], keep: true },
    { label: 'Lebanese', countries: ['Lebanon'], keep: true },
    { label: 'South Asian', countries: ['India'], keep: false },
    { label: 'West African', countries: ['Nigeria', 'Ghana', 'Senegal'], keep: false },
    { label: 'Caribbean', countries: ['Jamaica', 'Trinidad and Tobago'], keep: false },
    { label: 'Mediterranean', countries: ['Greece', 'Spain', 'Morocco'], keep: false },
    { label: 'Levantine', countries: ['Lebanon'], keep: false },
    { label: 'Middle Eastern', countries: ['Turkey', 'Iran'], keep: false },
  ];
  const cuisineCount = () => {
    const map = new Map();
    for (const recipe of existing) {
      const key = countryOf(recipe.cuisine);
      if (key) map.set(key, (map.get(key) || 0) + 1);
    }
    for (const item of chosen) {
      const key = countryOf(item.pack.cuisine);
      if (key) map.set(key, (map.get(key) || 0) + 1);
    }
    return map;
  };
  const takePackDish = (countries, label, keep) => {
    for (const country of countries) {
      const pack = packs.get(country);
      if (!pack) continue;
      for (const dish of pack.dishes) {
        const key = fold(dish[1]);
        if (titles.has(key)) continue;
        titles.add(key);
        chosen.push({
          pack: { country: pack.country, cuisine: keep ? pack.cuisine : label, code: String(pack.code || 'xx').toLowerCase() },
          dish,
        });
        return true;
      }
    }
    return false;
  };
  for (const source of cuisineSources) {
    while ((cuisineCount().get(source.label) || 0) < 20) {
      if (!takePackDish(source.countries, source.label, source.keep)) break;
    }
  }
  for (const row of twentyFloorCuisineRows()) {
    const key = countryOf(row.cuisine);
    if ((cuisineCount().get(key) || 0) >= 20 || titles.has(fold(row.title))) continue;
    titles.add(fold(row.title));
    chosen.push({
      pack: { country: row.country, cuisine: row.cuisine, code: row.code.toLowerCase() },
      dish: [row.kind, row.title, row.extra],
    });
  }
  const cuisineShort = [...cuisineCount().entries()].filter(([, count]) => count < 20 && count > 0);
  if (cuisineShort.length) {
    throw new Error(`Twenty-floor cuisines still short:\n${cuisineShort.map(([name, count]) => `${name} ${count}`).join('\n')}`);
  }
  const usedIds = new Set(existing.map((recipe) => recipe.id));
  const failures = [];
  const recipes = [];
  for (const item of chosen) {
    try {
      recipes.push(finishRecipe(item.pack, item.dish, usedIds));
    } catch (error) {
      failures.push(error.message);
    }
  }
  if (failures.length) throw new Error(`Twenty-floor recipes failed checks:\n${failures.slice(0, 40).join('\n')}`);
  return recipes;
}
