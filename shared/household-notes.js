// Notes for the people a recipe will feed, by age and pregnancy. They follow widely published public
// health advice (NHS, CDC, FDA): honey and added salt for babies, choking risks for young children,
// and raw or undercooked foods, high-mercury fish and alcohol for higher-risk groups. They read the
// written recipe only, so they are prompts to check, never a guarantee that a dish is safe.

const fold = (value) => String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Ages are typed freely: "9 months", "18 mo", "2", "2 years", "1.5".
export function ageInYears(value) {
  const text = fold(value).trim();
  const number = Number.parseFloat(text.replace(',', '.'));
  if (!Number.isFinite(number) || number < 0) return null;
  if (/\b(m|mo|mos|month|months|mois|mes|meses)\b/.test(text)) return number / 12;
  if (/\b(w|wk|wks|week|weeks)\b/.test(text)) return number / 52;
  return number;
}

export function householdGroups(life) {
  const people = Array.isArray(life?.people) ? life.people : [];
  const groups = { baby: [], young: [], child: [], unknownChild: [], older: [], pregnant: (life?.medical || []).includes('pregnancy') };
  for (const person of people) {
    const name = String(person?.name || '').trim() || 'Someone';
    const age = ageInYears(person?.age);
    if (age === null) { if (person?.child) groups.unknownChild.push(name); continue; }
    if (age < 1) groups.baby.push(name);
    if (age < 5) groups.young.push(name);
    if (age < 18 || person?.child) groups.child.push(name);
    if (age >= 65) groups.older.push(name);
  }
  return groups;
}

