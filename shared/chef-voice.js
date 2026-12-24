// How the AI Chef talks: warm, quick, a little funny, and never funny about safety.
// The same words feed the model's instructions and the lines the panel says without the model, so the chef
// sounds like one person whether or not a chat reply is available.

import { CHLOE_SYSTEM } from './chloe-system.js';

/** Public name of Cuisine’s AI chef. */
export const CHEF_NAME = 'Chloe';

/** Full Chloe persona, shared by dock lines, /api/agent, and assistant chat. */
export const CHEF_PERSONA = CHLOE_SYSTEM;

// Words that mean "this is not the moment for a joke".
const SERIOUS = /\b(burn(?:ed|t|ing)?|on fire|fire|scald|cut myself|bleed|allerg\w*|anaphyla\w*|chok\w*|food poison\w*|raw (?:chicken|pork|meat|egg)|undercooked|spoiled|expired|smells? (?:off|bad)|sick|ill|hospital|ambulance|emergency|poison\w*)\b/i;
export const isSeriousTalk = (text) => SERIOUS.test(String(text || ''));

// Happening right now and dangerous: these get the fixed safety line at once, before any model call.
// "No allergies", "is it undercooked?" or "the rice is a bit burnt" are questions, not emergencies,
// and go to the model, which answers them seriously.
const EMERGENCY = /\b(?:on fire|catch(?:es|ing)? fire|caught fire|grease fire|fire (?:is )?spreading|cut myself|cut my (?:finger|hand)|bleeding|bleed(?:s)? (?:a lot|badly)|burn(?:ed|t) (?:myself|my (?:hand|arm|finger))|scald(?:ed)? (?:myself|my)|anaphyla\w*|allergic reaction|(?:can'?t|cannot) breathe|chok(?:e|es|ing)|swallowed|throat (?:is )?(?:closing|swelling)|ambulance|emergency|call 911|poison(?:ed|ing))\b/i;
const NEGATED = /\b(?:no|not|without|any|none|zero)\s+(?:\w+\s+)?(?:allerg\w*|emergency)\b/i;
export const isEmergencyTalk = (text) => {
  const t = String(text || '');
  return EMERGENCY.test(t) && !NEGATED.test(t);
};

const hash = (text) => [...String(text || '')].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 7);
const pick = (pool, seed) => pool[hash(seed) % pool.length];
const plural = (n, one, many) => (n === 1 ? one : many);

export const GREETING = 'Hey, I’m Chloe. What are we cooking? Name a dish, what’s in the fridge, or just say “what should I cook?” and I’ll dig in with you. If something is on fire, say so first.';

// Chloe, including a cut-off “Chlo” from typing or speech. Never a dish name.
const CHEF_NAME_PATTERN = '(?:chlo[eé]|cloe|chlo)';

/** The whole turn is only her name, or “Hey Chlo” / “Hi Chloe” / “Hey, hey, hey, Chloe”. */
export function isChefNameOnly(text) {
  const t = String(text || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return /^(?:(?:hey|hi|hello|yo|hiya|heya|ok|okay)\s+)*(?:chloe|chlo|cloe|chef)$/.test(t);
}

/** Strip a leading or trailing “Chloe, ” / “Chlo” / “Chef” address so routing hears the real ask. */
export function stripChefAddress(text) {
  return String(text || '')
    .replace(new RegExp(`^\\s*(?:hey|hi|hello|yo)[,!\\s]+${CHEF_NAME_PATTERN}\\b[,!\\s.]*`, 'i'), '')
    .replace(/^\s*(?:hey|hi|hello|yo)[, !\s]+/i, '')
    .replace(new RegExp(`^\\s*${CHEF_NAME_PATTERN}\\b[,!\\s.]*`, 'i'), '')
    .replace(new RegExp(`[, !\\s]+(?:chef|${CHEF_NAME_PATTERN})\\s*[.!?]*$`, 'i'), '')
    .replace(new RegExp(`\\b(?:chef|${CHEF_NAME_PATTERN})\\s*$`, 'i'), '')
    .trim();
}

// “Hey”, “hi”, “yo”, “Hey Chloe”, “Hey, hey, hey, Chloe”, not a dish name. Answer like a person, never search for a recipe called that.
const HELLO_ASK = /^(?:(?:hey|hi|hello|howdy|yo|sup|hiya|heya|good\s+(?:morning|afternoon|evening)|what'?s\s+up|whats\s+up)[,.! ]*)+(?:\s*(?:there|chef|chloe|chlo|cloe|nala|cuisine))?[.!?]*$/i;
export const isCasualHello = (text) => {
  const raw = String(text || '').trim();
  if (!raw) return false;
  return HELLO_ASK.test(raw) || HELLO_ASK.test(stripChefAddress(text)) || isChefNameOnly(raw);
};

// “Hey Chloe, how are you?” / “I’m so tired”, conversation, never a dish titled that.
const HOW_ARE_YOU = /^(?:(?:hey|hi|hello|hiya|heya|yo)[, !.]?\s+)?(?:chloe[, !.]?\s+)?(?:how(?:'s|s| are| is)?\s+(?:you(?:\s+(?:doing|feeling))?|it\s+going|everything|your\s+day|things)|what(?:'s|s| is)\s+up|how\s+do\s+you\s+do)(?:\s*[.!?…]*)?$/i;
// Bare tired/bored only, “I’m tired and want something easy” is a cooking ask, not small talk.
const SMALL_TALK = /^(?:i(?:['’]?m| am)\s+(?:so\s+)?(?:tired|exhausted|stressed|bored)(?:\s+today)?|long\s+day(?:\s+today)?)(?:\s*[.!?…]*)?$/i;
// “Done”, “thanks”, “ok”, acknowledgments, never a recipe called Done.
const ACK = /^(?:done|ok(?:ay)?|cool|nice|great|perfect|got it|thanks(?: you)?|thank you|thx|cheers|bye|goodbye|later)(?:\s*[.!?…]*)?$/i;
const FOOD_WORD = /\b(?:cook|recipe|make|bake|fry|boil|jollof|eru|ndol[eé]?|dinner|lunch|breakfast|ingredient|pantry|stock|servings?|fufu|soup|stew)\b/i;

/** Mic / hearing / presence checks, never a dish title. */
const MIC_CHECK_CORE = /^(?:can you hear me|could you hear me|can you hear(?: that| this| us)?|are you (?:there|listening|getting (?:my |the )?audio)|are you getting my audio|you (?:there|listening)|did you (?:get|catch|hear) that|you got that|is this (?:thing )?on|testing(?:\s+(?:the\s+)?(?:mic|microphone|audio))?|mic(?:rophone)? check|audio check|let me know what i can hear|what (?:can|could) i hear|can i (?:be )?hear(?:d)?)\s*[.!?]*$/i;

function bareVoiceText(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isMicCheck(text) {
  const asked = String(text || '').trim();
  if (!asked || asked.length > 140) return false;
  const bare = bareVoiceText(stripChefAddress(asked) || asked);
  const full = bareVoiceText(asked);
  if (MIC_CHECK_CORE.test(asked) || MIC_CHECK_CORE.test(stripChefAddress(asked)) || MIC_CHECK_CORE.test(bare) || MIC_CHECK_CORE.test(full)) return true;
  // Loose: hearing/listening check with no food words.
  if (FOOD_WORD.test(bare) || FOOD_WORD.test(full)) return false;
  return /\b(?:hear me|hear that|you hear|can you hear|are you listening|mic check|what i can hear)\b/.test(bare || full);
}

/** True when a “dish” string is clearly a mic/hearing phrase, not food. */
export function isFakeHearDish(dish) {
  const bare = bareVoiceText(dish);
  if (!bare) return false;
  if (FOOD_WORD.test(bare)) return false;
  return /\b(?:hear|hearing|listening|mic|microphone)\b/.test(bare);
}

/** “Can you hear me? How do I make Eru?” → mic ack + remaining cooking ask. */
export function splitMicCheckRequest(text) {
  const asked = String(text || '').trim();
  if (!asked) return null;
  const split = asked.match(
    /^(?:(?:hey|hi|hello|yo)[, !\s]+)?(?:chloe[, !\s]+)?(?:can you hear me|could you hear me|are you (?:there|listening)|mic(?:rophone)? check|testing(?:\s+(?:the\s+)?(?:mic|microphone))|let me know what i can hear)[.!?;:]+\s*(.+)$/i,
  );
  if (split?.[1]?.trim()) {
    const rest = split[1].trim();
    if (rest && !isMicCheck(rest)) return { micCheck: true, rest };
  }
  if (isMicCheck(asked)) return { micCheck: true, rest: '' };
  return null;
}

/** Spoken vs typed mic-check acknowledgments. */
export function micCheckLine({ spoken = false, cooking = false } = {}) {
  if (cooking) {
    return spoken ? 'Yep, I can hear you. Ready when you are.' : 'Yep, I got your message. Ready when you are.';
  }
  if (spoken) return 'Yep, I can hear you.';
  return 'Yep, I got your message.';
}

export function clarifyHearOrEatLine() {
  return 'Did you mean whether I can hear you, or are you asking for more ideas on what to eat?';
}

/** Spoken cook-along opening. Later steps come from the cook guide so prep already done is not repeated. */
export function spokenCookHelp(dish) {
  const name = String(dish || '').replace(/\s+/g, ' ').trim();
  if (/butternut/i.test(name) && /soup/i.test(name)) {
    return 'For about four bowls, I’d start with one medium butternut squash, one onion, and about three cups of stock. I’d roast the squash if you have an oven for a sweeter flavor. Is yours whole or already cubed?';
  }
  const titled = name || 'that dish';
  return `We’ll make ${titled} in the chat. Are you starting from scratch, or is something already done?`;
}

/** Generic spicy-comfort craving, not a named dish, technique or mild preference. */
export function spiceComfortCraving(message) {
  const text = String(message || '').trim();
  return /\b(?:spicy|spicier)\b/i.test(text) && /\b(?:comforting|comfort food|cozy|comfort)\b/i.test(text)
    && /\b(?:want|crav(?:e|ing)|in the mood|something|recommend|suggest)\b/i.test(text)
    && !/\b(?:not|no|without|less)\s+spic(?:y|iness)\b|\b(?:mild|allergic|allergy|how to|how do)\b/i.test(text);
}
export function spiceComfortCatalog(recipes = []) {
  const tags = recipe => (Array.isArray(recipe?.tags) ? recipe.tags : []).map(tag => String(tag).toLowerCase().trim());
  return recipes.filter(recipe => recipe?.id && recipe?.title && recipe?.ingredients?.length && recipe?.steps?.length
    && tags(recipe).includes('spicy')).sort((a,b) => Number(tags(b).some(t=>['comforting','comfort food','cozy'].includes(t))) - Number(tags(a).some(t=>['comforting','comfort food','cozy'].includes(t))));
}
export function spiceComfortLine(recipes = []) {
  if (!recipes.length) return 'You want something spicy and comforting. I couldn’t verify a matching published recipe just now. Would you prefer a spicy curry, soup, or stew?';
  const names = recipes.slice(0,3).map(recipe => recipe.title).join(', ');
  return `For a spicy, comforting meal, I found these published recipes tagged spicy: ${names}. Which sounds comforting to you?`;
}

/** Concrete picks for “what do you think I can eat?”, recommend one. */
export function mealIdeasLine(message = '') {
  if (spiceComfortCraving(message)) return spiceComfortLine();
  return 'I’d go with egg fried rice if you want something quick. If you want something cozy, try red lentil soup, or make black bean quesadillas if you’re craving something crispy.';
}

/**
 * Category shortlist lines, spoken and concrete.
 * @param {{ category?: string, countryName?: string, pick?: string, ideas?: string[] }} [options]
 */
export function categoryIdeasLine({ category = '', countryName = '', pick = '', ideas = [] } = {}) {
  const label = String(category || 'meal').toLowerCase();
  if (/soup/i.test(label) && /ital/i.test(String(countryName || ''))) {
    return 'I’d go with pasta e fagioli if you want something hearty. Minestrone is a good pick if you’re in the mood for a vegetable soup.';
  }
  if (pick && ideas.length >= 2) {
    return `I’d go with ${pick}. Also good: ${ideas.filter((name) => name !== pick).slice(0, 2).join(', ')}.`;
  }
  if (pick) return `I’d go with ${pick}.`;
  return `I can shortlist a few ${countryName ? `${countryName} ` : ''}${label} ideas. Want something quick, cozy, or from your pantry?`;
}

export const hungerBanterLine = 'I don’t get hungry, but I can help you find something to eat.';
export function isHungerBanter(message) {
  return /^(?:(?:hey|hi|hello|yo)[,\s]+)?(?:are you|r you|you) hungry[?!.\s]*$/i.test(stripChefAddress(message));
}

/** “Are you hungry?” / “are you there?”, chef-directed banter, not a dish title or meal search. */
export function isChefDirectedChat(text) {
  const asked = String(text || '').trim();
  if (!asked || asked.length > 160) return false;
  if (isMicCheck(asked)) return true;
  const t = asked
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!/^(?:hey|hi|hello|yo)?\s*(?:are|r|do|did|will|would|were) you\b/.test(t) && !/^(?:hey|hi|hello|yo)?\s*you (?:hungry|ok|okay|good|well|busy|there|ready)\b/.test(t)) {
    return false;
  }
  // “Can you make jollof” / “are you able to write a recipe” stay cooking requests.
  if (/\b(?:make|cook|bake|fry|grill|write|draft|find|search|recommend|suggest|show|give|help|walk|guide|recipe|dish|meal|dinner|lunch|breakfast)\b/.test(t)) {
    return false;
  }
  // “Do you have access to my pantry?” is an account/pantry question, not banter.
  if (/\b(?:pantry|fridge|freezer|kitchen|ingredients?|account|friends?|messages?|saved recipes?)\b/.test(t)) {
    return false;
  }
  return true;
}

export function isSocialConversation(text) {
  const asked = String(text || '').trim();
  if (!asked || asked.length > 160) return false;
  const bare = stripChefAddress(asked);
  if (isMicCheck(asked) || isMicCheck(bare) || isFakeHearDish(asked) || isFakeHearDish(bare)) return true;
  if (isCasualHello(asked) || isCasualHello(bare) || HOW_ARE_YOU.test(asked) || HOW_ARE_YOU.test(bare) || ACK.test(asked) || ACK.test(bare) || isChefDirectedChat(asked) || isChefDirectedChat(bare)) return true;
  if ((SMALL_TALK.test(asked) || SMALL_TALK.test(bare)) && !FOOD_WORD.test(asked) && !FOOD_WORD.test(bare)) return true;
  return false;
}

// “Walk me through the steps” / “where do I start” after a dish is in play, not a new search.
const WALK = /^(?:walk me through(?: the)?(?: steps?)?|walk through\b.*|guide me(?: through(?: (?:it|this|that|the steps?))?)?|start cooking(?: (?:it|this|that))?|let'?s cook(?: (?:it|this|that))?|cook (?:it|this|that)|show me (?:the )?steps|open (?:the )?steps|how do i (?:make|cook) (?:it|this|that)|take me through(?: it| this| that| the steps?)?|where (?:do|should) (?:i|we) start(?: (?:with|on|cooking))?(?: (?:it|this|that))?)\b/i;
export const isWalkThrough = (text) => WALK.test(String(text || '').trim());

const HELLO = [
  'Hey, Chloe here. Hungry, stuck, or just saying hi? Tell me a dish, what’s in the fridge, or “what should I cook?”',
  'Hi, I’m Chloe. Name a dish, list a few foods, or ask what to cook and we’ll go from there.',
  'Hello. What are you in the mood for, a dish, ingredients, or ideas for tonight?',
];

const ACK_LINE = [
  'Got it. Want another dish, a tweak, or shall we keep cooking?',
  'Alright. Name the next move, a recipe, what’s in the fridge, or “what should I cook?”',
  'Noted. Hungry for something else, or ready to dig into a dish?',
];

const HOWDY = [
  "Hey! I’m doing great, especially now that someone’s here to talk food. How’s your day going? Are we cooking something, looking for inspiration, or just chatting?",
  'Good, thanks for asking. Want ideas for tonight, help with a dish, or shall we just talk kitchen for a bit?',
  "I’m well, thanks. If you’re tired, we can keep it easy, or tell me what you’re craving and I’ll meet you there.",
];

const TIRED = [
  'Long day? Then we’re not spending two hours in the kitchen unless you want to. Want something comforting in about 20 minutes?',
  'Noted, low energy mode. Quick comfort food, or just chat until you’re ready?',
];

const PAUSE_LINE = 'Paused. Say “Chloe, continue” or “next step” when you’re ready.';
const CONTINUE_LINE = 'Continuing, I’m with you. Say the next step, or tell me what you need.';

const LISTENING = [
  'I’m listening, go ahead, the pans can wait.',
  'Listening. Say it like you would to a friend in the kitchen.',
  'Go on, I’m all ears. Mostly ears. A little bit hungry.',
];

const FOUND = [
  (n, asked) => `${n} ${plural(n, 'dish', 'dishes')} for “${asked}”. Want me to walk you through one?`,
  (n, asked) => `Good news: “${asked}” has ${n} ${plural(n, 'match', 'matches')}. Pick one and we can cook it together.`,
  (n, asked) => `Found ${n} for “${asked}”. Which one should we make?`,
  (n, asked) => `${n} ${plural(n, 'recipe', 'recipes')} fit “${asked}”. Tap one, or say “walk me through it.”`,
];

const NONE = [
  (asked) => `I don’t have “${asked}” written yet, here’s the closest I found. Want me to draft an AI-assisted version?`,
  (asked) => `No exact recipe called “${asked}” yet. Closest matches below, or I can write a draft if you want.`,
  (asked) => `“${asked}” isn’t on the shelf yet. Here is what is closest.`,
];

const REFUSED = [
  'I could not read that as food, and I have read some very creative menus. Try a dish, a country, an ingredient, or a time like “dinner in 20 minutes”.',
  'That one lost me. Give me a dish, an ingredient or how long you have, and I will do the rest.',
];

const SIGN_IN = [
  'I can find recipes for you right now. For a real back-and-forth, like “why is my rice mushy”, I need you signed in.',
  'Recipes I can do for anyone. Chatting about your actual pot needs a quick sign-in.',
];

const TROUBLE = [
  'My brain took a coffee break. Try that again in a moment, or tell me the dish and I will search.',
  'I dropped that one. Ask me again, and I will catch it this time.',
];

const SUGGEST = [
  (n, meal) => n > 0
    ? `Here are a few ${meal} ideas from the catalog to start with, tap one, or tell me a cuisine, time, or mood and I’ll narrow it.`
    : `I am still thinking about ${meal}. Try “Find me ${meal}”, or name an ingredient.`,
  (n, meal) => n > 0
    ? `Hungry? A short shortlist for ${meal}. Open one, or say “soup”, “something spicy”, or what’s in the fridge.`
    : `Nothing neat for ${meal} yet. Name a country or an ingredient and I will hunt.`,
  (n, meal) => n > 0
    ? `A focused set of ${meal} picks, not every recipe in the catalog. Which direction: quick, comfort, or a country?`
    : `I came up empty for ${meal}. Tell me what is in the fridge, or how much time you have.`,
];

const SERIOUS_LINE = 'That is a safety question, so I am staying serious: ';

// Breakfast / lunch / dinner for “what should I cook” when the cook did not name a meal.
export function mealForHour(hour = new Date().getHours()) {
  return hour >= 4 && hour < 11 ? 'breakfast' : hour >= 11 && hour < 14 ? 'lunch' : 'dinner';
}

// `kind` is one of found, none, refused, sign-in, trouble, listening, suggest, hello. Asking twice for the same words gives the same line.
export function chefLine(kind, { asked = '', total = 0, meal = '', spoken = false, cooking = false } = {}) {
  const seed = `${kind}|${asked}|${meal}`;
  if (kind === 'found') return pick(FOUND, seed)(total, asked);
  if (kind === 'none') return pick(NONE, seed)(asked);
  if (kind === 'refused') return pick(REFUSED, seed);
  if (kind === 'sign-in') return pick(SIGN_IN, seed);
  if (kind === 'trouble') return pick(TROUBLE, seed);
  if (kind === 'listening') return pick(LISTENING, seed);
  if (kind === 'suggest') return pick(SUGGEST, seed)(total, meal || 'right now');
  if (kind === 'hello') {
    if (isMicCheck(asked) || isMicCheck(stripChefAddress(asked))) return micCheckLine({ spoken, cooking });
    if (ACK.test(asked) || ACK.test(stripChefAddress(asked))) return pick(ACK_LINE, seed);
    if (SMALL_TALK.test(asked) || SMALL_TALK.test(stripChefAddress(asked))) return pick(TIRED, seed);
    if (HOW_ARE_YOU.test(asked) || HOW_ARE_YOU.test(stripChefAddress(asked))) return pick(HOWDY, seed);
    if (isHungerBanter(asked)) return hungerBanterLine;
    if (isChefDirectedChat(asked)) return 'Right here. Craving something specific, or want me to help you decide?';
    return pick(HELLO, seed);
  }
  if (kind === 'pause') return PAUSE_LINE;
  if (kind === 'continue') return CONTINUE_LINE;
  return GREETING;
}

/** One greeting. A real cook, pause, or reconnect line wins. Otherwise the same hello the typed chat uses. */
export function naturalGreeting(asked = '', { spoken = false, cooking = false, contextual = '' } = {}) {
  const context = String(contextual || '').trim();
  if (context) return context;
  return chefLine('hello', { asked, spoken, cooking });
}

// A safety question is never answered with a quip. The model is told the same thing; this is the line used without it.
export function seriousLine(asked) {
  return `${SERIOUS_LINE}${/fire/i.test(asked) ? 'turn off the heat, cover the pan with a lid, and never use water on a grease fire. If it is spreading, leave and call emergency services.' : 'if anyone is hurt or unwell, stop cooking and get help now. If food is raw, spoiled or smells off, do not eat it.'}`;
}
