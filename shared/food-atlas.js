// A continent page is every country Cuisine can name, not the countries that already have a written recipe.
// Regions follow the UN M49 geoscheme in country-regions.js. Africa is not a special case in the data.
import { COUNTRY_REGIONS } from './country-regions.js';
import { countryByCode, dishRecords } from './world.js';

export const CONTINENTS = ['Africa', 'Asia', 'Europe', 'Americas', 'Oceania'];

const AFRICA = {
  'Northern Africa': 'North Africa',
  'Western Africa': 'West Africa',
  'Middle Africa': 'Central Africa',
  'Eastern Africa': 'East Africa',
  'Southern Africa': 'Southern Africa',
};
const AMERICAS = {
  'Northern America': 'North America',
  Caribbean: 'Caribbean',
  'Central America': 'Central America',
  'South America': 'South America',
};

export function regionOf(code) {
  const row = COUNTRY_REGIONS[String(code || '').toUpperCase()];
  if (!row || !row[0]) return '';
  const [continent, sub, mid] = row;
  if (continent === 'Africa') return AFRICA[mid] || AFRICA[sub] || sub || continent;
  if (continent === 'Americas') return AMERICAS[mid] || AMERICAS[sub] || sub || continent;
  return mid || sub || continent;
}

function index() {
  const names = new Map();
  for (const dish of dishRecords()) {
    for (const code of dish.countryCodes || []) {
      const list = names.get(code) || [];
      list.push(dish.name);
      names.set(code, list);
    }
  }
  const grouped = new Map(CONTINENTS.map((name) => [name, []]));
  for (const [code, row] of Object.entries(COUNTRY_REGIONS)) {
    const continent = row[0];
    const country = countryByCode(code);
    if (!grouped.has(continent) || !country) continue;
    const dishes = names.get(code) || [];
    grouped.get(continent).push({
      code,
      name: country.name,
      region: regionOf(code),
      dishes: dishes.length,
      examples: dishes.slice(0, 3),
      dishNames: dishes,
    });
  }
  for (const list of grouped.values()) list.sort((a, b) => b.dishes - a.dishes || a.name.localeCompare(b.name));
  return grouped;
}

let cached = null;
function groups() {
  if (!cached) cached = index();
  return cached;
}

export function atlasContinents() {
  return CONTINENTS.map((name) => {
    const countries = groups().get(name);
    const dishes = countries.reduce((sum, country) => sum + country.dishes, 0);
    return {
      name,
      countries: countries.length,
      dishes,
      examples: countries.filter((country) => country.examples.length).slice(0, 4).map((country) => country.name),
    };
  });
}

export function atlasContinent(name) {
  const countries = groups().get(name);
  if (!countries) return null;
  const regions = [];
  for (const country of countries) {
    let region = regions.find((item) => item.name === country.region);
    if (!region) { region = { name: country.region, countries: [] }; regions.push(region); }
    region.countries.push(country);
  }
  regions.sort((a, b) => a.name.localeCompare(b.name));
  return { name, countries, regions, dishes: countries.reduce((sum, country) => sum + country.dishes, 0) };
}
