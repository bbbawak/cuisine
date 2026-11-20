/**
 * Hands-free voice gate for Chloe (adapted from NYLAA listening policy).
 * Final ASR text ≠ a turn addressed to Chloe. Incomplete thoughts, background
 * audio, and food words inside unrelated sentences must not open recipes.
 */

import { isCasualHello, isChefNameOnly, isFakeHearDish, isMicCheck, stripChefAddress } from './chef-voice.js';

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

  // Trailing unfinished thought — wait for more audio; do not reply yet.
  if (UNFINISHED.test(raw) || UNFINISHED.test(t)) return { ok: false, reason: 'unfinished', hold: true };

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
  if (isMicCheck(dish) || isFakeHearDish(dish) || isChefNameOnly(dish) || isChefNameOnly(raw) || isCasualHello(raw)) return false;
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
    if (!rest || isLikelyTtsEcho(rest, said)) return '';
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
