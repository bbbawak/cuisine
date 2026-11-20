// Recipes that were written only in grams or millilitres also get cups, tablespoons, or teaspoons.
// The original weight stays in the note. Pieces, cups, and spoons that are already there stay as written.

const CUP_ML = 240;
const TBSP_ML = 15;
const TSP_ML = 5;

function roundQuarter(value) {
  return Math.max(0.25, Math.round(value * 4) / 4);
}

function noteWith(item, extra) {
  const note = [item.note, extra].filter(Boolean).join(' · ');
  return note ? { ...item, note } : item;
}

function asMeasure(item, amount, unit, about) {
  const next = noteWith(item, about);
  return { ...next, amount: String(amount), unit };
}

function grams(amount, unit) {
  if (unit === 'g' || unit === 'gram' || unit === 'grams') return amount;
  if (unit === 'kg') return amount * 1000;
  return null;
}

function millilitres(amount, unit) {
  if (unit === 'ml') return amount;
  if (unit === 'l' || unit === 'liter' || unit === 'liters' || unit === 'litre' || unit === 'litres') return amount * 1000;
  return null;
}

function fromMl(item, ml) {
  if (ml >= 60) return asMeasure(item, roundQuarter(ml / CUP_ML), 'cup', `about ${Math.round(ml)} ml · US cup (240 ml)`);
  if (ml >= 15) return asMeasure(item, Math.max(1, Math.round(ml / TBSP_ML)), 'tbsp', `about ${Math.round(ml)} ml`);
  return asMeasure(item, Math.max(1, Math.round(ml / TSP_ML)), 'tsp', `about ${Math.round(ml)} ml`);
}

function fromGrams(item, g) {
  const name = item.name.toLowerCase();
  const about = `about ${Math.round(g)} g`;
  if (/butter|ghee/.test(name)) {
    if (g >= 120) return asMeasure(item, roundQuarter(g / 227), 'cup', about);
    return asMeasure(item, Math.max(1, Math.round(g / 14)), 'tbsp', about);
  }
  if (/oil|honey|tahini|mayonnaise|mayo/.test(name) && g <= 120) return asMeasure(item, Math.max(1, Math.round(g / 14)), 'tbsp', about);
  if (/oil|honey|tahini|mayonnaise|mayo|yogurt|yoghurt|cream|milk|stock|broth|water|wine|juice|coconut milk/.test(name)) {
    return asMeasure(item, roundQuarter(g / CUP_ML), 'cup', `${about} · US cup (240 ml)`);
  }
  if (/sugar/.test(name)) return asMeasure(item, roundQuarter(g / 200), 'cup', about);
  if (/rice|oat/.test(name)) return asMeasure(item, roundQuarter(g / 185), 'cup', about);
  if (/flour|breadcrumb|cornmeal|semolina|cornstarch|corn starch/.test(name)) return asMeasure(item, roundQuarter(g / 120), 'cup', about);
  if (/pasta|noodle|spaghetti|linguine|penne|macaroni|sheet|lasagna|bread|bun|tortilla|roll/.test(name)) {
    return asMeasure(item, Math.max(1, Math.round(g / 28)), 'oz', about);
  }
  if (/cheese|cheddar|parmesan|feta|mozzarella|pecorino/.test(name)) return asMeasure(item, roundQuarter(g / 100), 'cup', `${about} · grated or crumbled`);
  if (/chicken|beef|pork|lamb|veal|goat|fish|shrimp|prawn|turkey|duck|salmon|tuna|cod|mackerel|meat|steak|thigh|sausage|bacon|ham/.test(name)) {
    return asMeasure(item, roundQuarter(g / 454), 'lb', about);
  }
  if (g < 15) return asMeasure(item, Math.max(1, Math.round(g / 5)), 'tsp', about);
  if (g < 45) return asMeasure(item, Math.max(1, Math.round(g / 15)), 'tbsp', about);
  return asMeasure(item, roundQuarter(g / 150), 'cup', `${about} · chopped, a rough cup`);
}

export function withHouseholdVolume(recipe) {
  const ingredients = recipe?.ingredients || [];
  const units = ingredients.map((item) => String(item?.unit || '').toLowerCase());
  const hasVolume = units.some((unit) => /cup|tbsp|tablespoon|tsp|teaspoon/.test(unit));
  const hasMetric = units.some((unit) => /^(g|kg|gram|grams|ml|l|liter|liters|litre|litres)$/.test(unit));
  if (!hasMetric || hasVolume) return recipe;
  return {
    ...recipe,
    ingredients: ingredients.map((item) => {
      const unit = String(item?.unit || '').toLowerCase();
      const amount = Number(item?.amount);
      if (!Number.isFinite(amount) || amount <= 0) return item;
      const ml = millilitres(amount, unit);
      if (ml != null) return fromMl(item, ml);
      const g = grams(amount, unit);
      if (g != null) return fromGrams(item, g);
      return item;
    }),
  };
}
