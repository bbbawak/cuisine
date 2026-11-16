// Cuisine's photographic style system. One recipe in, one image brief out.
// The brief is built from the recipe's own ingredients and steps, never from the name alone, and it carries a
// version and a hash so every stored picture can be traced to the exact words that made it.
import { createHash } from 'node:crypto';

export const PROMPT_VERSION = 'cuisine-editorial-v4';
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

// Dishes that image models often get wrong, with what must and must not appear. Matched on the recipe's own title.
const DISH_RULES = [
  { match: /\bjollof\b/i, rule: 'Jollof rice is long-grain rice cooked in a tomato, pepper and onion base, so the grains are separate and evenly red-orange throughout. It is not fried rice with vegetables mixed in, and not plain rice with sauce on top.' },
  { match: /\bndol[eè]\b/i, rule: 'Ndolé is a thick stew of finely chopped bitterleaf cooked into ground peanut paste, dark green flecked with tan. It is not a leafy curry, a spinach soup, or a clear broth.' },
  { match: /\begusi\b/i, rule: 'Egusi soup is thickened with ground melon seeds, which form soft, curd-like yellow clumps through the greens and sauce. Show only the greens and proteins this recipe lists.' },
  { match: /\bacorn squash\b/i, rule: 'Show halved acorn squash with its dark green ribbed skin and roasted golden flesh, each half filled with the recipe\'s filling. No quinoa, cranberries, sausage or cheese unless the recipe lists them.' },
  { match: /\bspatchcock\b/i, rule: 'A spatchcocked bird is flattened, backbone removed, lying flat on the pan. It must not look like a whole upright stuffed bird.' },
  { match: /\bturkey breast\b/i, rule: 'Show a single roasted turkey breast, sliced or whole. Never a whole turkey.' },
  { match: /\bturkey legs?\b/i, rule: 'Show roasted turkey legs only. Never a whole turkey.' },
  { match: /\bsmoked turkey\b/i, rule: 'A smoked turkey has a deep mahogany, smoke-darkened skin, not the golden skin of an oven roast.' },
  { match: /\bthi[eé]boudienne\b|\bthieb\b/i, rule: 'Thiéboudienne is broken rice cooked in a tomato fish stock, served with the whole fish and large vegetable pieces on top, on a shared platter.' },
];

export function dishRules(recipe) {
  const title = String(recipe?.title || '');
  return DISH_RULES.filter((item) => item.match.test(title)).map((item) => item.rule);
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
  // Cuisine's premium editorial template, filled only from the recipe's own fields. A field the recipe does not
  // record is left out rather than guessed.
  const appearance = [recipe.description, (recipe.steps || []).slice(-1)[0]].filter(Boolean).join(' ');
  const prompt = [
    'Create a photorealistic, exceptionally beautiful, high-end editorial food photograph of the following exact prepared dish.',
    `Dish: ${recipe.title}.`,
    recipe.country ? `Country: ${recipe.country}.` : '',
    recipe.cuisine ? `Cuisine: ${recipe.cuisine}.` : '',
    recipe.variant ? `Regional variation: ${recipe.variant}.` : '',
    show.length ? `Defining ingredients: ${show.join(', ')}.` : '',
    `Preparation: ${(recipe.steps || []).join(' ')}`,
    appearance ? `Expected appearance: ${appearance}` : '',
    `Serving style: ${form.serve}, served on or in ${style.vessel}.`,
    ...dishRules(recipe).map((rule) => `Dish identity: ${rule}`),
    'Presentation: the finished dish must be clearly recognizable and faithful to this recipe: its defining ingredients, textures, cooking technique, color, shape and serving. Do not replace it with a similar dish from another cuisine. Do not add ingredients or garnishes the recipe does not list. Where the presentation is uncertain, use a neutral, believable arrangement instead of inventing cultural details.',
    `Photography: premium international culinary magazine photography; elegant food styling; realistic textures with natural moisture, browning and surface detail; rich, true-to-life color (${style.palette}); soft directional daylight with controlled highlights and shadows; ${form.shot}; professional lens perspective and subtle, natural depth of field; on ${style.surface}; minimal, tasteful props; the food is the unmistakable hero.`,
    'Framing: show enough of the finished food to identify it, with space around it so a wide card or a square thumbnail can be cropped without cutting off defining parts.',
    `Strict exclusions: ${never.join(', ')}; unrelated dishes; incorrect toppings; artificial-looking food; exaggerated steam; plastic textures; random decorative ingredients; incorrect cultural props; duplicate plates; people; fantastical or impossible food.`,
    `Recipe: ${brief}`,
    'Generate the image only.'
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
  const rules = dishRules(recipe);
  return [
    { id: 'dish', label: `Dish identity: this is ${recipe?.title || 'the dish'}, not a similar dish.` },
    { id: 'ingredients', label: show.length ? `Defining ingredients are visible: ${show.join(', ')}.` : 'The defining ingredients of the recipe are visible.' },
    { id: 'regional', label: rules.length ? `Regional appearance matches: ${rules[0]}` : 'The vessel, serving and appearance fit this dish\'s tradition, with no invented cultural details.' },
    { id: 'method', label: 'The look matches the cooking method in the steps (for example roasted, simmered, fried, raw).' },
    { id: 'nothing-extra', label: 'No food, garnish or utensil appears that the recipe does not list.' },
    { id: 'realism', label: 'It looks like real food: no plastic textures, impossible shapes or exaggerated steam.' },
    { id: 'composition', label: 'Composition: the food is the hero, the props are minimal, and there is one plate unless the recipe asks for more.' },
    { id: 'quality', label: 'Sharpness and lighting: in focus where it matters, soft natural light, no glitches.' },
    { id: 'crop', label: 'Responsive crop: the dish still reads as a wide card and as a square thumbnail.' },
    { id: 'no-text', label: 'No text, logo, watermark, border, people or hands.' },
    { id: 'label', label: 'It is labeled as AI-generated, not as a photograph of this dish.' },
  ];
}
