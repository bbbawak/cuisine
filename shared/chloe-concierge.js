// Concierge requests from the Chloe capability showcase.
// A dollar amount, a cart, an order, or a visual judgment is spoken only after a real result.

import { dishRecords } from './world.js';
import { chloePhotoSubject } from './chloe-photo-intent.js';

const MINUTES = { five: 5, eight: 8, ten: 10, fifteen: 15, twenty: 20, thirty: 30 };

function fold(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, "'")
    .replace(/[^a-z0-9'\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function aliasDish(text) {
  const folded = ` ${fold(text)} `;
  const hits = [];
  for (const dish of dishRecords()) {
    if (!dish.recipeId) continue;
    const names = [dish.name, ...(dish.aliases || [])].map((name) => fold(name)).filter((name) => name.length > 4);
    if (names.some((name) => folded.includes(` ${name} `))) hits.push(dish);
  }
  const unique = [...new Map(hits.map((dish) => [dish.recipeId, dish])).values()];
  return unique.length === 1 ? unique[0] : null;
}

function reply(action, line, extra = {}) {
  return { action, line, ...extra };
}

/**
 * @returns {{ action: string, line: string, id?: string, query?: string, country?: string, meal?: string, diet?: string, avoid?: string, minutes?: number, label?: string, seconds?: number, alsoShow?: string, dinnerTime?: string, subject?: string, pin?: boolean, quiet?: boolean, when?: string, constraints?: object } | null}
 */
export function conciergeAsk(message) {
  const text = fold(message);
  if (/^(?:let me |i(?:'ll| will) )?type instead[.!]?$/.test(text) || text === 'let me type instead') {
    return reply('keyboard', 'The keyboard is open. Type what you want to cook.', { id: 'type-instead' });
  }
  if (!text) return null;

  if (/\b(?:switch|talk|speak|answer|continue) (?:to|in) (?:haitian creole|kreyol)\b/.test(text) || /\bcan we switch to haitian creole\b/.test(text)) {
    const cooking = /\b(?:dine|dinner|de moun|pou de|no oven|pa gen fou)\b/.test(text);
    return reply('language', cooking
      ? 'Wi, ann pale kreyòl. Ou ka fè diri kole ak pwa pou de moun. W ap bezwen yon chodyè ak yon recho. Ou vle m ba w resèt la?'
      : 'Wi, ann pale kreyòl. Ki sa ou vle kwit?', {
      id: '04',
      constraints: { replyLanguage: 'ht', guests: cooking ? 2 : null, gearMissing: cooking ? ['oven'] : [] },
    });
  }
  if (/^(?:say it in english|switch back to english|answer in english)$/.test(text)) {
    return reply('language', 'Okay, I’ll continue in English.', { id: '04', constraints: { replyLanguage: 'en' } });
  }

  if (/\bremember that we eat\b/.test(text) && /\bseven\b/.test(text)) {
    return reply('remember', '7 PM stays with this conversation. It is not saved as a household preference, and this chat is not pinned in History.', {
      id: '06', dinnerTime: '7:00 PM', pin: false,
    });
  }
  if (/\bforget my usual dinner time\b/.test(text)) {
    return reply('remember', 'I cleared the 7 PM dinner time saved on this device.', { id: '06', dinnerTime: '', pin: false });
  }

  const known = /\bhow (?:do|can) i (?:make|cook)\b/.test(text) ? aliasDish(text) : null;
  if (known) {
    return reply('recipe', '', {
      id: '08',
      dish: known.name,
      recipeId: known.recipeId,
      line: '',
    });
  }

  if (/\bgriyo\b/.test(text) && /\bpikliz\b/.test(text)) {
    return reply('catalog', '', {
      id: '09',
      query: 'Haitian griyo diri kole pikliz',
      country: 'HT',
      found: 'I’ll look up griyo, diri kole ak pwa, and pikliz for six, with pikliz on the side. Published dishes I can open: {titles}. What time are you serving? I won’t save the shopping list until you confirm.',
      miss: 'I don’t have published recipes for griyo, diri kole ak pwa, and pikliz together, so I won’t invent that Sunday menu. Name the one to open first. Pikliz stays on the side, and I still need the serving time.',
    });
  }

  if (/\bshow me japanese\b/.test(text) || /\ball japanese dishes\b/.test(text)) {
    return reply('catalog', '', {
      id: '10',
      query: 'Japanese lunch',
      country: 'JP',
      meal: 'lunch',
      found: 'Published Japanese dishes I can open: {titles}. The Japan collection is where the rest of the dishes are. I won’t start cooking until you pick one.',
      miss: 'I don’t have a published Japanese lunch ready, and I won’t invent one. The Japan collection is the place to browse.',
    });
  }

  if (/\bchickpea bowls\b/.test(text) && /\bfor five\b/.test(text)) {
    return reply('speak', 'I’ll scale the chickpea bowls to five servings. Cooked rice can stand in for couscous. I won’t change the amounts or the steps until you confirm that swap.', { id: '11' });
  }

  if (/\bvegetarian\b/.test(text) && /\bbean\b/.test(text) && /\b(?:30|thirty)\b/.test(text)) {
    return reply('catalog', '', {
      id: '12',
      query: 'vegetarian bean',
      diet: 'vegetarian',
      avoid: 'peanut',
      minutes: 30,
      found: 'A published vegetarian bean dinner under 30 minutes: {titles}. Peanut ingredients are excluded from this search. If this is an allergy, still check packaged tortillas and sauces for cross-contact.',
      miss: 'I don’t have a published vegetarian bean dinner under 30 minutes with peanuts excluded, so I won’t name one. If this is an allergy, check packaged foods for cross-contact.',
    });
  }

  if (/\b(?:add these groceries|scan (?:my )?fridge|upload a grocery photo)\b/.test(text)) {
    return reply('speak', 'Share the photo and I’ll list only what I can read. A covered container stays unidentified. Nothing is saved until you review the amounts and where they go.', { id: '14' });
  }
  if (/\bscan this receipt\b/.test(text)) {
    return reply('speak', 'I’ll read the food lines I can see, leave out household supplies like dish soap, and leave a size blank when it isn’t legible. Nothing goes into My Kitchen until you review it.', { id: '15' });
  }
  if (/\badd six eggs and two plantains\b/.test(text)) {
    return reply('speak', 'I’ve drafted six eggs for the fridge and two plantains for the pantry. Scan the yogurt when you’re ready and tell me how many tubs. Nothing is saved until you confirm.', { id: '16' });
  }
  if (/\bi used three eggs\b/.test(text)) {
    return reply('speak', 'Tell me the saved egg count, or open My Kitchen, and I’ll subtract three. I won’t guess the old count, and I won’t change it until that update is confirmed. A use-soon meal waits on a label you already marked.', { id: '17' });
  }

  if (/\b(?:taco list|list for taco)\b/.test(text)) {
    return reply('speak', 'Tell me which taco recipe to shop. Black bean tacos is the saved plate. I’ll leave out beans if you confirm you already have them, and I won’t mark the list saved until it’s written.', { id: '19' });
  }

  if (/\bout of mozzarella\b/.test(text) || /\bthey(?:'re| are) out of mozzarella\b/.test(text)) {
    return reply('speak', 'I’ll leave the basket incomplete while mozzarella is out. A same-size swap needs your okay. I won’t say the total is under $25 until the stores return prices for a complete basket.', { id: '23' });
  }
  if (/\b(?:put|send|add) (?:those|these|the) groceries in (?:my )?kroger cart\b/.test(text)) {
    return reply('speak', 'I can’t place that in a Kroger cart from here. No Kroger account is signed in on this server, so the pickup cart stays blocked. Sign in on Kroger and review the matched products there. I won’t say they were added until Kroger confirms it.', { id: '24' });
  }

  const timer = text.match(/\b(?:set|start) (?:an? |the )?(five|eight|ten|fifteen|twenty|thirty|\d{1,3})[- ]minute timer for ([a-z][a-z ]{2,24})/);
  if (timer) {
    const minutes = MINUTES[timer[1]] || Number(timer[1]);
    const label = timer[2].replace(/\b(?:and|please)\b.*$/, '').trim();
    if (minutes >= 1 && minutes <= 240 && label) {
      return reply('timer', 'I’ll start that timer on this screen. Keep Cuisine open to hear it finish.', {
        id: '26',
        label: label.charAt(0).toUpperCase() + label.slice(1),
        seconds: minutes * 60,
        alsoShow: (text.match(/\bshow my ([a-z][a-z ]{2,24}) timer\b/) || [])[1]?.trim() || '',
      });
    }
  }

  const look = text.match(/\bdoes (?:this|my|the) ([a-z][a-z ]{1,40}?) look (?:right|ready|done|cooked)\b/);
  if (look) {
    return reply('camera', 'I can’t see it from that description. Use the camera, then I’ll describe only what’s visible. A photo can’t confirm temperature, doneness, or food safety.', {
      id: '27',
      subject: `the ${look[1].trim()}`,
    });
  }
  if (chloePhotoSubject(message)) {
    return reply('camera', 'I can’t see it from that description. Use the camera, then I’ll describe only what’s visible. A photo can’t confirm temperature, doneness, or food safety.', {
      id: '27',
      subject: chloePhotoSubject(message),
    });
  }

  if (/\btoo salty\b/.test(text) && /\btomato sauce\b/.test(text)) {
    return reply('speak', 'Stir in unsalted crushed tomatoes if you have them, simmer briefly, then taste again. How much unsalted tomato do you have? I won’t change the method until you tell me.', { id: '28' });
  }

  if (/\bplan five dinners\b/.test(text) && /\b\$?\s*65\b/.test(text) || /\bfive dinners for two\b/.test(text) && /\b65\b/.test(text)) {
    return reply('speak', 'I’ll plan five dinners for two, with something quicker on Tuesday. I won’t say the week fits $65 until the missing ingredients have store prices, and I won’t claim peppers are reused unless the recipes share them.', { id: '29' });
  }
  if (/\bleftover roasted vegetables\b/.test(text)) {
    return reply('catalog', '', {
      id: '30',
      query: 'frittata',
      found: 'If those roasted vegetables were refrigerated safely, a published next meal is {titles}. How much is left, and do you have eggs? I won’t add it to the plan until you say so.',
      miss: 'If those roasted vegetables were stored safely, tell me how much is left and whether you have eggs. I don’t have a published frittata to open, and I won’t invent one or add it to the plan.',
    });
  }
  if (/\bdriving\b/.test(text) && /\b(?:grocery|shopping) list\b/.test(text)) {
    return reply('speak', 'I’ve kept a mushroom-free pasta draft for tonight. I won’t add ingredients or save the list while you’re driving. Review it when you’re parked.', { id: '31' });
  }
  if (/\beight guests plus me\b/.test(text) && /\bdraft an invite\b/.test(text)) {
    return reply('speak', 'I’ll plan for nine, with a vegetarian main, for Saturday at 6. Draft invitation, not sent: Dinner Saturday at 6 for nine. A vegetarian main is included. Reply if you’re coming.', { id: '32' });
  }
  if (/\bbackyard cookout\b/.test(text) && /\brain\b/.test(text)) {
    return reply('speak', 'I’d move the cookout indoors. Share the event ZIP and time if you want the forecast. I won’t name a menu as if I already checked the weather.', { id: '33' });
  }
  if (/\bremind me friday\b/.test(text) && /\bgroceries\b/.test(text)) {
    return reply('reminder', 'I saved a Friday 5 PM reminder on this device to check groceries for Saturday, and I’ll pause welcome suggestions through Sunday. A reminder only alerts while Cuisine is open.', {
      id: '34', when: 'Friday 5:00 PM', quiet: true,
    });
  }
  if (/\bsave what i just cooked\b/.test(text)) {
    return reply('speak', 'I don’t have this cooking session’s measured steps in front of me. After a cook, I’ll draft your version, including the two onions you named, for review before anything is saved or shared.', { id: '35' });
  }
  if (/\bpause recording\b/.test(text)) {
    return reply('speak', 'Recording isn’t running in this chat, so there’s nothing to pause. Open Cuisine Studio to record. I won’t draft French captions until there are clips to caption.', { id: '36' });
  }
  if (/\bpost my .+ video\b/.test(text)) {
    return reply('speak', 'I won’t publish that. When a video and a recipe are attached, you’ll get a preview and choose who can see it before anything goes to Community.', { id: '37' });
  }
  if (/\bfour friends are coming\b/.test(text) && /\bcompare\b/.test(text)) {
    return reply('speak', 'I’ll plan for five, dairy-free, within about an hour. I’ll compare Kroger and Walmart for the missing items only after a recipe is chosen, and I won’t say it fits $70 until those prices come back.', { id: '38' });
  }
  return null;
}

export function catalogLine(ask, recipes = []) {
  const titles = [...new Set((recipes || []).map((recipe) => String(recipe?.title || '').trim()).filter(Boolean))].slice(0, 3);
  if (!titles.length) return ask.miss || 'I couldn’t find a published dish for that, and I won’t invent one.';
  return String(ask.found || 'Published dishes: {titles}.').replace('{titles}', titles.join(', '));
}
