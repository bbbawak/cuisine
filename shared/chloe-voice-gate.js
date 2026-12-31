import { dinnerDraftIntent, dinnerPreviewEdit } from './chloe-dinner-draft.js';
import { reviewedDraftCommand, asksForActionHistory, asksForChloeActions, dictatedGroceryItems, groceryDictationPrompt } from './chloe-actions.js';
import { pantryMealBrief } from './chloe-inventory.js';
import { stepReport } from './chloe-cook-progress.js';
import { steakSeasoningHelp } from './steak-coaching.js';
import { isProductionCookTurn, weatherZipFollowUp } from './chloe-production.js';
import { mealDecision, mealPlanningIntent, selectMealOption } from './chloe-meal-task.js';
/**
 * Hands-free voice gate for Chloe (adapted from NYLAA listening policy).
 * Final ASR text ≠ a turn addressed to Chloe. Incomplete thoughts, background
 * audio, and food words inside unrelated sentences must not open recipes.
 */

import { isCasualHello, isChefNameOnly, isFakeHearDish, isMicCheck, stripChefAddress } from './chef-voice.js';
import { phase2Ask } from './chloe-phase2.js';
import { phase3Ask } from './chloe-phase3.js';
import { phase4Ask } from './chloe-phase4.js';
import { anotherDishAsk } from './chloe-turn-repair.js';

import { cookReturnIntent, cookingMemoryIntent, suggestionPreference } from './chloe-return.js';
import { chloePhotoSubject } from './chloe-photo-intent.js';
import { declaredMeal, chloeRecipeRequest, drivingIntent, contextualGrocerySave, grocerySaveRequest, groceryReadbackIntent, pendingConfirmIntent, ingredientQuestion, namedGroceryRequest, namedIngredientRequest, retailerRequest } from './chloe-grocery-intent.js';
import { clarifiedStockItem, inventoryIntent, spokenPantryStatement, stockQuestion } from './chloe-inventory.js';
import { groceryPriceIntent, zipRememberIntent } from './grocery-prices.js';

const KITCHEN = /\b(?:cook|cooking|recipe|recipes|make|making|bake|fry|boil|eat|eating|dinner|lunch|breakfast|brunch|supper|ingredient|ingredients|pantry|fridge|dish|dishes|meal|meals|food|hungry|chef|chloe|soup|stew|rice|corn|eru|jollof|fufu|taco|quesadilla|pasta|salad)\b/i;

const DIRECTED = /\b(?:chloe|chef|hey chloe|hi chloe|ok chloe|yo chloe)\b/i;

const UNFINISHED = /(?:\b(?:i mean|because|so|and then|and like|like|well|you know|wait|hold on|let me think)\b|\b(?:um+|uh+|erm+|hmm+)\b|[.…,]\s*)$/i;

const BACKGROUND = /\b(?:breaking news|stock market|bitcoin|crypto|election|president|nvidia|jensen huang|ceo|compromised|commercial break|subscribe|like and subscribe|weather forecast|traffic report)\b/i;

const FILLER_ONLY = /^(?:um+|uh+|erm+|hmm+|ah+|oh+|mhm+|mm+|yeah|yep|ok|okay|so|well|like)\s*$/i;

const EXPLICIT_LOOKUP = /\b(?:open (?:a |the )?recipe|show (?:me )?(?:a |the )?recipe|look up|find (?:me )?(?:a |the )?recipe|how (?:do|can|to) (?:i |you )?(?:make|cook|prepare)|walk me through|recipe for)\b/i;

const DIRECTED_ASK = /\b(?:i want|what (?:can|should|do you think)|can you|could you|help me|show me|open|make me|how (?:do|can|to)|remind|tell everyone|wait|repeat|instead)\b/i;

const COOK_CONTROL = /\b(?:wait|stop|pause|hold on|next|continue|repeat|sauce|sticking|burning|fire|smoke)\b/i;

