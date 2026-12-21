// A recipe earns a dish name only when that version's defining foods are in the pot.
// A card that says it is simplified stays available, and it does not answer a request for the full version.

const fold = (value) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export const DISH_VERSIONS = [
  {
    id: 'waakye',
    names: ['waakye'],
    needs: [{ label: 'dried sorghum leaf sheaths (waakye leaves)', pattern: /sorghum|waakye leaf|millet leaf/i }],
  },
  {
    id: 'mapo-tofu',
    names: ['mapo tofu', 'mapo doufu'],
    needs: [
      { label: 'doubanjiang', pattern: /doubanjiang|chili bean paste|broad bean paste|toban/i },
      { label: 'Sichuan pepper', pattern: /sichuan pepper|szechuan pepper|hua ?jiao|prickly ash/i },
    ],
  },
  {
    id: 'kerala-fish-curry',
    names: ['kerala style coconut fish curry', 'kerala coconut fish curry', 'kerala fish curry'],
    needs: [
      { label: 'coconut', pattern: /coconut/i },
      { label: 'curry leaves', pattern: /curry leaves?/i },
      { label: 'tamarind, kokum, or kudampuli', pattern: /tamarind|kokum|kudampuli|garcinia/i },
    ],
  },
  {
    id: 'thieboudienne',
    names: ['thieboudienne', 'ceebu jen', 'ceebu jen'],
    needs: [{ label: 'dried fish', pattern: /dried fish|yet\b|guedj|guedge/i }],
  },
  {
    id: 'khao-soi',
    names: ['khao soi', 'khao soy'],
    needs: [{ label: 'khao soi paste', pattern: /khao soi paste|khao soy paste|northern curry paste|chiang mai curry paste/i }],
  },
];

export function explicitSimplified(recipe) {
  if (!recipe || typeof recipe !== 'object') return false;
  if (recipe.simplified === true || recipe.adaptation === true) return true;
  if (['simplified', 'home-adaptation', 'light-adaptation'].includes(recipe.preparationStyle)) return true;
  if (recipe.variation === 'simplified') return true;
  return /\bsimplified\b|\binspired by\b|\btwo-ingredient\b/i.test(`${recipe.title || ''} ${recipe.variant || ''} ${recipe.description || ''}`);
}

export function versionClaim(recipe) {
  const title = fold(`${recipe?.title || ''} ${recipe?.variant || ''}`);
  if (!title) return null;
  return DISH_VERSIONS.find((version) => version.names.some((name) => {
    const folded = fold(name);
    return title === folded || title.includes(` ${folded}`) || title.startsWith(`${folded} `) || title.endsWith(` ${folded}`) || title.includes(folded);
  })) || null;
}

export function definingGaps(recipe) {
  const claim = versionClaim(recipe);
  if (!claim) return [];
  const blob = [
    recipe?.title,
    ...(recipe?.ingredients || []).map((item) => item?.name || ''),
    ...(recipe?.steps || []).map((step) => (typeof step === 'string' ? step : step?.text || '')),
  ].join(' ');
  return claim.needs.filter((need) => !need.pattern.test(blob)).map((need) => need.label);
}

export function requiredForDish(query) {
  const needle = fold(query);
  if (!needle) return [];
  const claim = DISH_VERSIONS.find((version) => version.names.some((name) => needle === fold(name) || needle.includes(fold(name))));
  return claim ? claim.needs.map((need) => need.label) : [];
}

// True when this card cannot answer the version the cook named.
// A request that itself says "simplified" may use the labeled card.
export function requestedVersionMiss(query, recipe) {
  const gaps = definingGaps(recipe);
  if (!gaps.length) return false;
  const claim = versionClaim(recipe);
  if (!claim) return false;
  const needle = fold(query);
  const asks = claim.names.some((name) => {
    const folded = fold(name);
    return needle === folded || needle.includes(folded);
  });
  if (!asks || /\bsimplified\b/.test(needle)) return false;
  return true;
}
