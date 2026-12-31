// Choose actions that can run against this conversation. Approval stays with the
// specific draft that showed the cook what would change.
export function asksForChloeActions(text) {
  return /^(?:(?:hey[, ]+)?chloe[, ]+)?(?:what can you do(?: for me)?|(?:show|list) (?:me )?(?:your |my |the )?(?:actions|options)|how can you help(?: me)?)[?!.]*$/i.test(String(text || '').trim());
}

export function chloeActions({ groceryDraft = false, savedList = false, recipe = false, otherDraft = false, message = false, week = false, pantry = false } = {}) {
  if (groceryDraft) return [
    { label: 'Read ingredients', request: 'Read the list' },
    { label: 'Save this list', request: 'Yes, save it' },
    { label: 'Cancel this list', request: 'No' },
  ];
  if (message) return [
    { label: 'Read message', request: 'Read the message' },
    { label: 'Send reviewed message', request: 'Send this message' },
    { label: 'Cancel message', request: 'Cancel this message' },
  ];
  if (week) return [{ label: 'Apply week plan', request: 'Apply the plan' }, { label: 'Cancel plan', request: 'Cancel this plan' }];
  if (pantry) return [{ label: 'Save pantry update', request: 'Confirm pantry update' }, { label: 'Cancel update', request: 'Cancel pantry update' }];
  if (otherDraft) return [];
  return [
    ...(savedList ? [
      { label: 'Read saved list', request: 'Read the list' },
      { label: 'Compare grocery prices', request: 'Compare prices for my grocery list' },
      { label: 'Review Kroger options', request: 'Add these to my Kroger cart' },
    ] : []),
    ...(recipe ? [
      { label: 'Save missing ingredients', request: 'Save a grocery list for this recipe' },
      { label: 'Check recipe ingredients', request: 'What ingredients do I need?' },
    ] : []),
    { label: 'Find a recipe', request: 'Find me a recipe.' },
    { label: 'Find deals', request: 'Find grocery deals near me.' },
    { label: 'Cook with what I have', request: 'What can I cook with what I have?' },
    { label: 'Make a grocery list', request: 'Help me make a grocery list.' },
    { label: 'Plan dinners', request: 'Suggest new dinner ideas for my week.' },
    { label: 'Check my pantry', request: 'What do I have in my pantry?' },
    { label: 'Use food before it expires', request: 'What should I use first?' },
    { label: 'Record a recipe', request: 'Start recording my recipe video.' },
    { label: 'What I saved', request: 'What did you do for me?' },
    { label: 'Look at what I’m cooking', request: 'Can you look at this?' },
    { label: 'Show my week', request: 'Show my week.' },
    { label: 'Surprise me', request: 'Surprise me.' },
    { label: 'Write a recipe', request: 'Write me a recipe.' },
    { label: 'Friends are coming', request: 'Friends are coming over.' },
    { label: 'My saved recipes', request: 'My saved recipes.' },
    { label: 'Message someone', request: 'I want to send a Cuisine message.' },
    { label: 'Time dinner', request: 'Help me time dinner for several dishes.' },
  ];
}

const spokenNumbers = ['one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve'];
const shoppingAmount = /^(\d+(?:\s+\d+\/\d+|\/\d+|\.\d+)?|[½¼¾]|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|a dozen|an?)\s+(?:(g|kg|ml|l|oz|lb|lbs|cups?|cans?|packages?|bottles?|bags?|bunches?|cloves?|liters?|pounds?|ounces?)\s+(?:of\s+)?)?(.+)$/i;
export const groceryDictationPrompt = 'Which groceries should I save? You can say the items and amounts.';

export function dictatedGroceryItems(text, answering = false) {
  const match = String(text || '').trim().match(/^(?:please )?(?:make|start|create|save) (?:me )?(?:a |my |a new )?(?:grocery|shopping) list (?:with|containing|of) (.+?)[.!]?$/i);
  const body = match?.[1] || (answering ? String(text || '').trim().replace(/[.!]$/, '') : '');
  if (!body || /^(?:yes|no|okay|cancel|stop|never mind|what|why|which|when|do|can|could|should|please|i|we|how|hey|chloe|save|add|make|start|set|help|check|read|show|open|plan|tell|pick)\b/i.test(body)) return null;
  if (/\b(?:it|them|everything|whatever|allergic|allergy|no|not|don['’]t|skip|omit|avoid|deliver|pickup|what i need|missing|except|without|instead|checkout|order|for (?:the|my|this|that) recipe)\b/i.test(body)) return null;
  // Commas make item boundaries explicit. Keep product names such as mac and cheese intact.
  const segments = body.split(/\s*,\s*(?:and\s+)?/i);
  const parts = segments.flatMap(segment => /^(?:.*?\b)?(?:mac(?:aroni)? and cheese|half and half|bread and butter pickles|salt and vinegar chips)$/i.test(segment)
    ? [segment] : segment.split(/\s+and\s+/i));
  if (parts.length > 40) return null;
  const items = [];
  for (const part of parts) {
    const measured = part.trim().match(shoppingAmount);
    const name = (measured ? measured[3] : part).trim();
    if (!/^[\p{L}\d][\p{L}\d ’'%-]{0,100}$/u.test(name)) return null;
    // “a bag of rice” is one bag; “an onion” is one onion.
    const number = measured ? (/^an?$/i.test(measured[1]) ? 1 : spokenNumbers.indexOf(measured[1].toLowerCase()) + 1) : 0;
    const amount = measured ? [number || measured[1], measured[2]].filter(Boolean).join(' ') : '';
    items.push({ id: 'item-' + items.length, name, amount, done: false });
  }
  return items;
}

export function restoreDictatedList(value) {
  if (!value || typeof value !== 'object' || !/^chloe-list-[\w-]{1,100}$/.test(value.id)
    || typeof value.title !== 'string' || !value.title.trim() || value.title.length > 200
    || typeof value.savedAt !== 'string' || !Number.isFinite(Date.parse(value.savedAt))
    || !Array.isArray(value.items) || !value.items.length || value.items.length > 40) return null;
  if (!value.items.every(item => item && typeof item.id === 'string' && typeof item.name === 'string'
    && item.name.trim() && item.name.length <= 160 && typeof item.amount === 'string' && item.amount.length <= 100
    && item.done === false)) return null;
  return value;
}

export function asksForActionHistory(text) {
  return /^(?:(?:hey[, ]+)?chloe[, ]+)?(?:what (?:did|have) you (?:do|done|save|saved)(?: for me| so far)?|show (?:me )?(?:my |your )?(?:recent actions|action history))[?!.]*$/i.test(String(text || '').trim());
}

export function reviewedDraftCommand(text) {
  const words = String(text || '').trim().toLowerCase().replace(/[.!?]+$/, '').replace(/^please /, '');
  if (/^read (?:me )?(?:the|this|that) message$/.test(words)) return 'read-message';
  if (/^send (?:the|this|that) message$/.test(words)) return 'send-message';
  if (/^cancel (?:the|this|that) message$/.test(words)) return 'cancel-message';
  if (/^cancel (?:the |this |that )?(?:week )?plan$/.test(words)) return 'cancel-plan';
  if (/^cancel (?:the |this |that )?pantry update$/.test(words)) return 'cancel-pantry';
  return '';
}
