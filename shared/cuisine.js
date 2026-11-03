// Shared by the Expo client and Node API. Keep cuisine grouping consistent.
const COUNTRIES = [
  ['chad', 'Chad'],
  ['nigeria', 'Nigeria'],
  ['cameroon', 'Cameroon'],
  ['ghana', 'Ghana'],
  ['benin', 'Benin'],
  ['togo', 'Togo'],
  ['senegal', 'Senegal'],
  ['gambia', 'Gambia'],
  ['mali', 'Mali'],
  ['ivoire', 'Côte d\'Ivoire'],
  ['ivory', 'Côte d\'Ivoire'],
  ['democratic republic of the congo', 'Democratic Republic of the Congo'],
  ['congo kinshasa', 'Democratic Republic of the Congo'],
  ['dr congo', 'Democratic Republic of the Congo'],
  ['drc', 'Democratic Republic of the Congo'],
  ['congo', 'Congo'],
  ['kenya', 'Kenya'],
  ['ethiopia', 'Ethiopia'],
  ['haiti', 'Haiti'],
  ['morocco', 'Morocco'],
  ['moroccan', 'Morocco'],
  ['china', 'China'],
  ['chinese', 'China'],
  ['egypt', 'Egypt'],
  ['thailand', 'Thailand'],
  ['thai', 'Thailand'],
  ['india', 'India'],
  ['mexico', 'Mexico'],
  ['mexican', 'Mexico'],
  ['italy', 'Italy'],
  ['italian', 'Italy'],
  ['greece', 'Greece'],
  ['greek', 'Greece'],
  ['japan', 'Japan'],
];

export function countryOf(cuisine) {
  const value = String(cuisine || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const hit = COUNTRIES.find(([stem]) => value.includes(stem));
  return hit ? hit[1] : String(cuisine || '').trim();
}

export function spreadCuisines(recipes) {
  const groups = [];
  const index = new Map();
  recipes.forEach((recipe) => {
    const key = countryOf(recipe.cuisine) || 'Kitchen';
    if (!index.has(key)) {
      index.set(key, groups.length);
      groups.push([]);
    }
    groups[index.get(key)].push(recipe);
  });
  const out = [];
  let row = 0;
  while (out.length < recipes.length) {
    let added = false;
    groups.forEach((group) => {
      if (group[row]) {
        out.push(group[row]);
        added = true;
      }
    });
    if (!added) break;
    row += 1;
  }
  return out;
}
