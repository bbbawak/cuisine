// Cuisine's photographic style system. One recipe in, one image brief out.
// The brief is built from the recipe's own ingredients and steps, never from the name alone, and it carries a
// version and a hash so every stored picture can be traced to the exact words that made it.
import { createHash } from 'node:crypto';

export const PROMPT_VERSION = 'cuisine-editorial-v3';
export const IMAGE_SIZE = '1536x1024';
const BRIEF_LIMIT = 26000;

// Pantry basics do not need to appear in the picture on their own.
const PANTRY = /^(?:salt|water|oil|vegetable oil|cooking oil|olive oil|black pepper|pepper|sugar|flour|stock|broth|bouillon|seasoning cube|seasoning cubes)$/i;

// Food styling by region. The same lighting and lens rules run everywhere; the vessel, surface and palette follow
// the cooking tradition so a Cameroonian stew does not look like a Tuscan pasta.
const STYLES = [
  { id: 'west-central-africa', match: /nigeri|cameroon|ghana|senegal|gambia|mali|ivor|togo|benin|congo|gabon|liberia|sierra leone|guinea|burkina|niger\b|chad|west africa|central africa|sao tome/i, vessel: 'a hand-glazed earthenware or enamel bowl or a shallow plate', surface: 'a dark wooden table with a woven mat or a patterned cloth', palette: 'deep reds, palm-oil orange and leaf greens' },
  { id: 'north-east-africa-middle-east', match: /morocc|egypt|tunisi|algeri|ethiop|eritre|leban|syria|turk|israel|jordan|iraq|iran|persia|saudi|yemen|middle east|mediterranean/i, vessel: 'a hammered copper dish or a patterned ceramic plate', surface: 'a rustic wooden board with a folded linen napkin', palette: 'saffron yellow, olive green and warm terracotta' },
  { id: 'south-asia', match: /india|pakistan|bangladesh|sri lanka|nepal/i, vessel: 'a brass or steel bowl or a plain stoneware plate', surface: 'a dark slate or wooden surface', palette: 'turmeric yellow, chili red and fresh coriander green' },
  { id: 'east-southeast-asia', match: /japan|china|chinese|korea|thai|vietnam|philippin|indonesia|malaysia|singapore|cambodia|laos|burma|myanmar|taiwan/i, vessel: 'a simple ceramic bowl or plate with a matte glaze', surface: 'a pale wooden table or a dark stone surface', palette: 'clean whites, soy browns and bright herb greens' },
  { id: 'europe', match: /ital|france|french|spain|spanish|portug|greece|greek|german|poland|polish|hungar|russia|ukrain|britain|british|england|ireland|irish|scotland|sweden|norway|denmark|finland|netherlands|belgi|swiss|austria|romania|europe/i, vessel: 'a white or cream stoneware plate or a cast-iron pan', surface: 'an oak table with a linen cloth', palette: 'warm golds, tomato reds and herb greens' },
  { id: 'latin-america-caribbean', match: /mexic|brazil|argentin|peru|chile|colombia|venezuel|cuba|jamaic|haiti|dominican|puerto rico|trinidad|caribbean|latin|ecuador|bolivia|guatemala|salvador|honduras|nicaragua|panama|costa rica/i, vessel: 'a colorful glazed ceramic plate or a clay bowl', surface: 'a weathered wooden table with a bright woven cloth', palette: 'chili reds, lime greens and corn yellows' },
  { id: 'north-america', match: /america|united states|usa|u\.s\.|canad|cajun|creole|southern|texan|thanksgiving|christmas|holiday/i, vessel: 'a white stoneware plate or platter', surface: 'a wooden board or a farmhouse table with a linen napkin', palette: 'golden browns, deep reds and fresh greens' },
];
const DEFAULT_STYLE = { id: 'home-kitchen', vessel: 'a simple ceramic plate or bowl', surface: 'a linen cloth on a wooden table', palette: 'natural colors true to the ingredients' };

export function styleFor(recipe) {
  const text = `${recipe?.cuisine || ''} ${recipe?.country || ''}`;
  return STYLES.find((style) => style.match.test(text)) || DEFAULT_STYLE;
}

// The shape of the finished dish decides the vessel and the camera angle.
function dishForm(recipe) {
  const text = `${recipe?.title || ''} ${(recipe?.steps || []).join(' ')}`.toLowerCase();
  if (/\b(soup|stew|curry|sauce|broth|chowder|gumbo|tagine|moambe|ndol[eé]|egusi|okra)\b/.test(text)) return { id: 'saucy', shot: 'a 45 degree angle, close on a deep bowl so the sauce, its sheen and its texture show', serve: 'ladled into a deep bowl, with the sauce glossy' };
  if (/\b(fried|deep-fry|deep fry|fritter|croquette|crisp)\b/.test(text)) return { id: 'fried', shot: 'a low 30 degree angle on a crisp, golden surface', serve: 'piled on the plate, crisp and golden' };
  if (/\b(roast|roasted|baked|bake|grill|grilled|barbecue|smoke|smoked|broil)\b/.test(text)) return { id: 'roasted', shot: 'a 45 degree angle on the browned, caramelised surface with a little carving or a cut that shows the inside', serve: 'plated whole or sliced, browned and glossy' };
  if (/\b(rice|pilaf|jollof|biryani|risotto|paella|fried rice|couscous)\b/.test(text)) return { id: 'grain', shot: 'a 45 degree angle on a generous mound where the separate grains and their color are clear', serve: 'mounded on the plate, grains separate and steaming' };
  if (/\b(salad|slaw|raw)\b/.test(text)) return { id: 'fresh', shot: 'a top-down angle on bright, fresh ingredients', serve: 'tossed and plated, fresh and bright' };
  if (/\b(cake|pie|tart|cookie|dessert|pudding|bread|pastry|dough|puff)\b/.test(text)) return { id: 'baked-sweet', shot: 'a 45 degree angle showing the crumb, crust or cut face', serve: 'sliced or broken open so the inside shows' };
  return { id: 'plated', shot: 'a 45 degree angle on the plated dish', serve: 'plated generously' };
}

