// Cooking problems, answered from the recipe the cook is making. Pure functions.
//
// Rules this file enforces:
// - A fire or smoking oil is answered first, in plain words, with no joke and no attempt to save the dish.
// - A fix is built from the recipe: its liquids, its fats, its starches, its step. An amount is worked out from an amount the
//   recipe lists (a tenth of its liquid), or said as "a spoonful at a time". An amount is never made up.
// - When the right fix depends on something the cook has not said, one question comes first.
// - When nothing safe can fix it (a burnt taste, salt already in), the answer says so and gives the honest options.

import { FAILURE_WORDS } from './readiness.js';

const ML = { ml: 1, l: 1000, cup: 240, cups: 240 };
const clean = (text) => String(text || '').toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').trim();

// The problems this file knows. Each is a plain pattern on what the cook said.
const PATTERNS = [
  ['add-water', /\b(?:should|do|can|could|must|need)\s+(?:i|we)\s+(?:to\s+)?(?:add|put in|pour in|top up|splash in)\s+(?:some\s+|a little\s+|a bit of\s+)?(?:more\s+)?(?:water|liquid|stock|broth)\b|\b(?:add|more) (?:more )?(?:water|liquid) (?:now|yet)\b/],
  ['salty', /\b(?:too salty|over[- ]?salted|salty|added too much salt|too much salt)\b/],
  ['spicy', /\btoo (?:spicy|hot to eat|much heat)\b|\btoo much (?:pepper|chil+i|scotch bonnet|habanero|spice|cayenne)\b|\bburns? my mouth\b|\bway too spicy\b/],
  ['hard-rice', /\b(?:rice|grains?)\b.{0,30}\b(?:hard|firm|crunchy|chalky|raw|undercooked|not cooked|not soft)\b|\b(?:hard|crunchy|undercooked|raw)\b.{0,14}\b(?:rice|grains?)\b/],
  ['mushy', /\b(?:mushy|gummy|soggy|clumpy|gluey|sticky rice|overcooked rice|rice is sticky)\b/],
  ['watery', /\b(?:watery|too thin|too runny|too soupy|runny|won't thicken|will not thicken|not thickening|not thick enough|sauce is thin)\b/],
  ['thick', /\b(?:too thick|like paste|gloopy|dried up|too dry (?:stew|sauce|soup)|barely any (?:sauce|liquid))\b/],
  ['dry-meat', /\b(?:dry|tough|rubbery|chewy|overcooked)\s+(?:chicken|meat|steak|pork|fish|turkey|beef|lamb)\b|\b(?:chicken|meat|steak|pork|fish|turkey|beef|lamb)\b.{0,16}\b(?:is|came out|turned out|got|looks)\s+(?:so |too |really )?(?:dry|tough|rubbery|chewy|overcooked)\b/],
  ['uneven-bake', /\b(?:uneven(?:ly)?|top is (?:burning|browning too fast)|burning on (?:one|the) (?:side|top)|raw in the (?:middle|center|centre)|sunk in the middle|sinking in the middle|cooked on one side)\b/],
  ['delay', /\b(?:taking (?:too )?long|taking forever|longer than (?:the )?(?:recipe|it should)|still not (?:done|ready|cooked|tender)|running late|behind schedule|not ready (?:yet )?after)\b/],
  ['too-much', /\b(?:added|put in|poured in|used)\s+(?:way )?(?:too much|double|twice|extra|too many)\b/],
  ['burning', /\b(?:it is burning|burning|burnt|burned|scorch(?:ed|ing)?|smoking|smells burnt|smell (?:of )?burn(?:t|ing)|stuck to the bottom|catching on the bottom)\b/],
];

export function detectProblem(text) {
  const t = clean(text);
  if (!t) return '';
  if (FAILURE_WORDS.some((item) => item.urgent && item.re.test(t))) return 'fire';
  const hit = PATTERNS.find(([, re]) => re.test(t));
  return hit ? hit[0] : '';
}

// 10 percent of the liquid the recipe lists, as a spoken amount, or "a spoonful at a time" when the recipe lists none.
export function splash(recipe = {}) {
  let ml = 0;
  for (const item of recipe.ingredients || []) {
    if (!/\b(?:water|stock|broth|milk|coconut milk|cream|wine|juice)\b/i.test(String(item?.name || ''))) continue;
    const unit = String(item.unit || '').toLowerCase();
    const amount = Number(item.amount);
    if (Number.isFinite(amount) && amount > 0 && unit in ML) ml += amount * ML[unit];
  }
  if (!ml) return { text: 'a spoonful at a time', ml: 0, grounded: false, why: '' };
  const tenth = Math.max(15, Math.round((ml * 0.1) / 5) * 5);
  return { text: `about ${tenth} milliliters`, ml: tenth, grounded: true, why: `a tenth of the ${Math.round(ml)} milliliters of liquid this recipe lists` };
}

const has = (recipe, re) => (recipe.ingredients || []).filter((item) => re.test(String(item?.name || ''))).map((item) => String(item.name).toLowerCase());
const joinNames = (list) => list.slice(0, 3).join(' or ');

function answerBits(text) {
  const t = clean(text);
  return {
    mild: /\b(?:little|bit|slightly|hint|mildly|a touch)\b/.test(t),
    heavy: /\b(?:very|way|really|so much|a lot|inedible|extremely|badly)\b/.test(t),
    cooking: /\b(?:still|in the pot|in the pan|cooking|on the stove|not finished|not done|not served)\b/.test(t),
    finished: /\b(?:finished|plated|served|already|done cooking|all done|on the table)\b/.test(t),
  };
}

// -> null when the words are not a cooking problem.
// ctx: { recipe, stepText, evidence: { observations, temperatures }, answer }  `answer` is what the cook said to the last question.
export function troubleshoot(text, ctx = {}) {
  const id = ctx.id || detectProblem(text);
  if (!id) return null;
  const recipe = ctx.recipe || {};
  const stepText = String(ctx.stepText || '');
  const dose = splash(recipe);
  const make = (say, extra = {}) => {
    const out = { id, urgent: false, say, ask: '', steps: [], cannotFix: false, pending: null, ...extra };
    if (dose.grounded && `${out.say} ${out.steps.join(' ')}`.includes(dose.text)) out.steps = [...out.steps, `The amount is worked out from your recipe: ${dose.why}. Go a little at a time and taste.`];
    return out;
  };
  const liquids = has(recipe, /\b(?:water|stock|broth)\b/i);
  const bits = answerBits(ctx.answer || text);
  const answered = Boolean(ctx.answer);

  switch (id) {
    case 'fire':
      return make('Turn off the heat if you can reach it safely. Cover the pan with a lid or a baking sheet. Never use water on a grease fire. If it spreads or you cannot cover it, leave the kitchen and call emergency services.', {
        urgent: true,
        steps: ['Turn off the heat only if you can reach it without leaning over the flames.', 'Slide a lid or a metal baking sheet over the pan to cut off the air. Leave it there until it is completely cool.', 'Never use water on burning oil, and never carry the pan.', 'In an oven, keep the door closed and turn the oven off.', 'If the fire is spreading, or you cannot cover it, get everyone out and call emergency services.'],
      });
    case 'burning': {
      if (/\b(?:smok(?:e|ing)|oil)\b/.test(clean(text)) && /\b(?:oil|pan|fry|frying)\b/.test(`${clean(text)} ${clean(stepText)}`)) {
        return make('Take the pan off the heat now and turn the burner off. Smoking oil is past its limit. If it flames, cover it with a lid and never use water.', { urgent: true, steps: ['Move the pan off the heat and turn the burner off.', 'Open a window. Let the oil cool in the pan.', 'If the oil is dark or smells acrid, wipe the pan and start with fresh oil. Burnt oil makes the food taste bitter.'] });
      }
      if (!answered) {
        return make('Take it off the heat first. Then tell me: is it stuck only on the bottom, or does the whole pot smell burnt?', {
          ask: 'Is it only stuck on the bottom, or does the whole pot smell burnt?',
          pending: { id },
          steps: ['Move the pot off the heat and turn the burner off.', 'Do not scrape the bottom. Scraping mixes the burnt bits into the dish.'],
        });
      }
      if (/\b(?:whole|everything|all of it|entire|taste|tastes|through)\b/.test(clean(ctx.answer))) {
        return make('Then I cannot fix it. A burnt taste goes through the whole dish and nothing you add takes it out. The honest options are to start the dish again, or to keep only anything that was not touched and taste it first.', { cannotFix: true, steps: ['Do not stir. Spoon out the top portion into a clean pot without touching the bottom, and taste a small bit.', 'If it tastes burnt, it is not worth saving. Say the word and I will help you restart.'] });
      }
      return make('Good, then it can be saved. Do not scrape. Pour the unburnt part into a clean pot without touching the bottom, taste a spoonful, and finish it there on lower heat.', { steps: ['Pour or ladle the top portion into a clean pot. Leave the stuck layer behind.', 'Taste a spoonful. If it is not bitter or smoky, carry on from this step on lower heat.', 'Soak the stuck pot with hot water so it comes off later.'] });
    }
    case 'hard-rice': {
      const seen = (id) => [...(ctx.evidence?.observations || [])].filter((item) => item.id === id).sort((a, b) => (b.at || 0) - (a.at || 0))[0]?.option || '';
      const liquid = seen('liquid');
      const sawDry = liquid === 'dry' || (liquid === 'absorbed' && seen('grain') === 'firm');
      const sawWet = liquid === 'wet';
      if (!answered && !sawDry && !sawWet) return make('Check the pot first. Is there liquid left in it, or is it dry?', { ask: 'Is there liquid left in the pot, or is it dry?', pending: { id }, steps: ['Keep the lid on and the heat low while you check.'] });
      const dry = sawDry || /\b(?:dry|no (?:water|liquid)|nothing left|all gone)\b/.test(clean(ctx.answer));
      if (dry) return make(`The liquid is gone and the grains are still firm. Add ${dose.text} of hot water, cover tightly, and cook on the lowest heat for a few minutes. Then taste a grain again.`, { steps: [`Sprinkle ${dose.text} of hot water over the rice. Do not stir.`, 'Cover tightly and cook on the lowest heat for 3 to 5 minutes.', 'Taste a grain. Repeat once if the center is still firm.', 'If it is catching on the bottom, take it off the heat and let it steam covered.'].filter(Boolean) });
      return make('There is liquid left, so it is only not done yet. Keep it covered on low heat and check again soon. Do not add more water.', { steps: ['Keep the lid on so the steam stays in.', 'Check again at the next timer, and taste a grain.', 'If the liquid is gone and it is still firm, tell me and we will add a little hot water.'] });
    }
    case 'mushy':
      return make('Overcooked rice cannot be made firm again, but it can still be good. Stop the cooking, spread it on a tray to let the steam out, and use it in a dish that wants soft rice, like fried rice the next day or a pudding.', { cannotFix: true, steps: ['Take the pot off the heat and uncover it to let steam escape.', 'Spread the rice on a tray so it does not keep cooking.', 'Next time, use less liquid or shorten the covered time. This recipe is the guide.'] });
    case 'watery': {
      const starch = has(recipe, /\b(?:potato(?:es)?|yams?|cassava|plantains?|beans?|lentils?|chickpeas?|rice|flour|cornmeal|okra|egusi)\b/i);
      const steps = ['Take the lid off and simmer gently so steam can leave. Stir now and then.', 'Check every few minutes. It thickens as it reduces, so be patient.', starch.length ? `Press a few pieces of ${joinNames(starch)} against the side of the pot with a spoon. Their starch thickens the liquid.` : 'Do not add raw flour: it turns lumpy. If you have cornstarch, mix it with cold water first and add a little at a time.'];
      return make(`Take the lid off and simmer it gently so the extra liquid can cook away. ${starch.length ? `The ${joinNames(starch)} in this recipe will thicken it if you press a few pieces against the pot.` : 'Do not add raw flour.'}`, { steps });
    }
    case 'thick':
      return make(`Stir in ${dose.text} of hot ${liquids.length ? joinNames(liquids) : 'water'} and let it come back to a gentle simmer. Repeat until it is the thickness you want.`, { steps: [`Add ${dose.text} of hot ${liquids.length ? joinNames(liquids) : 'water'}.`, 'Stir and bring back to a gentle simmer for a minute.', 'Taste. Thinning dilutes the seasoning, so adjust the salt last.'] });
    case 'salty': {
      if (!answered) return make('I need two things before I suggest a fix. Is it still in the pot or already served, and is it a little too salty or very salty?', { ask: 'Is it still in the pot or already served, and is it a little too salty or very salty?', pending: { id }, steps: ['Do not add anything yet. Salt cannot be removed, only spread out.'] });
      const bulk = has(recipe, /\b(?:potato(?:es)?|rice|yams?|plantains?|pasta|bread|beans?|cassava|couscous|noodles?)\b/i);
      const acid = has(recipe, /\b(?:lemon|lime|vinegar|tomato)\b/i);
      if (bits.finished && !bits.cooking) return make('Salt cannot be taken out of a finished dish. Serve it with something plain: unsalted rice, bread, yam, plantain, or potatoes, or a plain vegetable on the side, and do not add any salt at the table.', { cannotFix: true, steps: ['Serve smaller portions with a plain starch.', bulk.length ? `Cook more ${joinNames(bulk)} with no salt and serve it alongside.` : 'Cook a plain starch with no salt and serve it alongside.', 'Write down the amount for next time.'] });
      if (bits.heavy) return make(`If it is very salty, the only real fix is to make it bigger. Add ${dose.text} of unsalted ${liquids.length ? joinNames(liquids) : 'water'} and more of the main ingredients with no salt, then taste. If that does not work, I would rather say it cannot be saved than invent a fix.`, { steps: [`Add ${dose.text} of unsalted ${liquids.length ? joinNames(liquids) : 'water'}.`, bulk.length ? `Add more ${joinNames(bulk)} cooked without salt, if you have it.` : 'Add more of the unsalted main ingredients if you have them.', 'Simmer 5 minutes and taste. Repeat once.', 'Stop salting for the rest of the recipe.'] });
      return make(`For a little too salty, stretch it. Add ${dose.text} of unsalted ${liquids.length ? joinNames(liquids) : 'water'}, simmer 5 minutes, and taste.${acid.length ? ` A small squeeze of ${joinNames(acid)} can make it taste less sharp, but it does not take salt out.` : ''}`, { steps: [`Add ${dose.text} of unsalted ${liquids.length ? joinNames(liquids) : 'water'}.`, 'Simmer 5 minutes and taste.', acid.length ? `A small squeeze of ${joinNames(acid)} brightens it. It hides salt, it does not remove it.` : '', 'Do not add any more salt.'].filter(Boolean) });
    }
    case 'spicy': {
      const soothing = has(recipe, /\b(?:coconut milk|cream|yogh?urt|butter|milk|cheese|sour cream|peanut butter)\b/i);
      const sweet = has(recipe, /\b(?:sugar|honey|tomato|plantain|onion|carrots?)\b/i);
      return make(`Heat cannot be removed, only spread out. ${soothing.length ? `This recipe already has ${joinNames(soothing)}, and a spoonful more will soften it. ` : 'Fat and dairy soften it, like a spoonful of yogurt, coconut milk, or butter. '}Add a little at a time and taste.`, { cannotFix: false, steps: [soothing.length ? `Stir in a spoonful of ${joinNames(soothing)} and taste.` : 'Stir in a spoonful of yogurt, coconut milk, or butter, if you have it, and taste.', sweet.length ? `More ${joinNames(sweet)} cooked in can round it off.` : 'A small pinch of sugar can round off the heat.', 'Serve with plain rice, bread, or yam to cool each bite.', 'Do not add water: it spreads the heat and dulls the flavour.'] });
    }
    case 'dry-meat':
      return make('Cooked meat cannot be made juicy again, but it can be saved. Slice it thin across the grain, warm it in a little sauce or broth, and do not cook it further. Dry or juicy does not tell you it is safe, so still check with a thermometer.', { cannotFix: true, steps: ['Rest it 5 minutes, then slice thinly against the grain.', 'Warm the slices in a little of the sauce, broth, or pan juices over low heat, only until warm.', 'Do not cook it longer. More heat only dries it further.', 'Check poultry reaches 74 degrees Celsius, 165 Fahrenheit with a thermometer. Juiciness is not proof of safety.'] });
    case 'uneven-bake':
      if (!answered) return make('Which part is off: the top browning too fast, the edges, or the center still raw?', { ask: 'Which part is off: the top browning too fast, the edges, or the center still raw?', pending: { id }, steps: ['Keep the oven door closed while you tell me.'] });
      if (/\b(?:top|brown|dark)\b/.test(clean(ctx.answer))) return make('Lay a loose sheet of foil over the top and carry on. That slows the browning without stopping the center from cooking.', { steps: ['Cover the top loosely with foil.', 'Keep baking and check at the next timer.', 'If your oven runs hot, lower the temperature next time.'] });
      if (/\b(?:center|middle|raw|wet)\b/.test(clean(ctx.answer))) return make('Lower the temperature a little, cover the top loosely with foil if it is already brown, and give it more time. Test the center again before you take it out.', { steps: ['Cover loosely with foil if the top is already brown.', 'Bake a few more minutes and test the center again.', 'Do not open the door more than you must: it drops the heat.'] });
      return make('Turn the pan around halfway through and keep an eye on the side that is cooking faster. If the top is already brown, cover it loosely with foil.', { steps: ['Rotate the pan 180 degrees.', 'Cover the faster side loosely with foil.', 'Check again at the next timer.'] });
    case 'delay':
      return make('Recipe times are a guide, and your heat and pot change them. Do not turn the heat up high to catch up. Check the sign the step names, give it a few more minutes, and check again.', { steps: ['Check the heat is steady and not too low.', stepText ? `Check the sign in this step: ${stepText.slice(0, 160)}` : 'Check the sign the recipe step names.', 'Add 3 to 5 minutes on a timer and check again.', 'For meat, poultry, fish, or eggs, use a food thermometer, not the clock.'] });
    case 'too-much':
      return make('Tell me which ingredient and about how much more than the recipe. For salt or spice, the fix is to dilute, not to remove. For a main ingredient, the fix is to scale the others to match.', { ask: 'Which ingredient, and about how much more than the recipe says?', pending: { id }, steps: ['Stop adding anything.', 'Tell me the ingredient and the amount, and I will compare it with the recipe.'] });
    case 'add-water': {
      const obs = ctx.evidence?.observations || [];
      const dry = obs.some((item) => item.id === 'liquid' && item.option === 'dry');
      const wet = obs.some((item) => item.id === 'liquid' && item.option === 'wet');
      if (dry) return make(`Yes, a little. The liquid is gone and it is not done yet. Add ${dose.text} of hot water, cover, and cook on the lowest heat for a few minutes.`, { steps: [`Add ${dose.text} of hot water and do not stir.`, 'Cover and cook on the lowest heat for 3 to 5 minutes.'] });
      if (wet) return make('Not yet. There is still liquid in the pot, and extra water now can make it soggy. Keep it covered and check again soon.', { steps: ['Keep the lid on and check again at the next timer.'] });
      return make('Not before you check. Is there still liquid in the pot, and is the food still firm?', { ask: 'Is there still liquid in the pot, and is the food still firm?', pending: { id: 'hard-rice' }, steps: ['Check without stirring.'] });
    }
    default:
      return null;
  }
}
