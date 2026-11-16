const COUNTRY_WORDS = [
  [/\bchad(?:ian)?\b/i, 'Chad'],
  [/cameroon/i, 'Cameroon'],
  [/nigeria/i, 'Nigeria'],
  [/ghana/i, 'Ghana'],
  [/senegal/i, 'Senegal'],
  [/congolese|\bcongo\b/i, 'Congo'],
  [/haiti/i, 'Haiti'],
  [/ethiopia/i, 'Ethiopia'],
  [/thailand|\bthai\b/i, 'Thailand'],
  [/india/i, 'India'],
  [/mexic/i, 'Mexico'],
  [/ital/i, 'Italy'],
  [/greece|\bgreek\b/i, 'Greece'],
  [/japan/i, 'Japan'],
  [/korea/i, 'Korea'],
  [/\bchin(?:a|ese)\b/i, 'China'],
  [/vietnam/i, 'Vietnam'],
  [/morocc/i, 'Morocco'],
  [/algeri/i, 'Algeria'],
  [/tunisi/i, 'Tunisia'],
  [/leban/i, 'Lebanon'],
  [/syri/i, 'Syria'],
  [/pakistan/i, 'Pakistan'],
  [/spain|\bspanish\b/i, 'Spain'],
  [/turkey|\bturkish\b/i, 'Turkey'],
  [/\bfrench\b|\bfrance\b/i, 'France'],
  [/jamaica/i, 'Jamaica'],
  [/brazil/i, 'Brazil'],
  [/benin/i, 'Benin'],
  [/togo/i, 'Togo'],
  [/\bmali(?:an)?\b/i, 'Mali'],
  [/gambia/i, 'Gambia'],
  [/ivoire|ivory coast/i, "Côte d'Ivoire"],
];

const ADJECTIVES = [
  ['Chad', 'Chadian'],
  ['Cameroon', 'Cameroonian'],
  ['Nigeria', 'Nigerian'],
  ['Ghana', 'Ghanaian'],
  ['Senegal', 'Senegalese'],
  ['Congo', 'Congolese'],
  ['Haiti', 'Haitian'],
  ['Ethiopia', 'Ethiopian'],
  ['Thailand', 'Thai'],
  ['India', 'Indian'],
  ['Mexico', 'Mexican'],
  ['Italy', 'Italian'],
  ['Greece', 'Greek'],
  ['Japan', 'Japanese'],
  ['Korea', 'Korean'],
  ['China', 'Chinese'],
  ['Vietnam', 'Vietnamese'],
  ['Morocco', 'Moroccan'],
  ['Algeria', 'Algerian'],
  ['Tunisia', 'Tunisian'],
  ['Lebanon', 'Lebanese'],
  ['Syria', 'Syrian'],
  ['Pakistan', 'Pakistani'],
  ['Spain', 'Spanish'],
  ['Turkey', 'Turkish'],
  ['France', 'French'],
  ['Jamaica', 'Jamaican'],
  ['Brazil', 'Brazilian'],
  ['Benin', 'Beninese'],
  ['Togo', 'Togolese'],
  ['Mali', 'Malian'],
  ['Gambia', 'Gambian'],
  ["Côte d'Ivoire", 'Ivorian'],
];

