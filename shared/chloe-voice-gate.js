/**
 * Hands-free voice gate for Chloe (adapted from NYLAA listening policy).
 * Final ASR text ≠ a turn addressed to Chloe. Incomplete thoughts, background
 * audio, and food words inside unrelated sentences must not open recipes.
 */

import { isFakeHearDish, isMicCheck, stripChefAddress } from './chef-voice.js';

const KITCHEN = /\b(?:cook|cooking|recipe|recipes|make|making|bake|fry|boil|eat|eating|dinner|lunch|breakfast|brunch|supper|ingredient|ingredients|pantry|fridge|dish|dishes|meal|meals|food|hungry|chef|chloe|soup|stew|rice|corn|eru|jollof|fufu|taco|quesadilla|pasta|salad)\b/i;

const DIRECTED = /\b(?:chloe|chef|hey chloe|hi chloe|ok chloe|yo chloe)\b/i;

const UNFINISHED = /(?:\b(?:i mean|because|so|and then|and like|like|well|you know|wait|hold on|let me think)\b|\b(?:um+|uh+|erm+|hmm+)\b|[.…,]\s*)$/i;

const BACKGROUND = /\b(?:breaking news|stock market|bitcoin|crypto|election|president|nvidia|jensen huang|ceo|compromised|commercial break|subscribe|like and subscribe|weather forecast|traffic report)\b/i;

const FILLER_ONLY = /^(?:um+|uh+|erm+|hmm+|ah+|oh+|mhm+|mm+|yeah|yep|ok|okay|so|well|like)\s*$/i;

const EXPLICIT_LOOKUP = /\b(?:open (?:a |the )?recipe|show (?:me )?(?:a |the )?recipe|look up|find (?:me )?(?:a |the )?recipe|how (?:do|can|to) (?:i |you )?(?:make|cook|prepare)|walk me through|recipe for)\b/i;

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

/**
 * Whether a finalized mic transcript should become a Chloe turn at all.
 * Reject → stay silent and keep listening (NYLAA stay_silent equivalent).
 */
export function shouldAcceptVoiceTurn(text, { active = false, priorMode = '' } = {}) {
  const raw = String(text || '').trim();
  if (!raw) return { ok: false, reason: 'empty' };

  const bare = stripChefAddress(raw) || raw;
  const t = fold(bare);

  if (FILLER_ONLY.test(t) || wordCount(t) === 0) return { ok: false, reason: 'filler' };
  if (isMicCheck(raw) || isMicCheck(bare)) return { ok: true, reason: 'mic_check' };
  if (isFakeHearDish(raw) || isFakeHearDish(bare)) return { ok: true, reason: 'mic_check' };

  // Trailing unfinished thought — wait for more audio; do not reply yet.
  if (UNFINISHED.test(raw) || UNFINISHED.test(t)) return { ok: false, reason: 'unfinished', hold: true };

  // Background / news / TV — never interrupt, even mid-cook.
  if (BACKGROUND.test(t) && !EXPLICIT_LOOKUP.test(t) && !/\b(?:wait|pause|help|sauce|sticking|burning|fire|smoke)\b/i.test(t)) {
    return { ok: false, reason: 'background' };
  }

  // Single gibberish token that is not a known short ack during cook.
  if (wordCount(t) === 1 && !/^(?:yes|no|next|pause|continue|stop|hello|hi|hey)$/i.test(t) && !KITCHEN.test(t)) {
    return { ok: false, reason: 'too_thin' };
  }

  const addressed = DIRECTED.test(fold(raw));
  const directedAsk = /\b(?:i want|what (?:can|should|do you think)|can you|could you|help me|show me|open|make me|how (?:do|can|to)|remind|tell everyone|wait|repeat)\b/i.test(t);
  const followUp = active || ['ideas', 'surprise', 'ask', 'guide', 'recipe'].includes(String(priorMode || ''));

  // Ad copy / ambient chatter with food words (“chips and flavors…”) — not a Chloe turn.
  if (
    wordCount(t) >= 5
    && !EXPLICIT_LOOKUP.test(t)
    && !addressed
    && !directedAsk
    && (/\b(?:chips|flavors?|flavour|on sale|commercial|subscribe|for the whole family)\b/i.test(t) || (KITCHEN.test(t) && !followUp))
  ) {
    return { ok: false, reason: 'ambient_food_words' };
  }

  if (!addressed && !followUp && !KITCHEN.test(t) && !directedAsk && !/^(?:hello|hi|hey|how are you)\b/i.test(t) && wordCount(t) >= 4) {
    return { ok: false, reason: 'undirected' };
  }

  // Mid-conversation ambient without a directed ask still stays silent.
  if (followUp && wordCount(t) >= 6 && !addressed && !directedAsk && !EXPLICIT_LOOKUP.test(t) && !/\b(?:wait|pause|next|yes|no|repeat|sauce|sticking|burning)\b/i.test(t)) {
    if (/\b(?:chips|flavors?|on sale|whole family|breaking news)\b/i.test(t)) {
      return { ok: false, reason: 'ambient_during_session' };
    }
  }

  return { ok: true, reason: 'accept' };
}

/**
 * True only when we may dispatch a recipe lookup / card open.
 * A food word inside an unrelated sentence is never enough.
 */
export function canDispatchRecipeLookup(text, turn = {}) {
  if (turn?.kind !== 'recipe') return false;
  const dish = String(turn.dish || '').trim();
  if (!dish || dish.length < 2) return false;
  if (isMicCheck(dish) || isFakeHearDish(dish)) return false;

  const raw = String(text || turn.original || '').trim();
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
