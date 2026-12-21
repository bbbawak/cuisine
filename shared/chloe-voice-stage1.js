import { isHungerBanter } from './chef-voice.js';
import { creoleSwitchAsk, holdCookingAsk, lastTuesdayAsk, limitFollowUp, shortlistCorrectionAsk } from './chloe-repairs.js';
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
import { readLifeCare } from './chloe-care.js';
import { conciergeAsk } from './chloe-concierge.js';
import { topicAside } from './chloe-production.js';
import { anotherDishAsk, cookTimeAsk, cuisineMealAsk, cuisinePopularAsk, deniedKitchenScene, dietShiftAsk, heardDishAsk, isBareStop, showDishAsk, storeFindAsk, weatherMealAsk } from './chloe-turn-repair.js';

export { pendingConfirmIntent } from './chloe-grocery-intent.js';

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
  if (readLifeCare(text) || conciergeAsk(text)) return true;
  if (namedIngredientRequest(text) || namedGroceryRequest(text) || chloeRecipeRequest(text)) return true;
  if (inventoryIntent(text) || chloePantryStatement(text) || isUseFirstAsk(text)) return true;
  if (groceryFollowUp(text)?.kind === 'save') return true;
  if (topicAside(text) || weatherMealAsk(text) || cuisinePopularAsk(text) || cuisineMealAsk(text) || cookTimeAsk(text) || heardDishAsk(text) || dietShiftAsk(text) || storeFindAsk(text) || anotherDishAsk(text, previous) || showDishAsk(text, previous)) return true;
  if (isBareStop(text)) return true;
  if (creoleSwitchAsk(text) || holdCookingAsk(text) || lastTuesdayAsk(text) || limitFollowUp(text, previous) || shortlistCorrectionAsk(text)) {
    return true;
  }
  const turn = interpretChefChatTurn(text, { previous: previous || null });
  if (['recipe', 'pantry', 'pantry_check', 'draft'].includes(turn.kind)) return true;
  if (turn.packTool) return true;
  if (turn.kind === 'decide' && (turn.mode === 'surprise' || turn.mode === 'ask' || turn.mode === 'ideas')) return true;
  return false;
}

/**
 * One route for a spoken turn. Local greetings never search.
 * Agent turns use Cuisine tools. Live turns stay on the open voice session.
 */
export function voiceTurnRoute(message, { previous = null } = {}) {
  const text = String(message || '').trim();
  if (!text) return { route: 'ignore', kind: '' };
  if (deniedKitchenScene(text)) return { route: 'local', kind: 'no-scene' };
  if (isHungerBanter(text)) return { route: 'local', kind: 'hunger-banter' };
  if (isBareStop(text) || weatherMealAsk(text) || cuisinePopularAsk(text) || cuisineMealAsk(text) || cookTimeAsk(text) || heardDishAsk(text) || dietShiftAsk(text) || topicAside(text) || storeFindAsk(text) || anotherDishAsk(text, previous) || showDishAsk(text, previous)) {
    return { route: 'agent', kind: 'repair' };
  }
  if (creoleSwitchAsk(text) || holdCookingAsk(text) || lastTuesdayAsk(text) || limitFollowUp(text, previous) || shortlistCorrectionAsk(text)) {
    return { route: 'agent', kind: 'repair' };
  }
  const turn = interpretChefChatTurn(text, { previous: previous || null });
  if (turn.packTool) return { route: 'agent', kind: 'pack' };
  // Named foods and a serving count need a published card, not only the spoken line.
  if (turn.phase2 === '039') return { route: 'agent', kind: 'decide' };
  if (turn.phase1 === '01-wait') return { route: 'local', kind: 'quiet-wait' };
  if ((turn.phase1 || turn.phase2 || turn.pack) && turn.line) return { route: 'local', kind: 'general' };
  if (turn.kind === 'pause' || turn.kind === 'continue') return { route: 'local', kind: turn.kind };
  if (turn.kind === 'chat' && (turn.mode === 'mic_check' || turn.mode === 'general' || turn.mode === 'technique' || String(turn.reason || '').includes('Casual conversation'))) {
    return { route: 'local', kind: turn.mode === 'mic_check' ? 'mic_check' : (turn.mode === 'general' || turn.mode === 'technique' ? turn.mode : 'greeting') };
  }
  if (needsTrustedStage1Lookup(text, { previous })) return { route: 'agent', kind: turn.kind || '' };
  return { route: 'live', kind: turn.kind || '' };
}