function ingredientRows(recipe) {
  return (recipe?.ingredients || []).map((item) => (typeof item === 'string' ? { name: item } : { name: String(item?.name || '').trim(), amount: item?.amount, unit: item?.unit, preparation: item?.note || '' })).filter((item) => item.name);
}

// Foods the picture must show: the first recipe ingredients that are not pantry basics.
export function mustShow(recipe, limit = 6) {
  const names = [];
  for (const row of ingredientRows(recipe)) {
    const name = row.name.toLowerCase().replace(/\s*\(.*?\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
    if (!name || PANTRY.test(name) || names.includes(name)) continue;
    names.push(name);
    if (names.length >= limit) break;
  }
  return names;
}

export function mustNotShow(recipe) {
  const listed = ingredientRows(recipe).map((row) => row.name.toLowerCase()).join(' ');
  const maybeAdded = ['lemon wedges', 'parsley sprigs', 'a side salad', 'a drink', 'cutlery', 'bread', 'rice'].filter((food) => {
    const word = food.replace(/^a /, '').replace(/ (wedges|sprigs)$/, '').replace(/s$/, '');
    return !new RegExp(`\\b${word.replace(/\s+/g, '\\s+')}`, 'i').test(listed);
  });
  return ['text', 'letters', 'logos', 'watermarks', 'borders', 'collages', 'hands', 'plastic skin', 'an illustrated or painted look', ...maybeAdded];
}

export function artDirection(recipe) {
  const style = styleFor(recipe);
  const form = dishForm(recipe);
  const show = mustShow(recipe);
  const never = mustNotShow(recipe);
  const brief = JSON.stringify({
    title: recipe.title, dish: recipe.dish, cuisine: recipe.cuisine, country: recipe.country, variant: recipe.variant, servings: recipe.servings,
    ingredients: ingredientRows(recipe), method: recipe.steps || [], optionalAccompaniments: recipe.accompaniments || [],
  });
  if (brief.length > BRIEF_LIMIT) throw new Error('The full recipe exceeds the image brief limit. Review it before generating; no ingredients or steps were silently removed.');
  const prompt = [
    `Premium editorial food photograph of the finished dish "${recipe.title}"${recipe.cuisine ? `, ${recipe.cuisine} cooking` : ''}.`,
    'Infer exactly what the finished food looks like from every measured ingredient and every cooking step in the recipe below, not from the name alone.',
    `Camera: ${form.shot}, 50mm lens, shallow depth of field, focus on the food. Light: soft natural window light from the side with gentle shadows, no flash and no harsh highlights. Style: realistic, appetizing, true color, visible texture such as sauce sheen, grain, char and crumb. A real photograph, not an illustration or a render.`,
    `Serve it ${form.serve}, in ${style.vessel}, on ${style.surface}. Palette follows the food: ${style.palette}. Generous, honest portion; calm, uncluttered background.`,
    show.length ? `The dish must clearly show: ${show.join(', ')}.` : '',
    'Show only foods that are in this recipe. Do not add a side, garnish, drink or utensil that the recipe does not list. Do not swap this dish for a similar dish.',
    `Never show: ${never.join(', ')}.`,
    `Recipe: ${brief}`,
  ].filter(Boolean).join(' ');
  return {
    promptVersion: PROMPT_VERSION,
    promptHash: createHash('sha256').update(prompt).digest('hex').slice(0, 16),
    prompt,
    size: IMAGE_SIZE,
    style: style.id,
    form: form.id,
    mustShow: show,
    mustNotShow: never,
  };
}

// What a person must confirm, looking at the picture beside the recipe, before it is approved.
export function reviewChecklist(recipe) {
  const show = mustShow(recipe, 4);
  return [
    { id: 'dish', label: `This is ${recipe?.title || 'the dish'}, not a similar dish.` },
    { id: 'ingredients', label: show.length ? `The main foods are visible: ${show.join(', ')}.` : 'The main foods of the recipe are visible.' },
    { id: 'nothing-extra', label: 'No food, garnish or utensil appears that the recipe does not list.' },
    { id: 'no-text', label: 'No text, logo, watermark, border or hands.' },
    { id: 'plausible', label: 'The plating and portion look real for this dish.' },
    { id: 'quality', label: 'The picture is sharp, well lit and free of visual glitches.' },
    { id: 'label', label: 'It is labeled as AI-generated, not as a photograph of this dish.' },
  ];
}
