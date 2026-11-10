import { regionalPreparation } from './regional-preparations.js';
// How an AI draft is asked for when a cook picks a country that has no published recipe.
// The country is the cook's choice. It is not a claim that the draft is that country's traditional recipe.

export function draftTitle(dish, options = {}) {
  const name = String(dish || '').replace(/\s+/g, ' ').trim();
  const notes = [];
  if (options.diet === 'vegan') notes.push('vegan');
  if (options.diet === 'vegetarian') notes.push('vegetarian');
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
    lines.push('Write a complete cookable recipe for that place. Every ingredient has an amount and a unit. Set prepMinutes, cookMinutes, and minutes so they add up with any waitMinutes.');
    lines.push('Each step names the heat, the ingredient, about how long it takes, and how you know it is ready. Do not write "Prep the ingredients" or "Cook until done".');
    lines.push('Write the preparation associated with the selected place, not a copy of another country with the cuisine label changed. Distinguish regional or household methods from personal adaptations. Do not invent a difference just to make the countries look different. If regional knowledge is insufficient, say that in the description and still write a complete recipe.');
    const documented = regionalPreparation(dish, place);
    if (documented) lines.push(`Documented household context: ${documented.note} ${documented.method} Source: ${documented.source}, ${documented.url}. Write your own recipe wording; identify adaptations and do not claim to reproduce the source recipe.`);
    lines.push(`This is an AI-assisted draft for someone cooking in ${place}. Regional accuracy is unverified. It has not been kitchen-tested.`);
  }
  const servings = Number(options.servings);
  if (servings >= 1 && servings <= 24) lines.push(`Write it for ${servings} servings.`);
  if (/\bsushi\b/i.test(String(dish || ''))) lines.push('If the recipe is salmon on hand-shaped rice, title it Salmon Nigiri Sushi and put "Japanese name: sake nigiri" in the description. Do not title it only Sushi. Set difficulty to Medium. Rinse the rice until the water runs substantially clearer, and say the rice is measured dry. Cool the seasoned rice until it can be handled; do not refrigerate it until it hardens. cookMinutes is time at a boil or simmer. Covered steaming and cooling are waitMinutes. A step that happens while the rice cooks starts with Meanwhile. Raw fish: name a supplier who can confirm it is suitable for raw eating, including parasite control. Say that sushi-grade is not a US regulatory certification, that freezing does not remove every pathogen, and that keeping fish cold does not make unsafe fish safe. Say that pregnant people, young children, older adults, and immunocompromised people should not eat raw fish.');
  if (options.diet === 'vegan') lines.push('Make it vegan. Do not include meat, poultry, fish, dairy, eggs, honey, or gelatin. Name the plant foods used instead. Do not call the result traditional.');
  if (options.diet === 'vegetarian') lines.push('Make it vegetarian. Do not include meat, poultry, or fish. Eggs and dairy may stay when the dish uses them.');
  if (options.protein === 'without') lines.push('Do not include meat, poultry, or fish.');
  if (options.protein === 'with') lines.push('Include one protein the method actually uses, and name it in the ingredients.');
  const foods = String(options.ingredients || '').replace(/\s+/g, ' ').trim().slice(0, 160);
  if (foods) lines.push(`The cook has these foods available: ${foods}. Use them when they belong in the dish. Do not claim they are the full traditional set.`);
  const minutes = Number(options.minutes);
  if (minutes > 0) lines.push(`Keep the total time at or under ${minutes} minutes, including preparation. If the dish cannot be written honestly in that time, say so in the description and do not shorten a waiting step to force a match.`);
  return lines.join('\n');
}
