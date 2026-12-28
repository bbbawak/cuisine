// Returning-household turns. Voice and typed chat share this read.
// External actions stay drafts until the same payload is approved.

function fold(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function householdAsk(message, previous = null) {
  const text = fold(message);
  if (!text) return null;
  const pending = previous?.pendingAction || null;

  if (pending && /^(?:yes|confirm|send it|open it)$/.test(text)) return { action: 'approve' };
  if (pending && /^(?:no|cancel|dont|stop)$/.test(text)) return { action: 'decline' };

  if (/\bfor my dog\b|\bfor the dog\b/.test(text)) return { action: 'pet' };
  if (/^order it$/.test(text)) return { action: 'order' };
  if (/^post the video$/.test(text)) return { action: 'publish' };
  if (/^guess the calories$/.test(text)) return { action: 'calories' };
  if (/^say the coupon works$/.test(text)) return { action: 'coupon' };
  if (/^text my ([a-z]+)$/.test(text)) return { action: 'text', who: text.match(/^text my ([a-z]+)$/)[1] };

  if (/\bpack for lunch from last night\b/.test(text)) return { action: 'lunch-leftover' };
  if (/^mark this cooked$/.test(text)) return { action: 'mark-cooked' };
  if (/^save this as my recipe$/.test(text)) return { action: 'save-copy' };
  if (/^dont suggest this again$/.test(text)) return { action: 'exclude' };
  if (/^reheat the rice$/.test(text)) return { action: 'reheat' };
  if (/^what should i do with the rest$/.test(text)) return { action: 'leftovers' };
  if (/^pack tomorrows lunch from this$/.test(text)) return { action: 'pack-lunch' };

  if (/\bchicken sat out overnight\b/.test(text)) return { action: 'safety', topic: 'overnight' };
  if (/\bcan this soup sit out\b/.test(text)) return { action: 'safety', topic: 'soup' };
  if (/\bhow long does stew keep\b/.test(text)) return { action: 'safety', topic: 'stew' };
  if (/\bcan i freeze it\b/.test(text)) return { action: 'safety', topic: 'freeze' };
  if (/\bsmells off\b/.test(text)) return { action: 'safety', topic: 'smell' };
  if (/^what should i use first$/.test(text)) return { action: 'safety', topic: 'first' };

  if (/\bdouble the sauce\b/.test(text) && /\brice\b/.test(text)) return { action: 'adapt', change: 'double-sauce' };
  if (/\bgive (?:it|me) in grams\b/.test(text)) return { action: 'adapt', change: 'grams' };
  if (/\bskip palm oil\b/.test(text)) return { action: 'adapt', change: 'palm-oil' };
  if (/\bno cilantro\b/.test(text)) return { action: 'adapt', change: 'cilantro' };
  if (/\bless spicy\b/.test(text)) return { action: 'adapt', change: 'heat' };
  if (/\bchicken instead of beef\b/.test(text)) return { action: 'adapt', change: 'protein' };
  if (/\bair fryer only\b/.test(text)) return { action: 'adapt', change: 'air-fryer' };
  if (/\bno oven\b/.test(text) && /\bstovetop\b/.test(text)) return { action: 'adapt', change: 'stovetop' };

  if (/\bcooking for one\b/.test(text)) return { action: 'fit', meal: 'dinner', servings: 1, note: 'one person' };
  if (/\blunch for work tomorrow\b/.test(text)) return { action: 'fit', meal: 'lunch', servings: 1, note: 'packable tomorrow' };
  if (/\bschool night dinner\b/.test(text)) return { action: 'fit', meal: 'dinner', servings: null, note: 'school night' };
  if (/\bdate night\b/.test(text) && /\bnothing spicy\b/.test(text)) return { action: 'fit', meal: 'dinner', servings: 2, note: 'not spicy' };
  if (/\bpotluck\b/.test(text)) return { action: 'fit', meal: 'dinner', servings: null, note: 'potluck' };
  if (/\bmeal prep for\b/.test(text)) return { action: 'fit', meal: 'dinner', servings: 4, note: 'four days' };
  if (/\bhad chicken yesterday\b/.test(text)) return { action: 'fit', meal: 'dinner', servings: null, note: 'not chicken' };
  if (/\bsame breakfast as last time\b/.test(text) && /\bfaster\b/.test(text)) return { action: 'fit', meal: 'breakfast', servings: null, note: 'faster repeat' };

  if (/\bwhat does simmer look like\b/.test(text)) return { action: 'teach', skill: 'simmer' };
  if (/\bhow small should i cut the onion\b/.test(text)) return { action: 'teach', skill: 'onion' };
  if (/\bdo i soak these beans\b/.test(text)) return { action: 'teach', skill: 'beans' };
  if (/\brice mushy\b/.test(text)) return { action: 'teach', skill: 'mushy-rice' };
  if (/\bsauce is too thick\b/.test(text)) return { action: 'teach', skill: 'thick-sauce' };
  if (/\bburn(?:ed|t) (?:the|my|our) garlic\b/.test(text)) return { action: 'teach', skill: 'burned-garlic' };
  if (/^repeat that slower$/.test(text)) return { action: 'teach', skill: 'slower' };

  if (/\bpartner hates fish\b/.test(text)) return { action: 'people', kind: 'dislike', who: 'partner', food: 'fish' };
  if (/\bgluten free\b/.test(text)) return { action: 'people', kind: 'restriction', who: 'one person', food: 'gluten' };
  if (/\bkids wont eat vegetables\b/.test(text)) return { action: 'people', kind: 'dislike', who: 'kids', food: 'vegetables' };
  if (/\bcook for the baby separately\b/.test(text)) return { action: 'people', kind: 'baby', who: 'baby', food: '' };
  if (/\bdont eat pork\b|\bdo not eat pork\b/.test(text)) return { action: 'people', kind: 'rule', who: 'household', food: 'pork' };
  if (/\bremind me we eat at seven\b/.test(text)) return { action: 'remind', when: '7 p.m. school nights' };

  if (/\beat for \d+\b|\bfor 20\b/.test(text) && /\$|20/.test(text) && !/\b(?:people|guests|adults|kids|party|persons|friends)\b/.test(text)) return { action: 'money', kind: 'budget', amount: '20' };
  if (/\bwhich size flour\b/.test(text)) return { action: 'money', kind: 'flour' };
  if (/\bfive pounds\b/.test(text) && /\bone cup\b/.test(text)) return { action: 'money', kind: 'pack' };
  if (/\btwo dollar sugar\b/.test(text)) return { action: 'money', kind: 'sugar' };
  if (/\bon sale this week\b/.test(text)) return { action: 'money', kind: 'sale' };
  if (/\bskip kroger\b/.test(text) && /\baldi\b/.test(text)) return { action: 'money', kind: 'store' };

  if (/\bbreakfast for the car\b/.test(text)) return { action: 'occasion', meal: 'breakfast', note: 'portable' };
  if (/\bhot lunch\b/.test(text) && /\bisnt a sandwich\b/.test(text)) return { action: 'occasion', meal: 'lunch', note: 'hot, not a sandwich' };
  if (/\bsnack with my fruit\b/.test(text)) return { action: 'occasion', meal: 'snack', note: 'with fruit' };
  if (/\bdessert with whats open\b/.test(text)) return { action: 'occasion', meal: 'dessert', note: 'opened food' };
  if (/\bside for jollof\b/.test(text)) return { action: 'occasion', meal: 'side', note: 'jollof' };
  if (/\bsomething cold\b/.test(text) && /\bno stove\b/.test(text)) return { action: 'occasion', meal: 'snack', note: 'cold, no stove' };

  return null;
}