// A firm dish keeps its kitchen even when a title names the wrong country.
// A soft dish fills in only when nobody named a different country.
// Shared foods such as jollof, egusi, fufu, and groundnut soup are not listed.
const DISHES = [
  { test: /kati[\s-]?kati/i, cuisine: 'Cameroon', firm: true },
  { test: /\beru\b|\bokok\b/i, cuisine: 'Cameroon', firm: true },
  { test: /\bkoki\b/i, cuisine: 'Cameroon', firm: true },
  { test: /\bndole\b/i, cuisine: 'Cameroon', firm: true },
  { test: /poulet\s*dg/i, cuisine: 'Cameroon', firm: true },
  { test: /\bachu\b/i, cuisine: 'Cameroon', firm: true },
  { test: /corn\s*chaff|cinrnchaff/i, cuisine: 'Cameroon', firm: true },
  { test: /\bmbongo\b/i, cuisine: 'Cameroon', firm: true },
  { test: /\bekwang\b/i, cuisine: 'Cameroon', firm: true },
  { test: /\b(?:n)?kondre\b/i, cuisine: 'Cameroon', firm: true },
  { test: /\bndomba\b/i, cuisine: 'Cameroon', firm: true },
  { test: /\bsuya\b/i, cuisine: 'Nigeria', firm: true },
  { test: /\bofada\b/i, cuisine: 'Nigeria', firm: true },
  { test: /efo\s*riro/i, cuisine: 'Nigeria', firm: true },
  { test: /edikang\s*ikong/i, cuisine: 'Nigeria', firm: true },
  { test: /\bogbono\b/i, cuisine: 'Nigeria', firm: true },
  { test: /\bnkwobi\b/i, cuisine: 'Nigeria', firm: true },
  { test: /isi\s*ewu/i, cuisine: 'Nigeria', firm: true },
  { test: /\basun\b/i, cuisine: 'Nigeria', firm: true },
  { test: /moi+\s*-?\s*moi|moin\s*moin/i, cuisine: 'Nigeria', firm: true },
  { test: /\bamala\b/i, cuisine: 'Nigeria', firm: true },
  { test: /banga\s*soup/i, cuisine: 'Nigeria', firm: true },
  { test: /\bwaakye\b/i, cuisine: 'Ghana', firm: true },
  { test: /\bkelewele\b/i, cuisine: 'Ghana', firm: true },
  { test: /\bbanku\b/i, cuisine: 'Ghana', firm: true },
  { test: /\bkenkey\b/i, cuisine: 'Ghana', firm: true },
  { test: /\bshito\b/i, cuisine: 'Ghana', firm: true },
  { test: /tuo\s*zaafi/i, cuisine: 'Ghana', firm: true },
  { test: /\bkontomire\b/i, cuisine: 'Ghana', firm: true },
  { test: /\bred red\b/i, cuisine: 'Ghana', firm: true },
  { test: /thieboudienne|ceebu\s*jen|thiebou/i, cuisine: 'Senegal', firm: true },
  { test: /\byassa\b/i, cuisine: 'Senegal', firm: true },
  { test: /\bdomoda\b|\btio durango\b/i, cuisine: 'Gambia', firm: true },
  { test: /moambe|nyembwe/i, cuisine: 'Congo', firm: true },
  { test: /\bliboke\b/i, cuisine: 'Congo', firm: true },
  { test: /saka\s*saka|\bpondu\b/i, cuisine: 'Congo', firm: true },
  { test: /doro\s*w[ao]t/i, cuisine: 'Ethiopia', firm: true },
  { test: /\binjera\b/i, cuisine: 'Ethiopia', firm: true },
  { test: /\bkitfo\b/i, cuisine: 'Ethiopia', firm: true },
  { test: /\btibs\b/i, cuisine: 'Ethiopia', firm: true },
  { test: /\bshiro\b/i, cuisine: 'Ethiopia', firm: true },
  { test: /\bgriot\b/i, cuisine: 'Haiti', firm: true },
  { test: /soup\s*joumou/i, cuisine: 'Haiti', firm: true },
  { test: /djon\s*djon/i, cuisine: 'Haiti', firm: true },
  { test: /pad\s*thai/i, cuisine: 'Thailand', firm: true },
  { test: /tom\s*y[ua]m|tom\s*kha/i, cuisine: 'Thailand', firm: true },
  { test: /\bmassaman\b/i, cuisine: 'Thailand', firm: true },
  { test: /som\s*tum/i, cuisine: 'Thailand', firm: true },
  { test: /chana\s*masala/i, cuisine: 'India', firm: true },
  { test: /palak\s*paneer/i, cuisine: 'India', firm: true },
  { test: /\bdosa\b/i, cuisine: 'India', firm: true },
  { test: /\bidli\b/i, cuisine: 'India', firm: true },
  { test: /butter\s*chicken/i, cuisine: 'India', firm: true },
  { test: /\bbibimbap\b/i, cuisine: 'Korea', firm: true },
  { test: /\bbulgogi\b/i, cuisine: 'Korea', firm: true },
  { test: /\bpho\b/i, cuisine: 'Vietnam', firm: true },
  { test: /\bpaella\b/i, cuisine: 'Spain', firm: true },
  { test: /coq\s*au\s*vin/i, cuisine: 'France', firm: true },
  { test: /\bratatouille\b/i, cuisine: 'France', firm: true },
  { test: /aglio(?:\s*e\s*olio)?/i, cuisine: 'Italy', firm: true },
  { test: /cacio\s*e\s*pepe/i, cuisine: 'Italy', firm: true },
  { test: /\bcarbonara\b/i, cuisine: 'Italy', firm: false },
  { test: /jerk\s*chicken|jerk\s*pork/i, cuisine: 'Jamaica', firm: true },
  { test: /\bfeijoada\b/i, cuisine: 'Brazil', firm: true },
  { test: /tagine|tajine/i, cuisine: 'Morocco', firm: false },
  { test: /\bramen\b/i, cuisine: 'Japan', firm: false },
  { test: /green\s*curry/i, cuisine: 'Thailand', firm: false },
  { test: /miso\s*soup/i, cuisine: 'Japan', firm: true },
];