const HONEY = /\bhoney\b/;
const SALTY = /\b(salt|stock cube|bouillon|maggi|soy sauce|fish sauce|stock)\b/;
const NUTS = /\b(peanuts?|groundnuts?|almonds?|cashews?|walnuts?|hazelnuts?|pecans?|pistachios?|macadamias?|pine nuts?|egusi seeds?)\b/;
const GROUND = /\b(butter|paste|ground|flour|milk|oil|powder|meal|crushed|sauce)\b/;
const ROUND = /\b(grapes?|cherry tomato(es)?|popcorn|whole olives?|blueberr(y|ies)|hard (sweets|candy|candies))\b/;
const RAW_FISH_DISH = /\b(ceviche|sushi|sashimi|poke|gravlax|tartare|crudo|kokoda|carpaccio|kinilaw|oka i'a|ota ika)\b/;
const RAW_FISH = /\b(raw|sushi[- ]grade|sashimi[- ]grade|smoked salmon|lox|cold[- ]smoked)\b/;
const RAW_EGG = /\b(raw eggs?|runny|soft[- ]boiled|soft[- ]poached|homemade mayonnaise|yolks? (are |is )?(still )?(soft|runny|liquid)|soft yolks?)\b/;
const RARE = /\b(rare|medium[- ]rare|pink in the middle|tartare)\b/;
const SOFT_CHEESE = /\b(unpasteuri[sz]ed|raw[- ]milk|brie|camembert|blue cheese|gorgonzola|roquefort|queso fresco)\b/;
const LIVER = /\b(liver|pate|pâté)\b/;
const MERCURY = /\b(swordfish|shark|marlin|king mackerel|tilefish|bigeye tuna|orange roughy)\b/;
const ALCOHOL = /\b(wine|beer|stout|rum|brandy|cognac|whisk(e)?y|vodka|sake|sherry|port|liqueur|tequila|gin|palm wine|calvados)\b/;
const NOT_ALCOHOL = /\b(vinegar|non[- ]?alcoholic|alcohol[- ]free)\b/;

const join = (names) => (names.length <= 2 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

export function householdNotes(recipe, life) {
  const groups = householdGroups(life);
  const items = (recipe?.ingredients || []).map((item) => fold(typeof item === 'string' ? item : item?.name)).filter(Boolean);
  const steps = fold((recipe?.steps || []).map((step) => (typeof step === 'string' ? step : step?.text || '')).join(' '));
  const title = fold(`${recipe?.title || ''} ${recipe?.dish || ''}`);
  const find = (pattern) => items.find((name) => pattern.test(name));
  const notes = [];
  const add = (level, text) => { if (!notes.some((note) => note.text === text)) notes.push({ level, text }); };
  const unknown = groups.unknownChild;
  const babies = groups.baby.length ? join(groups.baby) : unknown.length ? `${join(unknown)}, if under 12 months,` : '';
  const young = groups.young.length ? join(groups.young) : unknown.length ? `${join(unknown)}, if under 5,` : '';

  const honey = find(HONEY);
  if (babies && honey) add('warning', `Honey is not safe for ${babies} — babies under 12 months can get infant botulism from honey, even when it is cooked. Serve their portion without it.`);
  const salty = find(SALTY);
  if (babies && salty) add('note', `Babies under 12 months should not have added salt. Take out a portion for ${babies} before adding ${salty.includes('salt') ? 'salt' : salty}.`);

  const nut = items.find((name) => NUTS.test(name) && !GROUND.test(name));
  if (young && nut) add('warning', `Whole or chopped nuts are a choking risk for ${young}. Grind them finely or use a smooth nut butter for their portion.`);
  const round = find(ROUND);
  if (young && round) add('warning', `${round[0].toUpperCase()}${round.slice(1)} can block a small child's airway. For ${young}, cut round foods lengthwise into quarters.`);

  const rawFish = RAW_FISH_DISH.test(title) ? (recipe?.title || 'This dish') : find(RAW_FISH);
  const rawEgg = find(RAW_EGG) || (RAW_EGG.test(steps) ? 'runny or raw egg' : '');
  const rare = RARE.test(steps) && /\b(beef|lamb|steak|duck|venison|burger|minced|ground)\b/.test(`${items.join(' ')} ${steps}`) ? 'meat served rare' : '';
  const cheese = find(SOFT_CHEESE);
  const higherRisk = [groups.pregnant ? 'pregnancy' : '', young ? `young children (${young})` : '', groups.older.length ? `adults 65 and over (${join(groups.older)})` : ''].filter(Boolean);
  if (higherRisk.length) {
    const who = higherRisk.join(', ');
    if (rawFish) add('warning', `${rawFish} uses raw, cured or cold-smoked fish, which is advised against for ${who}. Cook the fish through for those portions.`);
    if (rawEgg) add('warning', `The recipe uses ${rawEgg}. For ${who}, cook eggs until the white and yolk are firm, or use pasteurised eggs.`);
    if (rare) add('warning', `The method serves meat rare. For ${who}, cook it through until no pink remains.`);
    if (cheese) add('warning', `${cheese[0].toUpperCase()}${cheese.slice(1)} can carry listeria. For ${who}, use a pasteurised hard cheese or cook it until steaming hot.`);
  }
  if (groups.pregnant) {
    const liver = find(LIVER);
    if (liver) add('warning', `${liver[0].toUpperCase()}${liver.slice(1)} is high in vitamin A and is advised against during pregnancy.`);
  }
  const mercury = find(MERCURY);
  if (mercury && (groups.pregnant || groups.child.length || unknown.length)) add('warning', `${mercury[0].toUpperCase()}${mercury.slice(1)} is high in mercury and is advised against during pregnancy and for children. Swap in salmon, cod or sardines.`);

  const alcohol = items.find((name) => ALCOHOL.test(name) && !NOT_ALCOHOL.test(name));
  const kids = [...groups.child, ...unknown];
  if (alcohol && (groups.pregnant || kids.length)) add('note', `Cooking does not remove all the alcohol from ${alcohol}; some stays even after long simmering. Leave it out or use stock for ${[groups.pregnant ? 'a pregnant cook' : '', kids.length ? join([...new Set(kids)]) : ''].filter(Boolean).join(' and ')}.`);
  return notes;
}
