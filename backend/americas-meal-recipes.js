import { americasMealRows } from '../shared/americas-meals.js';
import { DISH_PHOTOS } from '../shared/dish-photos.js';
import { assessRecipe, servesRawFish } from '../shared/recipe-quality.js';
import { validateRecipe } from '../shared/recipe-contract.js';
import { normalizeRecipe } from '../shared/recipe-normalize.js';
import { buildCountryRecipe } from './fill-country-recipes.js';

function fold(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function slug(value) {
  return fold(value).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

const used = new Set();
const failures = [];

export const americasMealRecipes = americasMealRows().map((row) => {
  const raw = buildCountryRecipe(
    { country: row.country, cuisine: row.cuisine, code: row.code.toLowerCase() },
    [row.kind, row.title, row.extra],
    used,
    { prefix: 'am15', keepTitle: true },
  );
  const noted = servesRawFish(raw)
    ? { ...raw, safetyNotes: ['Buy the fish from a supplier who can confirm it is suitable for raw eating, including parasite control. Sushi-grade is not a US regulatory certification. Freezing does not remove every pathogen. Keeping fish cold does not make unsafe fish safe. Pregnant people, young children, older adults, and immunocompromised people should not eat this raw.'] }
    : raw;
  const recipe = normalizeRecipe(noted);
  const quality = assessRecipe(recipe);
  const contract = validateRecipe(recipe);
  const blocking = quality.findings.filter((finding) => finding.severity === 'critical' || finding.severity === 'major');
  if (blocking.length || contract.failed.length) {
    const why = [...blocking.map((finding) => finding.message), ...contract.failed.map((item) => `${item.id}: ${item.detail}`)].join(' | ');
    failures.push(`${recipe.id}: ${why}`);
  }
  const photo = DISH_PHOTOS[slug(row.title)];
  if (!photo?.image) return recipe;
  return {
    ...recipe,
    image: photo.image,
    imageSource: 'photograph',
    imageCredit: photo.credit || '',
    imageLabel: `${row.title}. Wikimedia Commons photograph of this dish.`,
  };
});

if (failures.length) throw new Error(`Americas meal recipes failed checks:\n${failures.join('\n')}`);