const SHARED = /\begusi\b|\bagushi|\bakatewa\b|\bjollof\b|\bdjolof\b|\bfufu\b|\bfoufou\b|groundnut soup|\bmaafe\b|peanut soup/i;
const LEAD = /^(?:west african|nigerian|ghanaian|cameroonian|senegalese|congolese|beninese|togolese|ivorian|malian|gambian|ethiopian|haitian|moroccan|thai|indian|mexican|italian|greek|japanese|korean|chinese|vietnamese|african)\s+/i;

function countriesNamed(value) {
  const text = String(value || '');
  const found = [];
  COUNTRY_WORDS.forEach(([test, cuisine]) => {
    if (test.test(text) && !found.includes(cuisine)) found.push(cuisine);
  });
  return found;
}

function adjective(cuisine) {
  const hit = ADJECTIVES.find(([place]) => place === cuisine);
  return hit ? hit[1] : cuisine;
}

export function knownCuisine(title, stated = '') {
  const text = `${title || ''} ${stated || ''}`;
  const firm = DISHES.find((dish) => dish.firm && dish.test.test(title || ''));
  if (firm) return firm.cuisine;
  if (SHARED.test(title || '')) return '';
  const soft = DISHES.find((dish) => dish.test.test(title || ''));
  if (!soft) return '';
  const named = countriesNamed(text).filter((place) => place !== soft.cuisine);
  return named.length ? '' : soft.cuisine;
}

export function cleanTitle(title, cuisine) {
  const next = String(title || '').trim();
  const lead = next.match(LEAD);
  if (!lead) return next;
  const word = lead[0].trim().toLowerCase();
  const label = adjective(cuisine).toLowerCase();
  if (word === 'african' || word === 'west african' || !label.startsWith(word.slice(0, 5))) {
    return next.slice(lead[0].length).trim() || next;
  }
  return next;
}

export function cleanPlaceText(text, cuisine) {
  const label = adjective(cuisine);
  return String(text || '').replace(/\b(West African|Nigerian|Ghanaian|Cameroonian|Senegalese|Congolese|Beninese|Togolese|Ivorian|Malian|Gambian|Ethiopian|Haitian|Moroccan|Thai|Indian|Mexican|Italian|Greek|Japanese|Korean|Chinese|Vietnamese|African)\b/g, (word) => {
    if (word.toLowerCase() === label.toLowerCase()) return word;
    return label;
  });
}
