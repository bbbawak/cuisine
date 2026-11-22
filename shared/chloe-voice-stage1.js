/**
 * Hands-free Stage 1 routing helpers.
 * Mic and typed chat must share the same trusted actions — never invent prices,
 * recipe quantities, pantry stock, or claim a save without a real system result.
 */

import { interpretChefChatTurn } from './chef-turn.js';
import { chloeRecipeRequest, namedGroceryRequest, namedIngredientRequest } from './chloe-grocery-intent.js';
import { groceryPriceIntent, zipRememberIntent } from './grocery-prices.js';
import { inventoryIntent } from './chloe-inventory.js';
import { groceryFollowUp, chloePantryStatement, isUseFirstAsk } from './chloe-voice-gate.js';

/** Spoken yes/no while a confirm card is waiting (grocery list or recipe save). */
export function pendingConfirmIntent(message) {
  const text = String(message || '').trim().replace(/^(?:hey[, ]+)?chloe[, ]+/i, '');
  if (/^(?:yes|yeah|yep|yup|sure|ok|okay|please|go ahead|do it)\b/i.test(text) && text.length <= 24) return 'yes';
  if (/^(?:no|nope|nah|not now|cancel|don'?t|do not)\b/i.test(text) && text.length <= 24) return 'no';
  return '';
}

/** Price / ZIP talk that must stay on the honest grocery path. */
export function groceryPriceVoiceIntent(message, { awaitingZip = false, awaitingRemember = false, preferredZip = '', sessionZip = '' } = {}) {
  return zipRememberIntent(message, { awaitingRemember })
    || groceryPriceIntent(message, { awaitingZip, preferredZip, sessionZip });
}

/**
 * Turns that need Cuisine tools / published cards — not freeform realtime invention.
 * Conversation, mic checks, and active cook coaching stay on the live voice path.
 */
export function needsTrustedStage1Lookup(message, { previous = null } = {}) {
  const text = String(message || '').trim();
  if (!text) return false;
  if (namedIngredientRequest(text) || namedGroceryRequest(text) || chloeRecipeRequest(text)) return true;
  if (inventoryIntent(text) || chloePantryStatement(text) || isUseFirstAsk(text)) return true;
  if (groceryFollowUp(text)?.kind === 'save') return true;
  const turn = interpretChefChatTurn(text, { previous: previous || null });
  if (['recipe', 'pantry', 'pantry_check', 'draft'].includes(turn.kind)) return true;
  if (turn.kind === 'decide' && (turn.mode === 'surprise' || turn.mode === 'ask' || turn.mode === 'ideas')) return true;
  return false;
}
