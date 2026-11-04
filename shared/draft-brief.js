import { regionalPreparation } from './regional-preparations.js';
// How an AI draft is asked for when a cook picks a country that has no published recipe.
// The country is the cook's choice. It is not a claim that the draft is that country's traditional recipe.

export function draftTitle(dish, options = {}) {
  const name = String(dish || '').replace(/\s+/g, ' ').trim();
  const notes = [];
  if (options.protein === 'without') notes.push('no protein');
  if (options.protein === 'with') notes.push('with protein');
  if (Number(options.minutes) > 0) notes.push(`${Number(options.minutes)} min`);
  return notes.length ? `${name} (${notes.join(', ')})` : name;
}

export function draftBrief(dish, options = {}) {
  const lines = [
    `The cook searched: "${dish}".`,
    'The title is the dish name only. Do not add a country, region, or the word traditional to the title.',
    'Do not say authentic, traditional, original, national, standard, verified, or chef-approved.',
  ];
  const place = String(options.place || '').trim();
  if (place) {
    lines.push(`The cook selected ${place}. Set cuisine to ${place}.`);
    lines.push('Write a preparation actually associated with the selected place, not a generic recipe relabeled with a country. Distinguish regional or household methods from personal adaptations. Do not invent a difference just because another country was selected. If regional knowledge is insufficient, state that clearly in the description.');
    const documented = regionalPreparation(dish, place);
    if (documented) lines.push(`Documented household context: ${documented.note} ${documented.method} Source: ${documented.source}, ${documented.url}. Write your own recipe wording; identify adaptations and do not claim to reproduce the source recipe.`);
    lines.push(`This is an AI-assisted draft for someone cooking in ${place}. Regional accuracy is unverified. It has not been kitchen-tested.`);
  }
  const servings = Number(options.servings);
  if (servings >= 1 && servings <= 24) lines.push(`Write it for ${servings} servings.`);
  if (options.protein === 'without') lines.push('Do not include meat, poultry, or fish.');
  if (options.protein === 'with') lines.push('Include one protein the method actually uses, and name it in the ingredients.');
  const foods = String(options.ingredients || '').replace(/\s+/g, ' ').trim().slice(0, 160);
  if (foods) lines.push(`The cook has these foods available: ${foods}. Use them when they belong in the dish. Do not claim they are the full traditional set.`);
  const minutes = Number(options.minutes);
  if (minutes > 0) lines.push(`Keep the total time at or under ${minutes} minutes, including preparation. If the dish cannot be written honestly in that time, say so in the description and do not shorten a waiting step to force a match.`);
  return lines.join('\n');
}