const SIDE_CONVERSATION = /\b(?:did you see|have you seen|tell (?:him|her|them|mom|dad)|pick up the kids|my boss|the game|last night|traffic|school run|call (?:him|her|them)|he said|she said|we should go|let'?s go|coming over)\b/i;

// Speech aimed at someone else in the room: "honey can you…", "mom, did you…", "grab the kids".
const OTHER_PERSON = /^(?:hey |oh |ok |okay )?(?:honey|hon|babe|baby|sweetie|sweetheart|darling|mom|mum|mommy|dad|daddy|kids|guys|bro|dude|grandma|grandpa)\b|\b(?:grab|get|pick up|drop off|take) the kids\b|\b(?:put on|turn (?:on|off|up|down)) the (?:tv|music|game)\b/i;

const SESSION_MODES = new Set(['ideas', 'surprise', 'ask', 'guide', 'recipe', 'mic_check', 'decide', 'clarify_hear_or_eat', 'serious']);

function fold(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Short first-person constraints and updates are common while planning dinner.
// Keep unrelated room conversation and playback on the existing rejection path.
function isMealConversationUpdate(text) {
  if (/^(?:surprise me|undo (?:that|it)|say that again|say it again)$/.test(text)) return true;
  if (/^(?:get (?:it|everything|the groceries) ready for (?:pickup|delivery)|do not buy |don't buy |don t buy |(?:they|the store) (?:are|is) out of )/.test(text)) return true;
  if (/^(?:something is burning|(?:my|the) .+ (?:is|looks|feels) (?:too |still )?(?:thick|thin|sticky|burnt|dry|raw|runny)|does (?:this|my|the) .+ look (?:right|ready|done))\b/.test(text)) return true;
  if (/^(?:i|we|my|our|it|two|one|four|everyone|\d+)\b/.test(text)) {
    return /\b(?:allerg(?:ic|y)|vegetarian|vegan|don[' ]t like|don t like|hate|loved|spicy|comforting|added too much|never (?:made|cooked)|done (?:chopping|mixing|cutting)|hosting|guests?|friends are coming|person is coming|wants to bring something|birthday|barbecue|minutes? before|(?:late|get) home|only me tonight|freezing tonight)\b/.test(text);
  }
  return false;
}

function wordCount(text) {
  return fold(text).split(/\s+/).filter(Boolean).length;
}

function isFollowUpSession({ active = false, priorMode = '' } = {}) {
  return Boolean(active) || SESSION_MODES.has(String(priorMode || ''));
}

function relatedToThread(text, { spoken = '', ideas = [] } = {}) {
  const t = fold(text);
  if (!t) return false;
  if (/\b(?:first|second|third|1st|2nd|3rd|that one|the other one|this one)\b/i.test(t)) return true;
  const hints = [];
  if (spoken) hints.push(fold(spoken));
  for (const idea of ideas || []) {
    const name = fold(idea);
    if (name) hints.push(name);
  }
  for (const hint of hints) {
    if (!hint) continue;
    // Shared content words with what she just said / offered (skip tiny glue words).
    const tw = t.split(/\s+/).filter((w) => w.length > 3);
    const hw = new Set(hint.split(/\s+/).filter((w) => w.length > 3));
    let hit = 0;
    for (const w of tw) if (hw.has(w)) hit += 1;
    if (hit >= 1 && (KITCHEN.test(t) || hit >= 2)) return true;
    if (hint.length >= 4 && t.includes(hint)) return true;
    // Distinctive shortlist token (“lentil” → Red Lentil Soup).
    for (const w of hint.split(/\s+/)) {
      if (w.length >= 5 && new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(t)) return true;
    }
  }
  return false;
}

/**
 * Whether speech is aimed at Chloe or continues the open cooking thread.
 * Room chatter aimed at someone else must stay silent.
 */
export function isDirectedOrRelated(text, ctx = {}) {
  const raw = String(text || '').trim();
  if (!raw) return { ok: false, reason: 'empty' };

  const bare = stripChefAddress(raw) || raw;
  const t = fold(bare);
  const addressed = DIRECTED.test(fold(raw));
  const directedAsk = DIRECTED_ASK.test(t);
  const followUp = isFollowUpSession(ctx);

  if (!t || FILLER_ONLY.test(t)) return { ok: false, reason: 'filler' };
  if (isLikelyTtsEcho(raw, ctx.spoken || '')) return { ok: false, reason: 'tts_echo' };
  if (BACKGROUND.test(t) && !EXPLICIT_LOOKUP.test(t) && !COOK_CONTROL.test(t) && !addressed) {
    return { ok: false, reason: 'background' };
  }
  if (SIDE_CONVERSATION.test(t) && !addressed && !directedAsk && !EXPLICIT_LOOKUP.test(t)) {
    return { ok: false, reason: 'side_conversation' };
  }
  if (OTHER_PERSON.test(t) && !addressed) return { ok: false, reason: 'side_conversation' };

  if (addressed || directedAsk || EXPLICIT_LOOKUP.test(t) || COOK_CONTROL.test(t)) {
    return { ok: true, reason: addressed ? 'addressed' : 'directed' };
  }
  if (isMicCheck(raw) || isMicCheck(bare) || isFakeHearDish(raw) || isFakeHearDish(bare)) {
    return { ok: true, reason: 'mic_check' };
  }
  // Bare hello / “hey Chloe” — not “hey mom” or other room greetings.
  if (/^(?:hello|hi|hey|how are you)(?:\s+(?:there|chloe|chef))?\s*$/i.test(t)) {
    return { ok: true, reason: 'greeting' };
  }
  if (/^(?:hey|hi|hello)\s+(?:chloe|chef)\b/i.test(t)) return { ok: true, reason: 'greeting' };

  if (followUp) {
    if (relatedToThread(t, ctx)) return { ok: true, reason: 'related_thread' };
    if (KITCHEN.test(t) && wordCount(t) <= 10) return { ok: true, reason: 'related_kitchen' };
    if (/^(?:yes|no|next|continue|stop|pause)$/i.test(t)) return { ok: true, reason: 'related_ack' };
  }

  if (!followUp && KITCHEN.test(t) && (directedAsk || wordCount(t) <= 6)) {
    return { ok: true, reason: 'kitchen_open' };
  }

  return { ok: false, reason: followUp ? 'undirected_during_session' : 'undirected' };
}

/**
 * Whether a finalized mic transcript should become a Chloe turn at all.
 * Reject → stay silent and keep listening (NYLAA stay_silent equivalent).
 */
/**
 * @param {string} text
 * @param {{ active?: boolean, priorMode?: string, spoken?: string, ideas?: string[] }} [context]
 */
export function shouldAcceptVoiceTurn(text, { active = false, priorMode = '', spoken = '', ideas = [] } = {}) {
  const raw = String(text || '').trim();
  if (!raw) return { ok: false, reason: 'empty' };

  const bare = stripChefAddress(raw) || raw;
  const t = fold(bare);

  if (FILLER_ONLY.test(t) || wordCount(t) === 0) {
    // During a cook, "okay" means they heard you. It is not leftover filler.
    if (active && /^(?:ok|okay)$/.test(t)) return { ok: true, reason: 'ack' };
    return { ok: false, reason: 'filler' };
  }
  if (isMicCheck(raw) || isMicCheck(bare)) return { ok: true, reason: 'mic_check' };
  // A bare "wait" during a cook is the whole turn: pause and keep the step.
  if (active && /^(?:wait|hold on|pause)(?: please)?$/.test(t)) return { ok: true, reason: 'pause' };
  if (isFakeHearDish(raw) || isFakeHearDish(bare)) return { ok: true, reason: 'mic_check' };

  // A fragment that only trails off stays held. A cook's sentence that merely ends on "so" or "wait" is still their turn.
  if (UNFINISHED.test(raw) || UNFINISHED.test(t)) {
    const cookSentence = active && wordCount(t) >= 5 && (KITCHEN.test(t) || isProductionCookTurn(raw) || /\b(?:is|are|was|were|have|has|need|ready|salt|steak|soup|onion|rice)\b/.test(t));
    if (!cookSentence) return { ok: false, reason: 'unfinished', hold: true };
  }

  // A cook asking Chloe about weather, safety, or a sized steak is not the TV.
  if (isProductionCookTurn(raw) && !/^(?:wait|stop|hold on)\b/.test(t)) return { ok: true, reason: 'production' };
  // Background / news / TV — never answer, even mid-cook.
  if (BACKGROUND.test(t) && !EXPLICIT_LOOKUP.test(t) && !COOK_CONTROL.test(t)) {
    return { ok: false, reason: 'background' };
  }

  // Single gibberish token that is not a known short ack during cook.
  if (wordCount(t) === 1 && !/^(?:yes|no|next|pause|continue|stop|hello|hi|hey)$/i.test(t) && !KITCHEN.test(t)) {
    return { ok: false, reason: 'too_thin' };
  }

  const addressed = DIRECTED.test(fold(raw));
  const directedAsk = DIRECTED_ASK.test(t);

  // Chloe is open because the cook opened her, so speech is for her unless it is clearly not:
  // talk aimed at someone else, the TV, or an advert. "I have chicken and tomatoes" and
  // "how long does it take" are answered, never dropped as "undirected".
  if (!addressed && !directedAsk && !EXPLICIT_LOOKUP.test(t)) {
    if (SIDE_CONVERSATION.test(t) || OTHER_PERSON.test(t)) return { ok: false, reason: 'side_conversation' };
  }
  if (OTHER_PERSON.test(t) && !addressed) return { ok: false, reason: 'side_conversation' };
  if (
    wordCount(t) >= 5
    && !EXPLICIT_LOOKUP.test(t)
    && !addressed
    && !directedAsk
    && /\b(?:chips|flavors?|flavour|on sale|commercial|subscribe|for the whole family)\b/i.test(t)
  ) {
    return { ok: false, reason: 'ambient_food_words' };
  }
  if (isLikelyTtsEcho(raw, spoken)) return { ok: false, reason: 'tts_echo' };

  const followUp = isFollowUpSession({ active, priorMode });
  return { ok: true, reason: addressed ? 'addressed' : directedAsk ? 'directed' : followUp ? 'related_thread' : 'accept', ideas: ideas.length || undefined };
}

/**
 * True only when we may dispatch a recipe lookup / card open.
 * A food word inside an unrelated sentence is never enough.
 */
export function canDispatchRecipeLookup(text, turn = {}) {
  if (turn?.kind !== 'recipe') return false;
  const dish = String(turn.dish || '').trim();
  const raw = String(text || turn.original || '').trim();
  if (!dish || dish.length < 2) return false;
  if (/^chatgpt$/.test(fold(dish)) || /^chatgpt$/.test(fold(raw))) return false;
  if (isMicCheck(dish) || isFakeHearDish(dish) || isChefNameOnly(dish) || isChefNameOnly(raw) || isCasualHello(fold(raw)) || isCasualHello(dish)) return false;
  const t = fold(stripChefAddress(raw) || raw);

  // Ordinal after a shortlist is a lookup of an established dish.
  if (Array.isArray(turn.ideas) && turn.ideas.length && /\b(?:first|second|third|1st|2nd|3rd)\b/i.test(t)) {
    return true;
  }

  if (EXPLICIT_LOOKUP.test(t) || EXPLICIT_LOOKUP.test(fold(raw))) return true;

  // Short bare dish name after they already picked / cooking: ok.
  if (wordCount(dish) <= 4 && wordCount(t) <= 6 && !BACKGROUND.test(t)) {
    // “Eru” / “Mexican street corn” as the whole turn
    if (fold(dish) === t || new RegExp(`\\b${fold(dish).replace(/\s+/g, '\\s+')}\\b`).test(t)) {
      // Still require food context or short name — reject news sentences containing a food token.
      if (BACKGROUND.test(t)) return false;
      if (wordCount(t) <= 4) return true;
      if (/\b(?:make|cook|recipe|open|show|eat|want)\b/i.test(t)) return true;
    }
  }

  return false;
}

/** Merge consecutive short finals while the user is still talking. */
export function mergeVoiceFragments(previous, next) {
  const a = String(previous || '').trim();
  const b = String(next || '').trim();
  if (!a) return b;
  if (!b) return a;
  if (a.toLowerCase().includes(b.toLowerCase())) return a;
  if (b.toLowerCase().includes(a.toLowerCase())) return b;
  return `${a} ${b}`.replace(/\s+/g, ' ').trim();
}

/**
 * True when the mic likely heard Chloe's own TTS (speaker bleed), not the cook.
 * Used so barge-in does not cut her for her own echo.
 */
export function isLikelyTtsEcho(heard, spoken) {
  const a = fold(heard);
  const b = fold(spoken);
  if (!a || !b || a.length < 4) return false;
  if (b.includes(a) && a.length >= 6) return true;
  if (a.includes(b) && b.length >= 12) return true;
  const aw = a.split(/\s+/).filter(Boolean);
  const bw = new Set(b.split(/\s+/).filter(Boolean));
  if (!aw.length) return false;
  let hit = 0;
  for (const w of aw) {
    if (w.length > 2 && bw.has(w)) hit += 1;
  }
  return hit >= Math.max(2, Math.ceil(aw.length * 0.65));
}

/**
 * Remove Chloe's own playback from a mic transcript.
 * Speaker bleed often prepends her last line to the cook's real ask —
 * that glued text must never become a "You" turn.
 */
export function stripTtsEcho(heard, spoken) {
  const raw = String(heard || '').trim();
  const said = String(spoken || '').trim();
  if (!raw) return '';
  if (!said) return raw;

  // Always tokenize via fold so "signed-in" and punctuation stay aligned with lead counts.
  const aw = fold(raw).split(/\s+/).filter(Boolean);
  const bw = fold(said).split(/\s+/).filter(Boolean);
  if (!aw.length) return '';

  // Shared leading words (exact ASR of her opener), or her full line glued before the cook.
  let lead = 0;
  while (lead < aw.length && lead < bw.length && aw[lead] === bw[lead]) lead += 1;
  // Mic often captures her entire previous reply, then the cook — peel the whole spoken line.
  if (lead < bw.length && aw.length > bw.length) {
    const spokenFold = bw.join(' ');
    const heardFold = aw.join(' ');
    if (heardFold.startsWith(spokenFold)) lead = bw.length;
  }

  // Or a long prefix of the heard text that appears anywhere in what she said.
  if (lead < 3) {
    const spokenFold = bw.join(' ');
    for (let len = Math.min(aw.length, bw.length, 16); len >= 4; len -= 1) {
      const prefix = aw.slice(0, len).join(' ');
      if (spokenFold.includes(prefix)) {
        lead = len;
        break;
      }
    }
  }

  if (lead >= 3) {
    const rest = aw.slice(lead).join(' ').trim();
    if (!rest) return '';
    // A short correction after her line shares words like "not" and "Walmart".
    // That overlap is the cook cutting in, not another copy of her sentence.
    if (/^(?:wait|stop|pause|hold on|no|nope|not|actually|instead)\b/.test(rest)) return rest;
    if (isLikelyTtsEcho(rest, said)) return '';
    return rest;
  }

  // Pure echo of her playback with no leftover cook speech.
  if (isLikelyTtsEcho(raw, said)) return '';

  // High overall overlap with her line and little leftover kitchen ask → drop.
  const saidSet = new Set(bw.filter((w) => w.length > 2));
  let hit = 0;
  for (const w of aw) if (w.length > 2 && saidSet.has(w)) hit += 1;
  if (aw.length >= 5 && hit / Math.max(1, aw.filter((w) => w.length > 2).length) >= 0.7) return '';

  return raw;
}

/**
 * Whether live mic text while Chloe is speaking should cut her off and listen.
 * Only when the cook is talking to her or continuing the open thread —
 * room chatter that is not for her must not cut her or get an answer.
 */
export function shouldBargeInOnSpeech(heard, spoken = '', ctx = {}) {
  const raw = String(heard || '').trim();
  if (!raw) return false;

  const context = {
    active: Boolean(ctx.active),
    priorMode: ctx.priorMode || '',
    spoken: spoken || ctx.spoken || '',
    ideas: Array.isArray(ctx.ideas) ? ctx.ideas : [],
  };

  // Hard cook-control cut-ins even mid-sentence.
  const t = fold(stripChefAddress(raw) || raw);
  if (/^(?:wait|stop|pause|hold on)\b/i.test(t)) return true;

  const relating = isDirectedOrRelated(raw, context);
  return Boolean(relating.ok);
}

/** Admit a directed turn in Chloe's immersive voice session. Audio rejected here stays out of chat history. */
export function isChloeBackchannel(message, spoken, hasPendingAction = false) {
  if (hasPendingAction) return false;
  const words = fold(message);
  if (/^(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/.test(words)) {
    return !/\b(?:what|which) (?:day|night|date)\b|\bwhen (?:should|would|do)\b/i.test(spoken);
  }
  if (!/^(?:ok|okay|yes|yeah|yep|no|nope|mhm|mm hmm)$/.test(words)) return false;
  // Acknowledgment is not a choice of dish, ingredients, or sweet versus savory.
  return !/\?\s*$/.test(spoken) || /\b(?:which|what kind|what ingredients|what do you have|which one|sweet or savory)\b|\bor\b/i.test(spoken);
}

export function admitChloeAudio(text, {
  active = false,
  spoken = '',
  playbackRecent = true,
  awaitingZip = false,
  awaitingZipRemember = false,
  preferredZip = '',
  sessionZip = '',
  hasPendingConfirm = false,
  hasPendingGrocery = false,
  mealTask = null,
} = {}) {
  const raw = String(text || '').trim();
  const words = fold(raw);
  if (!words && active && raw.split(/\s+/).length <= 3 && /\p{Script=Cyrillic}/u.test(raw) && phase2Ask(raw)) return true;
  if (!words) return false;
  if (/\bcook may say these\b/.test(words)) return false;
  const called = /^(?:hey |hi |okay |ok |yo )?(?:chloe|cuisine)(?:\b|$)/i.test(words);
  const addressed = called ? words.replace(/^(?:hey |hi |okay |ok |yo )?(?:chloe|cuisine)\s*/i, '') : words;
  if (called) return !playbackRecent || !isLikelyTtsEcho(raw, spoken);
  const bare = addressed.replace(/^(?:(?:um+|uh+|erm+|well|okay|ok|yeah|yep) )+/, '');
  if (isProductionCookTurn(raw) && !isLikelyTtsEcho(raw, playbackRecent ? spoken : '')) return true;
  if (OTHER_PERSON.test(bare) || BACKGROUND.test(bare)) return false;
  const echo = playbackRecent ? spoken : '';
  if (active && (reviewedDraftCommand(raw) || asksForChloeActions(raw) || asksForActionHistory(raw) || dictatedGroceryItems(raw, spoken === groceryDictationPrompt)) && !isLikelyTtsEcho(raw, echo)) return true;
  const playback = fold(echo);
  if (playback && (bare === playback || (wordCount(bare) >= 7 && playback.includes(bare)))) return false;
  if (active && pantryMealBrief(raw) && !isLikelyTtsEcho(raw, echo)) return true;
  if (active && !SIDE_CONVERSATION.test(bare) && stepReport(raw, spoken) && !isLikelyTtsEcho(raw, echo)) return true;
  const awaitingAnswer = active && /\?\s*$/.test(spoken);
  if (active && weatherZipFollowUp(bare, spoken)) return true;
  if (hasPendingConfirm && pendingConfirmIntent(raw)) return true;
  if ((hasPendingGrocery && (groceryReadbackIntent(raw) || contextualGrocerySave(raw))) || drivingIntent(raw)) return true;
  if (active && steakSeasoningHelp(raw, spoken) && !isLikelyTtsEcho(raw, echo)) return true;
  if (mealDecision(raw, mealTask) || mealPlanningIntent(raw) || selectMealOption(raw, mealTask)) return true;
  if (FILLER_ONLY.test(words)) return awaitingAnswer && /^(?:yeah|yep|okay|ok)$/.test(words);
  const count = wordCount(bare);
  const dialogue = (words.match(/\b(?:yeah|okay|you know|i mean|like|that s right|mhm|mm hmm)\b/g) || []).length;
  const direct = /^(?:(?:please|also|and|so) )*(?:can you|could you|would you|help me|show me|tell me|how |what |which |where |when |why |should i|do i|is it|can i|make |plan |add |save |check |set |start |text |message |tell |find )/i.test(bare.replace(/^(?:thank you|thanks)(?: so much| very much| a lot)? (?:chloe )?/, ''));
  const cooking = KITCHEN.test(bare) || /\b(?:brine|brining|smok(?:e|ing)|gravy|stuffing|chicken|butter|cream(?:er)?|coffee|sugar|caffeine|donuts?|ounces?|tablespoons?|teaspoons?|Thanksgiving|stock|broth|heat|temp(?:erature)?|onions?|crispy|simmer\w*|bubbl\w*|marinad\w*|roast\w*|grocer(?:y|ies)|zip|prices?)\b/i.test(bare);
  if (count >= 32 && dialogue >= 3) {
    // Admit an explicit kitchen question during a conversation even when the
    // cook restarts the sentence. Keep filtering room chatter and playback.
    return active && direct && cooking && !SIDE_CONVERSATION.test(bare) && !isLikelyTtsEcho(raw, echo);
  }
  if (/^(?:wait|stop|pause|hold on|repeat|next|continue)(?: |$)/i.test(bare) && count <= 16) return true;
  if (/^(?:let me |i(?:'ll| will) )?type instead$/.test(bare)) return true;
  if (playbackRecent && spoken) {
    const peeled = stripTtsEcho(raw, spoken);
    if (peeled && peeled !== fold(raw) && active && (phase2Ask(peeled) || anotherDishAsk(peeled)) && !isLikelyTtsEcho(peeled, echo)) return true;
  }
  if (active && (phase2Ask(raw) || phase3Ask(raw) || phase4Ask(raw) || anotherDishAsk(raw)) && !isLikelyTtsEcho(raw, echo)) return true;
  if (isMicCheck(raw) || isCasualHello(words)) return count <= 12;
  if (groceryPriceIntent(raw, { awaitingZip, preferredZip, sessionZip })
    || zipRememberIntent(raw, { awaitingRemember: awaitingZipRemember })) {
    return !isLikelyTtsEcho(raw, echo);
  }
  if (active && spokenPantryStatement(raw, {
    inKitchenConversation: /\b(?:ingredients|pantry|fridge|what (?:you|do you) have)\b/i.test(spoken),
  }) && !isLikelyTtsEcho(raw, echo)) return true;
  if (active && count <= 24 && (dinnerDraftIntent(raw) || dinnerPreviewEdit(raw) || chloePhotoSubject(raw) || ingredientQuestion(raw) || declaredMeal(raw) || chloeRecipeRequest(raw) || namedGroceryRequest(raw) || namedIngredientRequest(raw) || retailerRequest(raw) || groceryFollowUp(raw)?.kind === 'save' || cookReturnIntent(raw) || cookingMemoryIntent(raw) || suggestionPreference(raw) || inventoryIntent(raw) || stockQuestion(raw) || chloePantryStatement(raw) || isUseFirstAsk(raw) || /^confirm (?:the |my )?pantry update$/.test(bare))) {
    return !isLikelyTtsEcho(raw, echo);
  }
  if (active && count <= 30 && !SIDE_CONVERSATION.test(bare) && isMealConversationUpdate(bare) && !isLikelyTtsEcho(raw, echo)) return true;
  if (awaitingAnswer && !SIDE_CONVERSATION.test(bare)) {
    if (clarifiedStockItem(raw, spoken) && !isLikelyTtsEcho(raw, echo)) return true;
    if (!isLikelyTtsEcho(raw, echo)) {
      if (/\b(?:how long|how much time)\b/i.test(spoken) && /^(?:about |maybe |just )?(?:(?:a few|half an|an?|\d+|one|two|three|five|ten|fifteen|twenty|thirty|forty|forty five) )?(?:minutes?|mins?|hours?)(?: or so)?$/.test(bare)) return true;
      if (/\b(?:fresh|frozen)\b/i.test(spoken) && /^(?:it s |they re |i have )?(?:fresh|frozen)(?: ones?| already)?$/.test(bare)) return true;
      if (count <= 14 && /^i (?:said|meant)\b/.test(bare) && !/^(?:i said|i meant)$/.test(bare)) return true;
    }
    if (/\bhow many (?:people|servings|portions|guests)\b/i.test(spoken) && groceryFollowUp(bare)?.kind === 'servings') return true;
    if (count <= 12 && /^i (?:did|didn t|have|still have|m out of|am out of)\b/.test(bare) && !isLikelyTtsEcho(raw, echo)) return true;
  }
  if (direct) return count <= 48 || (cooking && dialogue < 2);
  if (active && dialogue <= 1) {
    const followUp = /^(?:(?:yes|no|sure|sounds good|go ahead|the (?:first|second|third|other) one|that one|same as before|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|(?:just|only|for) (?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\d+)\b|(?:no|without|less|more) |(?:actually|instead|make it|swap|keep|skip|use|leave|medium|low|high) |(?:on|for|not) (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|(?:and |but )?(?:if |what about |how much |how long )|it(?:'s| is| looks| feels| smells)\b|i (?:only have|don't have|already|forgot|changed|prefer|can't)\b)/i;
    if (/^(?:instacart|walmart|kroger|aldi|publix|door ?dash|uber eats|medium|low|high|a little smaller|a bit bigger)$/.test(bare)) return true;
    if (followUp.test(bare) && count <= 30 && !SIDE_CONVERSATION.test(bare)) return true;
  }
  if (isLikelyTtsEcho(raw, echo)) return false;
  if (cooking && /\?\s*$/.test(raw) && dialogue <= 1) return true;
  if (active && count <= 16 && (cooking || relatedToThread(bare, { spoken, ideas: [] }))) return true;
  if (cooking && /^(?:i (?:have|want|need|am making|m making)|we (?:have|need|are making)) /i.test(bare) && dialogue < 2 && count <= 25) return true;
  return count <= 5 && cooking && !/\b(?:is|are|was|were|like|really|brands?)\b/i.test(bare);
}

/** Recognize explicit grocery approval and serving corrections for an existing preview. */
export function groceryFollowUp(text, currentServings) {
  if (grocerySaveRequest(text)) return { kind: 'save' };
  const value = fold(stripChefAddress(text) || text);
  const request = value.replace(/^(?:(?:can|could|would|will) you |(?:yes |yeah )|please )+/, '').replace(/ please$/, '');
  if (/^(?:make|build|create|save) (?:me )?(?:a|the|my|our) (?:grocery|shopping) list(?: for (?:me|us|this|that|it|this recipe|that recipe))?$/.test(request) ||
      /^(?:add|put) (?:what i need|everything i need|the ingredients|the groceries) (?:in|to|on|into) (?:my|our|the) (?:grocery|shopping) lists?$/.test(request)) return { kind: 'save' };
  if (/^(?:save|add|put) (?:(?:this|that|the|my) (?:(?:grocery|shopping) )?list|(?:these|those|the) ingredients)(?: for (?:me|us))?(?: (?:in|to|on|into) (?:my|our|the) (?:grocery|shopping) lists?)?(?: for (?:me|us))?$/.test(request)) return { kind: 'save' };
  if (/^(?:save|add|put) (?:it|them)(?: for (?:me|us))? (?:in|to|on|into) (?:my|our|the) (?:grocery|shopping) lists?$/.test(request)) return { kind: 'save' };
  if (/^(?:please )?(?:make|create) (?:me )?(?:a|the) (?:grocery |shopping )?list and save it(?: please)?$/.test(value)) return { kind: 'save' };
  if (/^(?:yes )?(?:please )?(?:add|save) (?:what (?:i m|i am|we re|we are) missing|(?:the )?missing (?:items|ingredients)|(?:the|this|that) (?:grocery )?list|(?:them|it) to (?:my|the) (?:grocery |shopping )?list)(?: please)?$/.test(value)) {
    return { kind: 'save' };
  }
  if (currentServings === 1 && /^(?:actually )?(?:make|cook) enough for tomorrow(?: too| as well)?$/.test(value)) {
    return { kind: 'servings', servings: 2 };
  }
  const skip = value.match(/^(?:actually )?(?:i already have|we already have|leave out|skip) (?:the )?(.{2,80})$/);
  if (skip) return { kind: 'exclude', ingredient: skip[1] };
  const match = value.match(/^(?:actually )?(?:(?:make it|change it to|just|only) )?(?:for )?(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\d{1,2})(?: (?:people|servings))?$/);
  if (!match) return null;
  const words = ['one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve'];
  const servings = Number(match[1]) || words.indexOf(match[1]) + 1;
  return servings >= 1 && servings <= 24 ? { kind: 'servings', servings } : null;
}

/** Recognize pantry updates in a conversation without treating pantry facts as writes. */
export function chloePantryStatement(message) {
  const text = String(message || '').trim().replace(/^(?:hey[ ,]+)?chloe[ ,]+/i, '');
  if (phase4Ask(text)?.task === 'groceries') return ''; // visual deictic request; do not parse 'these groceries' as a stock amount
  const add = text.match(/^(?:please )?add (.+?) to (?:my |the )?(?:pantry|my kitchen)[.!]?$/i);
  if (add) return `I bought ${add[1]}`;
  if (/^(?:i|we) (?:bought|used|discarded|threw away|actually have|only have)\b/i.test(text)) return text;
  if (/^move .+ to (?:the )?(?:fridge|freezer|pantry)[.!]?$/i.test(text)) return text;
  return '';
}

export const isUseFirstAsk = message => /^(?:what should i use first|help me use up food|what can i cook before it expires)[.!?]?$/i.test(String(message).trim());
