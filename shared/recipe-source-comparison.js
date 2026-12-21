// Compare reviewed measurements. URL leads and unclassified variations carry no numeric weight.
import { baseAmount } from './pantry-match.js';
import { foldText } from './search-text.js';

export function compareRecipeSources(records, { dishId, variantId }) {
  const seen = new Set();
  const candidates = [];
  for (const record of records) {
    if (record.dishId !== dishId || record.variantId !== variantId || !record.reviewed || !record.sourceGroup || seen.has(record.sourceGroup)) continue;
    seen.add(record.sourceGroup);
    candidates.push(record);
  }

  const groups = new Map();
  for (const record of candidates) {
    const measured = new Map();
    for (const line of record.ingredients || []) {
      const ingredient = foldText(line.ingredient);
      const form = foldText(line.form);
      const amount = baseAmount(line.amount, line.unit, '');
      const key = JSON.stringify([ingredient, form, amount?.family || '', Boolean(line.optional)]);
      if (!ingredient || !form || !amount || amount.value <= 0 || !(Number(record.servings) > 0)) continue;
      // More than one line for the same ingredient needs editorial reconciliation.
      measured.set(key, measured.has(key) ? null : { sourceGroup: record.sourceGroup, value: amount.value / Number(record.servings) });
    }
    for (const [key, measurement] of measured) {
      if (!measurement) continue;
      const series = groups.get(key) || [];
      series.push(measurement);
      groups.set(key, series);
    }
  }

  const measurements = [...groups].map(([key, samples]) => {
    const [ingredient, form, family, optional] = JSON.parse(key);
    const values = samples.map(sample => sample.value).sort((a, b) => a - b);
    const middle = Math.floor(values.length / 2);
    const median = values.length < 2 ? null : (values[middle] + values[Math.floor((values.length - 1) / 2)]) / 2;
    return { ingredient, form, family, optional, samples, median, range: [values[0], values.at(-1)] };
  });
  return { compared: candidates.length, measurements };
}
