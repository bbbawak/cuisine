import { isEdible, sameFood } from '../src/lib/pantry.js';

const NON_FOOD = /non-food|household|cleaning|cosmetics|pet-food|beauty|hygiene|open-beauty|open-pet/i;
const ATTRIBUTION = 'Open Food Facts, ODbL. This product is not stored as a Cuisine recipe.';

export class TsvRows {
  constructor() {
    this.header = null;
    this.field = '';
    this.row = [];
    this.quote = false;
  }

  push(text) {
    const rows = [];
    for (let index = 0; index < text.length; index += 1) {
      const char = text[index];
      if (this.quote) {
        if (char === '"') {
          if (text[index + 1] === '"') { this.field += '"'; index += 1; }
          else this.quote = false;
        } else this.field += char;
      } else if (char === '"') this.quote = true;
      else if (char === '\t') { this.row.push(this.field); this.field = ''; }
      else if (char === '\n') {
        this.row.push(this.field);
        this.field = '';
        const row = this.row;
        this.row = [];
        if (!this.header) this.header = row;
        else rows.push(row);
      } else if (char !== '\r') this.field += char;
    }
    return rows;
  }
}

function clean(value) {
  return String(value ?? '').replace(/\u0000/g, '');
}

function first(fields, names) {
  for (const name of names) {
    const value = clean(fields[name]).replace(/\s+/g, ' ').trim();
    if (value) return value;
  }
  return '';
}

function tags(value) {
  return clean(value).split(',').map((tag) => tag.trim()).filter(Boolean).slice(0, 12);
}

function nutrient(value) {
  if (value == null || String(value).trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function productFromFields(fields) {
  const code = clean(fields.code).replace(/\D/g, '');
  const name = first(fields, ['product_name', 'product_name_en', 'abbreviated_product_name', 'generic_name']).slice(0, 200);
  if (code.length < 8 || code.length > 14 || !name) return null;
  const categories = tags(fields.categories_tags || fields.categories);
  if (!isEdible(name) || NON_FOOD.test(`${name} ${categories.join(' ')}`)) return null;
  return {
    code,
    name,
    brand: first(fields, ['brands']).slice(0, 120),
    quantity: first(fields, ['quantity']).slice(0, 80),
    categories,
    allergens: tags(fields.allergens_tags || fields.allergens),
    ingredients: first(fields, ['ingredients_text', 'ingredients_text_en']).slice(0, 500),
    soldIn: tags(fields.countries_tags || fields.countries),
    kcal100g: nutrient(fields['energy-kcal_100g']),
    protein100g: nutrient(fields.proteins_100g),
    carbs100g: nutrient(fields.carbohydrates_100g),
    fat100g: nutrient(fields.fat_100g),
    sourceUrl: `https://world.openfoodfacts.org/product/${code}`,
  };
}

export function productFromRow(header, row) {
  const fields = {};
  header.forEach((key, index) => { if (!fields[key]) fields[key] = row[index] || ''; });
  return productFromFields(fields);
}

export function labelPer100g(product) {
  const facts = { calories: product.kcal100g, protein: product.protein100g, carbs: product.carbs100g, fat: product.fat100g };
  return Object.values(facts).every((value) => value == null) ? null : facts;
}

export function productMatchesIngredient(productName, ingredientName) {
  return sameFood(productName, ingredientName);
}

function placeName(tag) {
  return String(tag || '').replace(/^[a-z]{2}:/, '').replace(/-/g, ' ').replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

export function productPantryNote(product) {
  const facts = product.labelPer100g;
  const numbers = facts ? [
    facts.calories != null ? `${facts.calories} kcal` : '',
    facts.protein != null ? `${facts.protein} g protein` : '',
    facts.carbs != null ? `${facts.carbs} g carbohydrate` : '',
    facts.fat != null ? `${facts.fat} g fat` : '',
  ].filter(Boolean) : [];
  return [
    product.brand,
    product.size ? `Package size ${product.size}` : '',
    product.barcode ? `Barcode ${product.barcode}` : '',
    product.soldIn?.length ? `Sold in ${product.soldIn.map(placeName).join(', ')}` : '',
    product.allergens?.length ? `Label allergens: ${product.allergens.map(placeName).join(', ')}. This is the package label, not an allergen test.` : '',
    numbers.length ? `Label per 100 g: ${numbers.join(', ')}. This is not the cooked dish.` : '',
    product.attribution || ATTRIBUTION,
  ].filter(Boolean).join(' · ');
}

export { ATTRIBUTION as OPEN_FOOD_FACTS_ATTRIBUTION };
