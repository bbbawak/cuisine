// Meaning-based Chef conversation routing.
// Explore/search keep using interpretCookingRequest for dish lookup.
// Chef chat uses this layer so banter never becomes a missing-dish search.

import { cuisinePlace } from './world.js';
import { hungerBanterLine, isCasualHello, isChefDirectedChat, isFakeHearDish, isMicCheck, isSocialConversation, isWalkThrough, mealForHour, splitMicCheckRequest, stripChefAddress } from './chef-voice.js';
import { canDispatchRecipeLookup } from './chloe-voice-gate.js';
import { cookFollowUp, foodMethodQuestion, foodsToUse, foodSwap, interpretCookingRequest, kitchenQuestion, QUICK_MINUTES, techniqueQuestion, unrelatedQuestion } from './cooking-intent.js';
import { softenSpeechTypos } from './chef-conversation.js';
import { parseWeekPlanMove, parseWeekPlanQuery, parseWeekPlanSave } from './week-plan-agent.js';
import { lifeCareTurn } from './chloe-care.js';
import { conciergeAsk } from './chloe-concierge.js';
import { phase2Ask } from './chloe-phase2.js';
import { phase1Ask } from './chloe-phase1.js';
import { packAsk } from './chloe-voice-pack.js';
import { yearAsk } from './chloe-year.js';
import { householdAsk } from './chloe-household.js';

export { isChefDirectedChat };

function fold(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tidyDish(name) {
  return String(name || '').replace(/[?!., :;]+$/g, '').replace(/\s+/g, ' ').trim();
}

export function isCookHunger(text) {
  const t = fold(text);
  return /^(?:i(?:'m| am)(?: so)? hungry|i need (?:food|to eat)|feed me|i'm starving|im starving)(?: now)?$/.test(t);
}

export function isUndecidedCookAsk(text) {
  const t = fold(text);
  return /^(?:what (?:should|can|do) i (?:cook|make|eat))(?: (?:now|tonight|today|tomorrow|for (?:dinner|lunch|breakfast|brunch|supper)))?(?: .+)?$/.test(t)
    || /^(?:what do you think i (?:can|should|could) (?:cook|make|eat))(?: .+)?$/.test(t)
    || /\bwhat (?:should|can|do) i (?:cook|make|eat)(?: .+)?\btomorrow\b/.test(t)
    || /\bcook tomorrow\b|\bfor tomorrow\b|\btomorrow(?:'s)? (?:dinner|lunch|meal)\b/.test(t)
    || /^(?:what(?:'s| is) for (?:dinner|lunch|breakfast|brunch|supper))$/.test(t)
    || /^(?:hey[!., ]*)?(?:what are we cooking|what(?:'s| is) cooking)(?: today| tonight| tomorrow)?(?:[.!?].*)?$/.test(t)
    || /tell me what you(?:'re| are) craving/i.test(text)
    || /^(?:i (?:do not|don't) know what to (?:eat|cook)|i(?:'m| am) not sure what to (?:eat|cook)|help me decide(?: what to (?:eat|cook))?)$/.test(t)
    || /^(?:suggest (?:something|dinner|a meal|a dish|a recipe)|give me (?:ideas?|options?))$/.test(t)
    || /^(?:find me (?:dinner|lunch|breakfast|something))$/.test(t)
    || /^(?:i(?:'m| am) tired|long day).*(?:easy|quick|simple|comfort)/.test(t)
    || /^(?:i want|i(?:'d| would) like) something\b/.test(t)
    || /^(?:help me plan|plan (?:dinner|lunch|a meal|something))\b/.test(t);
}

/** Guests / friends over, planning, never a dish titled “friends over”. */
export function isGuestPlanAsk(text) {
  const t = fold(text);
  return /\b(?:friends?|guests?|people)\s+(?:(?:are\s+)?coming\s+)?over\b/.test(t)
    || /\bhaving\s+(?:friends?|guests?|people|company)\b/.test(t)
    || /\bcook(?:ing)?\s+for\s+(?:\d+|friends?|guests?|people|my (?:partner|kids?|family))\b/.test(t)
    || /\b(?:dinner|lunch) (?:party|for (?:friends?|guests?))\b/.test(t);
}

/** “Do I have everything for that soup?”, pantry readiness, not a recipe title. */
export function isPantryReadinessAsk(text) {
  const t = fold(text);
  return /\b(?:have|got) everything\b/.test(t)
    || /\bdo (?:you think )?i have (?:everything|enough)\b/.test(t)
    || /\b(?:can|could) i (?:make|cook) (?:it|that|this|the \w+)\b.*\b(?:pantry|what i have|ingredients?)\b/.test(t)
    || /\bcheck (?:my )?(?:pantry|ingredients?).*\b(?:soup|recipe|dish|it|that)\b/.test(t)
    || /\benough (?:ingredients?|to (?:cook|make))\b/.test(t);
}

const MESSAGE_NAME_STOP = /^(?:me|you|us|him|her|them|it|if|whether|someone|somebody|anyone|anybody|everyone|everybody|this|that|was|were|been|being|a|an|the|to|for|about|what|when|where|why|how|dinner|lunch|breakfast)$/i;

/** True when “message/tell X” names a real person, not “tell me a dish” or TTS echo junk. */
export function isPersonMessageAsk(text) {
  const original = String(text || '').trim();
  const t = fold(stripChefAddress(original));
  if (!t) return false;
  if (/\btell me\b|\bmessage me\b|\btext me\b|\bping me\b|\btell us\b/.test(t)) return false;
  if (/\bsend (?:a )?(?:message|note|dm) to\b/.test(t)) return true;
  if (/\bsend\s+[a-z][a-z'-]{1,30}\s+a\s+(?:message|note|dm)\b/.test(t)) return true;
  const hit = t.match(/\b(?:message|text|tell|ping)\s+([a-z][a-z'-]{1,30})\b/);
  if (!hit) return false;
  return !MESSAGE_NAME_STOP.test(hit[1]);
}

/**
 * Account / community actions, never recipe search.
 * e.g. friend count, message Jacinta, saved recipes.
 */
export function isAccountAsk(text) {
  const t = fold(stripChefAddress(text));
  if (!t) return false;
  // Chloe's own community/sign-in playback must never re-enter as an account ask.
  if (/\bcommunity actions need\b|\bsigned[- ]in account\b|\bpretend a message was sent\b|\binvent friends\b/.test(t)) {
    return false;
  }
  return /\bhow many (?:friends?|followers?)\b/.test(t)
    || /\b(?:my )?(?:friends?|followers?) (?:count|list|in (?:cuisine|my )?community)\b/.test(t)
    || /\bfriends? (?:do )?i have\b/.test(t)
    || isPersonMessageAsk(t)
    || /\bmy saved recipes\b|\brecipes? (?:i|i've|i have) saved\b/.test(t)
    || /\bwho liked (?:my|the)\b/.test(t)
    || /\bremind me to\b/.test(t);
}

export function parseAccountIntents(text) {
  const original = String(text || '').trim();
  const t = fold(stripChefAddress(original));
  const intents = [];
  if (/\bhow many (?:friends?|followers?)\b|\bfriends? (?:do )?i have\b|\bfriends? in (?:cuisine|my )?community\b/.test(t)) {
    intents.push({ action: 'friends_count' });
  }
  // “send Jacinta a message…”, “send a message to Jacinta…”, “tell Jacinta dinner is at five”
  // Never “tell me a dish” or TTS echo “message was sent”.
  if (isPersonMessageAsk(original)) {
    const msg = original.match(/\bsend\s+([A-Za-z][A-Za-z'-]{1,40})\s+a\s+(?:message|note|dm)\b(?:\s+(?:that\s+|saying\s+|about\s+)?(.+?))?[?!.]*$/i)
      || original.match(/\b(?:send (?:a )?(?:message|note|dm) to|message|tell|text|ping)\s+([A-Za-z][A-Za-z'-]{1,40})\b(?:\s+(?:that\s+|saying\s+)?(.+?))?[?!.]*$/i)
      || original.match(/\b(?:message|tell)\s+([A-Za-z][A-Za-z'-]{1,40})\b(.{0,120})$/i);
    if (msg) {
      const name = String(msg[1] || '').replace(/[, .!?]+$/, '').trim();
      let body = String(msg[2] || '').replace(/^(?:that\s+|to\s+say\s+|saying\s+|about\s+)/i, '').trim();
      if (!body || /^(?:and\b|can you\b|\?)/i.test(body)) {
        const after = original.slice(original.toLowerCase().indexOf(name.toLowerCase()) + name.length).replace(/^[\s,]+/, '');
        const dinner = after.match(/\b(?:dinner|lunch|brunch).{0,40}\b(?:at\s+)?(\d{1,2}(?::\d{2})?\s*(?:am|pm)?|\d{1,2})\b/i);
        if (dinner) body = `${dinner[0].replace(/\s+/g, ' ').trim()}.`;
        else if (/\bdinner\b/i.test(after)) body = 'Dinner plans, more details coming.';
        else body = '';
      }
      if (name && !MESSAGE_NAME_STOP.test(fold(name))) {
        intents.push({ action: 'message', name, body: body.slice(0, 280) });
      }
    }
  }
  if (/\bmy saved recipes\b|\brecipes? (?:i|i've|i have) saved\b/.test(t)) intents.push({ action: 'saved_recipes' });
  if (/\bremind me to\b/.test(t)) intents.push({ action: 'reminder_unsupported' });
  return intents;
}

export function parseGuestDetails(text, base = {}) {
  const next = { ...base };
  const spoken = String(text || '');
  const words = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
  const number = '(\\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)';
  const explicitTotal = spoken.match(new RegExp(`\\b${number}\\s+(?:people total|of us|including me|including myself|including the host)\\b`, 'i'));
  const invited = spoken.match(new RegExp(`\\b${number}\\s+(?:guests?|friends?)(?:\\s+coming(?:\\s+over)?|\\s+(?:are\\s+)?coming over|\\s+over|\\s+(?:plus|and)\\s+me)\\b`, 'i'));
  const described = spoken.match(new RegExp(`\\b${number}\\s*(?:people|guests?|friends?|servings?)\\b`, 'i'));
  const shortAnswer = spoken.match(new RegExp(`^\\s*(?:for\\s+)?${number}(?:[.!? ]*$|,\\s*(?:and|but)\\b)`, 'i'));
  const forCount = spoken.match(new RegExp(`\\bfor\\s+${number}\\b(?!\\s*(?:minutes?|mins?|hours?|seconds?))`, 'i'));
  const count = explicitTotal || invited || described || forCount || shortAnswer;
  if (count) {
    const raw = fold(count[1]);
    const n = (words[raw] || Number(raw)) + Number(count === invited);
    if (n >= 1 && n <= 24) next.guests = n;
  }
  if (/\btomorrow\b/i.test(spoken)) next.when = 'tomorrow';
  if (/\btonight\b/i.test(spoken)) next.when = 'tonight';
  if (/\btoday\b/i.test(spoken)) next.when = 'today';
  if (/\bsaturday|sunday|weekend\b/i.test(spoken)) next.when = (spoken.match(/\b(?:this\s+)?(?:saturday|sunday|weekend)\b/i) || [])[0] || 'weekend';
  const ready = spoken.match(/\b(?:at|by)\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\b/i);
  if (ready) next.readyBy = ready[1].replace(/\s+/g, ' ').trim();
  return next;
}

export function isSessionControl(text) {
  const t = fold(stripChefAddress(String(text || "").replace(/[‘’]/g, "'")));
  // Conversation controls are deliberately bounded: a request to wait to ask a
  // cooking or safety question is not an instruction to stop listening.
  const control = t.replace(/^(?:ok(?:ay)?|please)\s+/, '').replace(/\s+please$/, '');
  if (/^(?:pause|stop(?: talking)?|hold on|wait)(?: (?:for )?(?:a|one) (?:second|moment|minute))?$/.test(control)
      || /^(?:pause|hold on|wait)(?: (?:a|one) (?:second|moment|minute))? (?:someone(?:'s| is) calling|i(?:'m| am) getting a call|(?:let me|i (?:have|need) to) answer (?:the|a) (?:phone|call|door))$/.test(control)) return 'pause';
  if (/^(?:continue|resume|keep going|unpause|where were we|i(?:'m| am) back|pick up where we left off|continue where we left off)$/.test(control)) return 'continue';
  if (/^(?:next(?: step)?|go on)$/.test(t)) return 'next';
  if (/^(?:repeat(?: that| the step)?|say that again)$/.test(t)) return 'repeat';
  return '';
}

export function isSurpriseAsk(text) {
  const t = fold(text);
  return /^(?:(?:just\s+)?surprise me|you pick|you choose|pick (?:one|for me)|just pick|dealer'?s choice|whatever you (?:want|think)|i(?:'ll)? let you (?:pick|choose))$/.test(t);
}

export function isPantryAsk(text) {
  const t = fold(text);
  return /^(?:use my pantry|check my pantry|from my pantry|with my pantry|what can i (?:cook|make) with (?:my )?(?:pantry|fridge|kitchen)|what can i (?:cook|make) with what i have|help me cook with what i have|what(?:'s| is) in my (?:fridge|pantry|kitchen))$/.test(t)
    || /\b(?:use|check|from|with) my pantry\b/.test(t)
    || /\b(?:do you|can you|have you)\b.{0,24}\b(?:access|see|read|look at|know)\b.{0,24}\b(?:my )?(?:pantry|fridge|freezer|kitchen|ingredients?)\b/.test(t)
    || /\b(?:access|see|look at)\b.{0,16}\b(?:my )?(?:pantry|fridge|freezer|kitchen)\b/.test(t)
    || /\bwhat(?:'s| is| do i have) (?:in )?(?:my )?(?:pantry|fridge|freezer|kitchen)\b/.test(t)
    || /\b(?:show|list|open) (?:me )?(?:my )?(?:pantry|fridge|ingredients?)\b/.test(t);
}

/** Access/list questions vs “cook from pantry”. */
export function pantryAskMode(text) {
  const t = fold(text);
  if (/\b(?:do you|can you|have you)\b.{0,24}\b(?:access|see|read|look at|know)\b/.test(t)
    || /\b(?:access|see|look at)\b.{0,16}\b(?:my )?(?:pantry|fridge|freezer|kitchen)\b/.test(t)
    || /\bwhat(?:'s| is| do i have) (?:in )?(?:my )?(?:pantry|fridge|freezer|kitchen)\b/.test(t)
    || /\b(?:show|list|open) (?:me )?(?:my )?(?:pantry|fridge|ingredients?)\b/.test(t)) {
    return 'access';
  }
  return 'use';
}

export function isDraftAsk(text) {
  const t = fold(softenSpeechTypos(text));
  return /\b(?:write|draft|create|invent|make up)\b.{0,40}\b(?:a |an |the )?(?:recipe|version)\b/.test(t)
    || /\b(?:can you|could you|please)\b.{0,20}\b(?:write|draft)\b/.test(t)
    || /^write (?:me )?(?:a |an )?/.test(t) && /\brecipe\b/.test(t);
}

function draftDishName(text) {
  const softened = softenSpeechTypos(text);
  const match = softened.match(/(?:write|draft|create)\s+(?:me\s+)?(?:a\s+|an\s+|the\s+)?(.+?)(?:\s+recipe)?\s*[.!?]*$/i)
    || softened.match(/recipe\s+(?:for|of)\s+(.+?)\s*[.!?]*$/i);
  return tidyDish((match?.[1] || '').replace(/\brecipe\b/gi, ' ').replace(/\b(?:please|for me)\b/gi, ' '));
}

function parseConstraints(text, base = {}) {
  const next = {
    meal: base.meal || '',
    country: base.country || '',
    countryName: base.countryName || '',
    region: base.region || '',
    minutes: base.minutes || null,
    mood: base.mood || '',
    excluded: [...(base.excluded || [])],
    required: [...(base.required || [])],
    gearMissing: [...(base.gearMissing || [])],
    gearRequired: [...(base.gearRequired || [])],
    noShop: Boolean(base.noShop),
    physical: [...(base.physical || [])],
    budget: base.budget || null,
    diet: base.diet || '',
    // Occasion planning memory, preserved across clarifying turns.
    guests: base.guests || null,
    when: base.when || '',
    occasion: base.occasion || '',
    readyBy: base.readyBy || '',
  };
  const spoken = softenSpeechTypos(text)
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\bsans four\b/gi, 'no oven')
    .replace(/\bdiner\b/gi, 'dinner');
  const place = cuisinePlace(spoken);
  if (place) {
    next.country = place.code;
    next.countryName = place.name;
  }
  if (/\b(?:breakfast|brunch)\b/i.test(spoken)) next.meal = 'breakfast';
  else if (/\blunch\b/i.test(spoken)) next.meal = 'lunch';
  else if (/\b(?:dinner|supper|tonight)\b/i.test(spoken)) next.meal = 'dinner';

  if (/\b(?:quick(?:er)?|fast(?:er)?|speedy|in a (?:hurry|rush)|weeknight|tired|exhausted|easy|simple|low[- ]effort|long day)\b/i.test(spoken)) {
    next.minutes = Math.min(next.minutes || QUICK_MINUTES, QUICK_MINUTES);
    next.mood = 'quick';
  }
  const under = spoken.match(/\b(?:under|within|less than|in)\s+(\d{1,3})\s*(?:min|minutes|mins)?\b/i);
  if (under) next.minutes = Number(under[1]);
  const wordMinutes = spoken.match(/\b(five|ten|fifteen|twenty|thirty|forty-five|forty)\s+minutes?\b/i);
  const digitMinutes = spoken.match(/\b(\d{1,3})\s*-?\s*minutes?\b/i);
  if (wordMinutes) {
    const named = { five: 5, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, 'forty-five': 45 };
    next.minutes = named[wordMinutes[1].toLowerCase()];
  } else if (digitMinutes && !under) next.minutes = Number(digitMinutes[1]);
  if (/\bno peanuts?\b/i.test(spoken) && !next.excluded.map(fold).includes('peanuts')) next.excluded.push('peanuts');
  const hours = spoken.match(/\b(?:under|within|less than|more than|in|only have|at most|up to|no more than)\s+(a|an|one|two|three|\d{1,2})\s+hours?\b/i);
  if (hours) {
    const value = { a: 1, an: 1, one: 1, two: 2, three: 3 }[hours[1].toLowerCase()] || Number(hours[1]);
    if (value > 0 && value <= 24) next.minutes = value * 60;
  }

  if (/\bno oven\b|\bwithout (?:an |the )?oven\b|\bi don'?t have (?:an |a )?oven\b|\bsans four\b/i.test(spoken)) {
    if (!next.gearMissing.includes('oven')) next.gearMissing.push('oven');
  }
  if (/\bno stove\b|\bwithout (?:a |the )?stove\b|\bno (?:stovetop|burner|hob)\b/i.test(spoken)) {
    if (!next.gearMissing.includes('stove')) next.gearMissing.push('stove');
  }
  // “Microwave only” / “only have a microwave” → require microwave, exclude stove+oven.
  if (/\b(?:only (?:have )?(?:a )?microwave|microwave only|just (?:a )?microwave)\b/i.test(spoken)) {
    if (!next.gearRequired.includes('microwave')) next.gearRequired.push('microwave');
    if (!next.gearMissing.includes('stove')) next.gearMissing.push('stove');
    if (!next.gearMissing.includes('oven')) next.gearMissing.push('oven');
  } else if (/\bmicrowave\b/i.test(spoken) && /\b(?:have|using|with)\b/i.test(spoken)) {
    if (!next.gearRequired.includes('microwave')) next.gearRequired.push('microwave');
  }

  if (/\b(?:can'?t|cannot|can not) go to (?:the )?store\b|\bno (?:car|shopping|store)\b|\bi don'?t want to shop\b|\bno shopping\b|\bstay (?:home|in)\b.{0,20}\bshop/i.test(spoken)) {
    next.noShop = true;
  }
  if (/\bcan'?t stand\b|\bcannot stand\b|\bno standing\b|\bsit(?:ting)? (?:only|down)\b/i.test(spoken)) {
    if (!next.physical.includes('limited-standing')) next.physical.push('limited-standing');
  }
  if (/\bno chop(?:ping)?\b|\bcan'?t chop\b|\bless chop(?:ping)?\b|\bone bowl\b|\bno knife work\b/i.test(spoken)) {
    if (!next.physical.includes('no-chopping')) next.physical.push('no-chopping');
  }
  const budget = spoken.match(/\$\s*(\d{1,4})\b|\bunder\s+(\d{1,4})\s*(?:dollars?|bucks)?\b/i);
  if (budget) next.budget = Number(budget[1] || budget[2]);

  // “Use up my spinach” / “use my spinach” / leftover Monday’s chicken.
  const useUp = [...spoken.matchAll(/\b(?:use up|use|finish)\s+(?:my |the |monday'?s |tuesday'?s |wednesday'?s |thursday'?s |friday'?s |saturday'?s |sunday'?s |leftover )?([a-z][a-z\s-]{1,40}?)(?:\s*(?:, |and|tonight|today|\.|$))/gi)];
  for (const match of useUp) {
    const food = tidyDish(match[1]).replace(/^(?:an?|the|some)\s+/i, '');
    if (food && food.length < 40 && !/^(?:pantry|fridge|kitchen|microwave|store)\b/i.test(food) && !next.required.map(fold).includes(fold(food))) {
      next.required.push(food);
    }
  }

  // “not spicy” / “no spicy”, mild preference, never mood=spicy.
  if (/\b(?:not|no|without|less)\s+spic(?:y|iness)\b/i.test(spoken) || /\bmild(?:ly)?\b/i.test(spoken)) {
    next.mood = next.mood === 'quick' ? 'quick' : 'mild';
    if (!next.excluded.map(fold).includes('spicy')) next.excluded.push('spicy');
  } else if (/\bspic(?:y|ier)\b/i.test(spoken)) {
    next.mood = next.mood === 'quick' ? 'quick' : 'spicy';
  }
  if (/\bafrican\b/i.test(spoken) && !next.region) next.region = 'Africa';
  const noFood = spoken.match(/\b(?:no|without|except|hold the|skip)\s+([a-z][a-z\s-]{1,30}?)(?:\s*[.!?]|)$/i);
  if (noFood) {
    const food = tidyDish(noFood[1]).replace(/^(?:an?|the)\s+/i, '');
    if (food && !/^(?:oven|stove|microwave|spicy|car|store|shopping)\b/i.test(food) && !next.excluded.map(fold).includes(fold(food))) {
      next.excluded.push(food);
    }
  }
  if (/\b(?:light|lighter|fresh)\b/i.test(spoken) && next.mood !== 'mild') next.mood = 'light';
  if (/\b(?:cream(?:y)?|comfort|hearty)\b/i.test(spoken) && next.mood !== 'mild') next.mood = 'creamy';

  if (/\b(?:dairy[- ]free|(?:does(?:n't| not)|can(?:'t|not)) (?:eat|have) dairy)\b/i.test(spoken)
    && !next.excluded.map(fold).includes('dairy')) next.excluded.push('dairy');
  const diet = spoken.match(/\b(vegan|vegetarian|gluten[- ]?free)\b/i);
  if (diet) next.diet = diet[1].toLowerCase().replace(/\s+/g, '-');

  return next;
}

function hasConstraintSignal(text) {
  const spoken = softenSpeechTypos(text);
  return Boolean(
    cuisinePlace(spoken)
    || /\b(?:breakfast|brunch|lunch|dinner|supper|tonight)\b/i.test(spoken)
    || /\b(?:quick(?:er)?|fast(?:er)?|tired|exhausted|under\s+\d{1,3}|no oven|microwave|no store|no car|use up|without\b|no\s+[a-z][a-z\s-]{0,30}|spicy|vegan|vegetarian)\b/i.test(spoken)
  );
}

function constraintsActive(c = {}) {
  return Boolean(
    c.meal || c.country || c.minutes || c.mood || c.diet || c.noShop || c.budget
    || (c.excluded || []).length || (c.required || []).length
    || (c.gearMissing || []).length || (c.gearRequired || []).length || (c.physical || []).length
  );
}

/** Cooking went wrong, pause the walkthrough and diagnose. */
export function isTroubleshootAsk(text) {
  const t = fold(softenSpeechTypos(text));
  if (!t) return false;
  return /\b(?:sauce is (?:splitting|broken|curdl)|(?:too much|too little) (?:water|salt|oil|liquid)|(?:it'?s|food is) burning|i (?:don'?t|do not) have a lid|running late|i'?m late|this (?:looks|smells|tastes) wrong|i added too much|i overcooked|it'?s too (?:salty|watery|dry|thick|thin))\b/.test(t)
    || /^(?:help|wait|stop|pause)[, !]?\s+(?:this|my|the)\b/.test(t) && /\b(?:burn|split|wrong|late|water|salt)\b/.test(t);
}

/**
 * Interpret one Chef chat turn with conversation memory.
 * @param {string} input
 * @param {{ previous?: (Record<string, any> | null) } & Record<string, any>} [context]
 * @returns {{ kind: string, original: string, mode?: string, constraints?: Record<string, any>, dish?: string, cooking?: Record<string, any>, reason?: string } & Record<string, any>}
 */
export function interpretChefChatTurn(input, context = {}) {
  const original = String(input || '').trim().slice(0, 200);
  if (!original) return { kind: 'empty', original: '', reason: 'Say anything, a craving, a dish, or just hi.' };

  const previous = context.previous || null;
  const priorConstraints = previous?.constraints || {};
  const addressed = stripChefAddress(original) || original;
  const softened = softenSpeechTypos(addressed);

  // Unfinished thought / filler, never a dish title (typed or voice).
  if (/^(?:i mean|because|so|and then|um+|uh+|erm+|hmm+)(?:[.…, \s]*)$/i.test(softened) || /(?:\bi mean\b|\bbecause\b)\s*[.…]*$/i.test(softened) && softened.split(/\s+/).length <= 4) {
    return {
      kind: 'chat',
      mode: 'clarify',
      original,
      constraints: priorConstraints,
      reason: 'Unfinished thought, wait or ask once; do not search.',
    };
  }

  // Off-kitchen news / celebs / politics, conversation refuse, never a dish title.
  {
    const kitchenish = /\b(?:cook|recipe|make|eat|dinner|lunch|breakfast|ingredient|pantry|dish|meal|food)\b/i.test(softened);
    if (
      !kitchenish
      && (
        /\b(?:nvidia|jensen huang|ceo|compromised|election|bitcoin|crypto|stock market|war in|president)\b/i.test(softened)
        || /\b(?:when did you learn|did you hear that|breaking news)\b/i.test(softened)
      )
    ) {
      return {
        kind: 'chat',
        mode: 'off_topic',
        original,
        constraints: priorConstraints,
        reason: 'Outside cooking, answer briefly and steer back to the kitchen.',
      };
    }
  }

  const foldedAsk = softened.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  if (/\b(?:diner|dinner|souper)\b/i.test(foldedAsk) && /\b(?:sans four|no oven|without an oven)\b/i.test(foldedAsk)) {
    return {
      kind: 'decide',
      mode: 'ask',
      original,
      constraints: parseConstraints(foldedAsk, priorConstraints),
      line: '',
    };
  }

  const year = yearAsk(original, previous) || yearAsk(softened, previous);
  if (year) {
    return {
      kind: 'cook-year',
      mode: 'general',
      original,
      line: '',
      packTool: 'cook-year',
      year,
      displayOnly: true,
      constraints: priorConstraints,
      reason: `Cook year ${year.action}.`,
    };
  }

  const household = householdAsk(original, previous) || householdAsk(softened, previous);
  if (household) {
    return {
      kind: 'household',
      mode: 'general',
      original,
      line: '',
      packTool: 'household',
      household,
      displayOnly: true,
      constraints: priorConstraints,
      reason: `Household ${household.action}.`,
    };
  }

  // Explicit “open/show a recipe for X” before any follow-up revise can steal the turn.
  // Do not treat “make that recipe for six people” as a dish named “six people”.
  {
    const open = softened.match(/\b(?:open|show(?:\s+me)?)\s+(?:a\s+|the\s+)?recipe(?:\s+for)?\s+(.+)$/i);
    if (open?.[1] && !/\bfor\s+\d+\s*(?:people|servings?|guests?)?\s*$/i.test(softened)) {
      const dish = tidyDish(open[1].replace(/\b(?:please|chef|chloe)\b/gi, ' '));
      if (
        dish
        && !/^\d+\s*(?:people|servings?|guests?)?$/i.test(dish)
        && canDispatchRecipeLookup(original, { kind: 'recipe', dish, original })
      ) {
        return {
          kind: 'recipe',
          original,
          dish,
          constraints: priorConstraints,
          reason: `Opening the recipe for ${dish}.`,
        };
      }
    }
  }

  // Dinner is going wrong, pause guidance and diagnose before ranking a new dish.
  if (/\b(?:i ruined (?:dinner|it|the (?:sauce|dish|meal))|ruined dinner|i messed (?:it |dinner )?up)\b/i.test(softened)) {
    return {
      kind: 'troubleshoot',
      original,
      constraints: priorConstraints,
      reason: 'The meal went wrong. Recover it without blame, or offer a safe next meal.',
    };
  }

  if (isTroubleshootAsk(original) || isTroubleshootAsk(softened)) {
    return {
      kind: 'troubleshoot',
      original,
      constraints: priorConstraints,
      reason: 'Pause the walkthrough, diagnose the problem in front of them, then resume.',
    };
  }

  // Mic checks / presence, never a dish search. Combined asks keep only the cooking part.
  {
    const split = splitMicCheckRequest(original) || splitMicCheckRequest(softened) || splitMicCheckRequest(addressed);
    const hearish = isMicCheck(original) || isMicCheck(softened) || isMicCheck(addressed)
      || isFakeHearDish(original) || isFakeHearDish(softened) || isFakeHearDish(addressed)
      || (split && !split.rest);
    // After meal ideas, “what I can hear” may mean audio OR more food ideas, ask once.
    if (
      hearish
      && previous
      && (previous.mode === 'ideas' || previous.mode === 'surprise' || previous.mode === 'ask')
      && /\bhear\b/i.test(softened)
      && !/\b(?:are you|can you|could you|did you|audio|mic)\b/i.test(softened)
    ) {
      return {
        kind: 'chat',
        mode: 'clarify_hear_or_eat',
        original,
        constraints: priorConstraints,
        reason: 'Ambiguous hear/eat follow-up after meal ideas, ask one clarifying question.',
      };
    }
    if (split && !split.rest) {
      return {
        kind: 'chat',
        mode: 'mic_check',
        original,
        constraints: priorConstraints,
        reason: 'Microphone or presence check, acknowledge only, no recipe lookup.',
      };
    }
    if (split?.rest && !context._micSplit) {
      const inner = interpretChefChatTurn(split.rest, { ...context, _micSplit: true });
      return {
        ...inner,
        original,
        micAck: true,
        reason: inner.reason
          ? `Mic check acknowledged; ${inner.reason}`
          : 'Mic check acknowledged; continue with the cooking ask.',
      };
    }
    if (hearish) {
      return {
        kind: 'chat',
        mode: 'mic_check',
        original,
        constraints: priorConstraints,
        reason: 'Microphone or presence check, acknowledge only, no recipe lookup.',
      };
    }
  }

  {
    const hold = phase1Ask(original, previous) || phase1Ask(softened, previous);
    if (hold) {
      return {
        kind: hold.kind,
        mode: hold.mode,
        original,
        line: hold.line,
        dish: hold.dish,
        phase1: hold.id,
        displayOnly: true,
        constraints: { ...priorConstraints, ...(hold.constraints || {}) },
        reason: `Phase 1 ${hold.id}.`,
      };
    }
    const reasoned = phase2Ask(original, previous) || phase2Ask(softened, previous);
    if (reasoned) {
      // Follow-ups about the open dish keep it. A new meal, limit, or correction must not keep the previous recipe.
      const keepOpenDish = ['025', '026', '028', '040', '030c'].includes(reasoned.id);
      return {
        kind: reasoned.kind,
        mode: reasoned.mode,
        original,
        line: reasoned.line,
        dish: reasoned.dish || (keepOpenDish ? previous?.dish : undefined),
        recipeId: reasoned.recipeId || (keepOpenDish && !reasoned.dish ? previous?.recipeId : undefined),
        ideas: reasoned.ideas,
        pick: reasoned.pick,
        packTool: reasoned.packTool || '',
        phase2: reasoned.id,
        displayOnly: true,
        rejectedDishes: reasoned.rejected ? [reasoned.rejected] : previous?.rejectedDishes,
        constraints: { ...priorConstraints, ...(reasoned.constraints || {}) },
        reason: `Phase 2 ${reasoned.id}.`,
      };
    }
    const packed = packAsk(original, previous) || packAsk(softened, previous);
    if (packed) {
      return {
        kind: packed.kind || 'chat',
        mode: 'general',
        original,
        line: packed.line,
        dish: packed.dish,
        recipeId: packed.recipeId,
        pack: packed.id,
        packTool: packed.packTool || '',
        slots: packed.slots,
        saved: packed.saved,
        timers: packed.timers,
        displayOnly: true,
        constraints: { ...priorConstraints, ...(packed.constraints || {}) },
        reason: `Voice pack ${packed.id}.`,
      };
    }
  }

  {
    const ask = conciergeAsk(original);
    if (ask?.action === 'recipe' && ask.dish) {
      return {
        kind: 'recipe',
        original,
        dish: ask.dish,
        recipeId: ask.recipeId,
        constraints: priorConstraints,
        reason: `Opening the catalog recipe for ${ask.dish}.`,
      };
    }
    if (ask && ask.action !== 'recipe') {
      return {
        kind: 'concierge',
        mode: ask.action,
        original,
        line: ask.line,
        concierge: ask,
        constraints: { ...priorConstraints, ...(ask.constraints || {}) },
        reason: `Concierge ${ask.id || ask.action}.`,
      };
    }
  }

  {
    const care = lifeCareTurn(softened, { original, priorConstraints, meal: mealForHour(), previous });
    if (care) return care;
  }

  // Week Plan authorize / move / query, same records the Plan UI reads and edits.
  {
    const savePlan = parseWeekPlanSave(softened) || parseWeekPlanSave(original);
    if (savePlan?.placements?.length) {
      return {
        kind: 'week_plan',
        mode: 'save',
        original,
        plan: savePlan,
        constraints: priorConstraints,
        reason: 'Save named meals to the Week Plan and sync the grocery list.',
      };
    }
    const movePlan = parseWeekPlanMove(softened) || parseWeekPlanMove(original);
    if (movePlan) {
      return {
        kind: 'week_plan',
        mode: 'move',
        original,
        plan: movePlan,
        constraints: priorConstraints,
        reason: 'Move a meal on the Week Plan and refresh groceries.',
      };
    }
    const queryPlan = parseWeekPlanQuery(softened) || parseWeekPlanQuery(original);
    if (queryPlan) {
      return {
        kind: 'week_plan',
        mode: 'query',
        original,
        plan: queryPlan,
        constraints: priorConstraints,
        reason: 'Answer from the current Week Plan.',
      };
    }
  }

  // Keep walk / surprise / tortilla answers out of the kitchen-capability shortcut.
  if (isWalkThrough(original) || isWalkThrough(addressed) || isWalkThrough(softened)) {
    return { kind: 'guide', original, constraints: priorConstraints, reason: 'Guide the dish already in play.' };
  }
  if (isSurpriseAsk(softened)) {
    const meal = priorConstraints.meal || mealForHour();
    return {
      kind: 'decide',
      mode: 'surprise',
      original,
      constraints: { ...priorConstraints, meal: priorConstraints.meal || meal },
      reason: 'Picking a short shortlist and recommending one.',
    };
  }
  // Confirming or denying a purchase clue while a kitchen plan is open.
  if (
    previous
    && /\b(?:yes|no)\b/i.test(softened)
    && /\btortillas?\b/i.test(softened)
  ) {
    const constraints = parseConstraints(softened, priorConstraints);
    if (/\bno\b/i.test(softened) && !constraints.excluded.map(fold).includes('tortillas')) {
      constraints.excluded = [...(constraints.excluded || []), 'tortillas'];
    }
    return {
      kind: 'decide',
      mode: 'surprise',
      original,
      constraints: { ...constraints, meal: constraints.meal || mealForHour(), guests: constraints.guests || 1 },
      reason: 'Purchase clue answered, pick from confirmed ingredients and kitchen limits.',
    };
  }

  // Hard kitchen reality in one breath, microwave-only, no store, use-up foods, exhausted.
  // Only when THIS message introduces those limits (not when prior constraints alone remain).
  {
    const fresh = parseConstraints(softened, {});
    const kitchenConstraints = parseGuestDetails(softened, parseConstraints(softened, priorConstraints));
    // Fresh hard limits only, “no oven” alone stays a narrow revise when a plan is open.
    const thisTurnKitchen = Boolean(
      (fresh.gearRequired || []).includes('microwave')
      || fresh.noShop
      || (fresh.required || []).length
      || (fresh.physical || []).length
      || /\bexhausted\b/i.test(softened)
    );
    if (
      thisTurnKitchen
      && constraintsActive(kitchenConstraints)
      && !isDraftAsk(softened)
    ) {
      return {
        kind: 'decide',
        mode: 'surprise',
        original,
        constraints: { ...kitchenConstraints, meal: kitchenConstraints.meal || mealForHour(), guests: kitchenConstraints.guests || 1 },
        reason: 'Cook with the kitchen and ingredients they actually have, one feasible meal.',
      };
    }
  }

  // Pantry access / use, before banter, so “Do you have access to my pantry?” is never small talk.
  if (isPantryAsk(softened) || isPantryAsk(original) || isPantryAsk(addressed)) {
    const mode = pantryAskMode(softened) || pantryAskMode(original) || 'use';
    return {
      kind: 'pantry',
      mode,
      original,
      constraints: priorConstraints,
      reason: mode === 'access'
        ? 'Answer whether Chloe can see the saved pantry, with a short inventory.'
        : 'Revise ideas from the saved pantry.',
    };
  }

  if (isCasualHello(original) || isCasualHello(addressed) || isSocialConversation(original) || isSocialConversation(addressed) || isChefDirectedChat(original) || isChefDirectedChat(addressed)) {
    return {
      kind: 'chat',
      original,
      constraints: priorConstraints,
      reason: 'Casual conversation, no catalog lookup.',
    };
  }

  // Account / community, never treat as a dish title.
  if (isAccountAsk(original) || isAccountAsk(addressed)) {
    const intents = parseAccountIntents(original);
    return {
      kind: 'account',
      mode: intents.map((item) => item.action).join('+') || 'account',
      original,
      intents,
      constraints: priorConstraints,
      reason: 'Account or community request, not a recipe search.',
    };
  }

  // Pantry readiness for “that soup” / a dish already in play.
  if (isPantryReadinessAsk(softened) || isPantryReadinessAsk(original)) {
    return {
      kind: 'pantry_check',
      original,
      constraints: priorConstraints,
      reason: 'Check pantry readiness for the dish in play.',
    };
  }

  // Guests / friends over → occasion planning (one clarifying question later).
  if (isGuestPlanAsk(softened) || isGuestPlanAsk(original)) {
    const constraints = parseGuestDetails(softened, parseConstraints(softened, priorConstraints));
    constraints.occasion = constraints.occasion || 'guests';
    constraints.meal = constraints.meal || 'dinner';
    return {
      kind: 'decide',
      mode: constraints.guests ? 'surprise' : 'ask_guests',
      original,
      constraints,
      reason: constraints.guests
        ? 'Planning a guest meal with what we know.'
        : 'Ask how many guests, one high-value clarifying question.',
    };
  }

  const control = isSessionControl(original);
  if (control) {
    return {
      kind: control === 'pause' || control === 'continue' ? control : 'guide',
      mode: control,
      original,
      constraints: priorConstraints,
      reason: `Session control: ${control}.`,
    };
  }

  if (isDraftAsk(softened)) {
    const dish = draftDishName(softened);
    return {
      kind: 'draft',
      original,
      dish,
      constraints: priorConstraints,
      reason: dish ? `Drafting an AI-assisted recipe for ${dish}.` : 'Drafting an AI-assisted recipe.',
    };
  }

  const askedTechnique = techniqueQuestion(softened);
  if (askedTechnique && !foodMethodQuestion(softened)) {
    return {
      kind: 'chat',
      mode: 'technique',
      original,
      technique: askedTechnique.id,
      line: `${askedTechnique.name}: ${askedTechnique.how} ${askedTechnique.ready}`.replace(/\s+/g, ' ').trim(),
      constraints: priorConstraints,
      reason: 'Technique explanation from the written guide, not a recipe lookup.',
    };
  }
  const aboutThisCook = Boolean(previous?.dish || previous?.recipeId) && cookFollowUp(softened);
  if (aboutThisCook || foodMethodQuestion(softened) || foodSwap(softened) || (unrelatedQuestion(softened) && kitchenQuestion(softened) && !/\btimer\b/i.test(softened))) {
    return {
      kind: 'chat',
      mode: 'food_question',
      original,
      constraints: priorConstraints,
      reason: 'A food or kitchen question without a dish: answered in conversation.',
    };
  }
  if (unrelatedQuestion(softened)) {
    return {
      kind: 'chat',
      mode: 'general',
      original,
      constraints: priorConstraints,
      line: 'That’s not a recipe request, so I won’t look up a dish for it.',
      reason: 'Not a recipe request.',
    };
  }

  // A new dinner or lunch request picks a meal. It is not a filter on whatever was open before.
  if (/\b(?:need|want|looking for)\b/i.test(softened) && /\b(?:breakfast|brunch|lunch|dinner|supper)\b/i.test(softened)) {
    const constraints = parseGuestDetails(softened, parseConstraints(softened, priorConstraints));
    return {
      kind: 'decide',
      mode: 'surprise',
      original,
      constraints: { ...constraints, meal: constraints.meal || mealForHour() },
      reason: 'A new meal request, pick from the catalog at the stated servings.',
    };
  }

  // Follow-ups after an open decide: “something quicker”, “no fish”, “make it vegetarian”, “no oven”.
  // Do not steal clarifying answers (“just for me and I’m tired”) into a filter revise, those become a pick.
  if (previous && ['decide', 'narrow', 'suggest', 'recommend_category', 'recipe'].includes(previous.kind)) {
    const clarifyingModes = ['ask', 'ask_guests', 'ask_time', 'ask_cuisine', 'ask_meal', 'ideas'];
    const preferenceAnswer = /\bjust (?:me|myself|for me)\b/i.test(softened)
      || /\b(?:tired|tire|friends? over|guests?|date night|family)\b/i.test(softened)
      || /\bfor \d+\s*(?:people|guests?|friends?)?\b/i.test(softened);
    const answeringClarify = clarifyingModes.includes(previous.mode) && preferenceAnswer;
    // After meal ideas, “just for me / I’m tired” is a pick with limits, not a narrow filter revise.
    if (answeringClarify && (previous.mode === 'ideas' || previous.mode === 'ask')) {
      const constraints = parseGuestDetails(softened, parseConstraints(softened, priorConstraints));
      if (/\bjust (?:me|myself|for me)\b/i.test(softened)) constraints.guests = 1;
      if (/\b(?:tired|tire|easy|simple|quick|comfort|long day)\b/i.test(softened)) {
        constraints.mood = 'quick';
        constraints.minutes = constraints.minutes || QUICK_MINUTES;
      }
      return {
        kind: 'decide',
        mode: 'surprise',
        original,
        constraints: { ...constraints, meal: constraints.meal || mealForHour() },
        ideas: previous.ideas,
        reason: 'Preference answer after ideas, pick a meal that fits.',
      };
    }
    if (
      !answeringClarify
      && (
        hasConstraintSignal(softened)
        || /^(?:no|without|except|hold the|skip)\s+\w+/i.test(softened)
        || /^(?:something|make it|actually)\s+\w+/i.test(softened)
        || /\b(?:vegetarian|vegan|no oven|for \d+|serves?\s+\d+)\b/i.test(softened)
      )
    ) {
      const constraints = parseGuestDetails(softened, parseConstraints(softened, priorConstraints));
      return {
        kind: 'narrow',
        mode: 'revise',
        original,
        constraints,
        reason: 'Updating suggestions while keeping earlier choices.',
      };
    }
  }

  // Standalone equipment / diet / servings when a plan is already in play (assistant also handles this).
  if (previous && /\b(?:i don'?t have (?:an |a )?oven|no oven|make it (?:vegetarian|vegan)|for (?:two|three|four|five|six|\d+)(?: people)?)\b/i.test(softened)) {
    const constraints = parseGuestDetails(softened, parseConstraints(softened, priorConstraints));
    // Guest-count answers during occasion planning should recommend, not only revise filters.
    if (previous.mode === 'ask_guests' && constraints.guests) {
      return {
        kind: 'decide',
        mode: 'surprise',
        original,
        constraints: { ...constraints, meal: constraints.meal || mealForHour() },
        reason: 'Guest count known, recommend a plan.',
      };
    }
    return {
      kind: 'narrow',
      mode: 'revise',
      original,
      constraints,
      reason: 'Updating the current plan with a new limit.',
    };
  }

  // A bare “I’m hungry” asks for meal ideas. It does not reuse the guests or meal already on the table.
  if (isCookHunger(softened)) {
    return {
      kind: 'decide',
      mode: 'ideas',
      original,
      constraints: { meal: mealForHour() },
      ideas: ['Egg Fried Rice', 'Red Lentil Soup', 'Black Bean Quesadillas'],
      pick: 'Egg Fried Rice',
      reason: 'Offer two or three concrete meal ideas and recommend one.',
    };
  }

  if (isUndecidedCookAsk(softened)) {
    const constraints = parseGuestDetails(softened, parseConstraints(softened, priorConstraints));
    if (/\beasy|tired|simple|comfort\b/i.test(softened)) {
      constraints.mood = constraints.mood || 'quick';
      constraints.minutes = constraints.minutes || QUICK_MINUTES;
    }
    if (/\bnot spicy|mild\b/i.test(softened)) constraints.mood = constraints.mood === 'quick' ? 'quick' : 'mild';
    // Region words (“African”) when cuisinePlace misses a continent.
    if (/\bafrican\b/i.test(softened) && !constraints.countryName) {
      constraints.region = 'Africa';
      constraints.countryName = constraints.countryName || 'African';
    }
    // Packed preferences → shortlist. Bare “what can I eat?” → concrete ideas + one pick.
    if (constraintsActive(constraints) || constraints.region || constraints.minutes || constraints.mood || constraints.guests) {
      return {
        kind: 'decide',
        mode: 'surprise',
        original,
        constraints: { ...constraints, meal: constraints.meal || mealForHour() },
        reason: 'Choosing a few dishes that match what you said.',
      };
    }
    const foods = foodsToUse(original);
    // Named foods get dishes that use them, never the three stock ideas.
    if (foods.length) return { kind: 'decide', mode: 'ideas', original, foods, constraints: { ...constraints, meal: '' }, reason: 'Finding dishes that use the foods named.' };
    return {
      kind: 'decide',
      mode: 'ideas',
      original,
      constraints: { ...constraints, meal: constraints.meal || mealForHour() },
      ideas: ['Egg Fried Rice', 'Red Lentil Soup', 'Black Bean Quesadillas'],
      pick: 'Egg Fried Rice',
      reason: 'Offer two or three concrete meal ideas and recommend one.',
    };
  }

  // “Show me the second one” after meal ideas / a shortlist, pick by ordinal, don’t invent a dish title.
  {
    const ideas = Array.isArray(previous?.ideas) ? previous.ideas.filter(Boolean) : [];
    const ordinal = softened.match(/\b(?:the\s+)?(first|second|third|1st|2nd|3rd|one|two|three|#?\s*[123])\b/i);
    const pickOrdinal = /\b(?:show|open|make|cook|try|want|pick|that|do)\b/i.test(softened) || /^(?:the\s+)?(?:first|second|third|1st|2nd|3rd)\b/i.test(softened);
    if (ideas.length && ordinal && pickOrdinal) {
      const map = {
        first: 0, '1st': 0, one: 0, '1': 0, '#1': 0,
        second: 1, '2nd': 1, two: 1, '2': 1, '#2': 1,
        third: 2, '3rd': 2, three: 2, '3': 3 - 1, '#3': 2,
      };
      const key = fold(ordinal[1]).replace(/\s+/g, '');
      const idx = map[key];
      if (idx != null && ideas[idx]) {
        return {
          kind: 'recipe',
          original,
          dish: tidyDish(ideas[idx]),
          constraints: priorConstraints,
          ideas,
          pick: ideas[idx],
          reason: `Opening the ${ordinal[1]} idea from the shortlist.`,
        };
      }
    }
  }

  // After a shortlist is already on the table, walk / start / name the dish → cook it, don’t re-pitch.
  if (previous?.mode === 'surprise' || previous?.mode === 'ideas' || previous?.kind === 'narrow' || previous?.kind === 'recipe') {
    if (isWalkThrough(original) || isWalkThrough(softened) || isWalkThrough(addressed)) {
      return {
        kind: 'guide',
        original,
        constraints: priorConstraints,
        reason: 'Start walking the dish already in play.',
      };
    }
  }

  // Preference chip answers while clarifying, never when we already recommended (surprise).
  const clarifying = ['ask', 'ask_guests', 'ask_time', 'ask_cuisine', 'ask_meal'].includes(previous?.mode);
  if (clarifying) {
    const t = fold(softened);
    if (/^(?:choose (?:a )?cuisine|a cuisine|cuisine)$/.test(t)) {
      return { kind: 'decide', mode: 'ask_cuisine', original, constraints: priorConstraints, reason: 'Ask which cuisine or country.' };
    }
    if (/^(?:choose (?:a )?meal|a meal|meal type|meal)$/.test(t)) {
      return { kind: 'decide', mode: 'ask_meal', original, constraints: priorConstraints, reason: 'Ask which meal.' };
    }
    // “Six, and they love African food” / “just for me” / time answers.
    const guests = parseGuestDetails(softened, priorConstraints);
    if (
      previous.mode === 'ask_guests'
      || guests.guests
      || /^(?:just (?:me|myself|for me)|for (?:two|myself)|date night|family)\b/.test(t)
      || (hasConstraintSignal(softened) && previous.mode === 'ask')
      || /\b(?:tired|tire|easy|simple|quick|comfort)\b/.test(t)
    ) {
      const constraints = parseConstraints(softened, guests);
      if (/just (?:me|myself|for me)\b/.test(t)) constraints.guests = 1;
      if (/\bdate night\b/.test(t)) { constraints.guests = constraints.guests || 2; constraints.occasion = 'date'; }
      if (/\bfamily\b/.test(t)) constraints.occasion = constraints.occasion || 'family';
      if (/\b(?:tired|tire|easy|simple|quick|comfort|long day)\b/.test(t)) {
        constraints.mood = 'quick';
        constraints.minutes = constraints.minutes || QUICK_MINUTES;
      }
      if (isSurpriseAsk(softened)) {
        return {
          kind: 'decide',
          mode: 'surprise',
          original,
          constraints: { ...constraints, meal: constraints.meal || mealForHour() },
          reason: 'Surprise, stop clarifying and recommend.',
        };
      }
      return {
        kind: 'decide',
        mode: 'surprise',
        original,
        constraints: { ...constraints, meal: constraints.meal || mealForHour() },
        reason: 'Continue the plan with remembered guest/occasion details.',
      };
    }
  }

  // A constrained craving without a named dish (“Something Cameroonian and quick”).
  // Category asks (“I want an Italian soup”) keep recommend_category below — do not collapse to surprise.
  if (hasConstraintSignal(softened) && !/\bhow (?:do|can|to)\b/i.test(softened) && !isDraftAsk(softened)) {
    const probe = interpretCookingRequest(original, previous?.cooking || null);
    const named = tidyDish(probe.dish || '');
    if (probe.intent !== 'recommend_category' && (!named || probe.intent === 'suggest')) {
      const constraints = parseGuestDetails(softened, parseConstraints(softened, priorConstraints));
      if (constraintsActive(constraints)) {
        return {
          kind: previous && ['decide', 'narrow', 'suggest'].includes(previous.kind) ? 'narrow' : 'decide',
          mode: 'surprise',
          original,
          constraints: { ...constraints, meal: constraints.meal || mealForHour() },
          cooking: probe,
          reason: 'Choosing a few dishes that match those preferences.',
        };
      }
    }
  }

  // Named dish / technique / foods, reuse cooking-intent (same as Explore search semantics).
  const cooking = interpretCookingRequest(softened, previous?.cooking || null);
  if (cooking.intent === 'general') {
    return {
      kind: 'chat',
      mode: 'general',
      original,
      constraints: priorConstraints,
      line: 'That’s not a recipe request, so I won’t look up a dish for it.',
      reason: cooking.reason,
    };
  }
  if (cooking.intent === 'technique') {
    return {
      kind: 'chat',
      mode: 'technique',
      original,
      technique: cooking.technique,
      line: cooking.reason,
      constraints: priorConstraints,
      reason: 'Technique explanation from the written guide, not a recipe lookup.',
    };
  }
  if (cooking.intent === 'social') {
    return { kind: 'chat', original, constraints: priorConstraints, reason: cooking.reason };
  }
  if (cooking.intent === 'pantry') {
    return { kind: 'pantry', original, constraints: priorConstraints, reason: cooking.reason };
  }
  // “I have chicken, tomatoes, and rice”, plan from foods, do not invent a dish title from the sentence.
  if ((cooking.required || []).length && !tidyDish(cooking.dish || '')) {
    const constraints = parseConstraints(softened, {
      ...priorConstraints,
      required: uniqueList([...(priorConstraints.required || []), ...(cooking.required || [])]),
      meal: cooking.meal || priorConstraints.meal || mealForHour(),
      minutes: cooking.minutes || priorConstraints.minutes || null,
      country: cooking.country || priorConstraints.country || '',
      countryName: cooking.countryName || priorConstraints.countryName || '',
    });
    return {
      kind: 'decide',
      mode: 'surprise',
      original,
      constraints,
      cooking,
      reason: 'Planning from the foods you named.',
    };
  }
  if (cooking.intent === 'suggest' || cooking.intent === 'recommend_category') {
    const place = cuisinePlace(softened) || cuisinePlace(original);
    const constraints = parseConstraints(softened, {
      ...priorConstraints,
      meal: cooking.meal || priorConstraints.meal || '',
      country: cooking.country || place?.code || priorConstraints.country || '',
      countryName: cooking.countryName || place?.name || priorConstraints.countryName || '',
      minutes: cooking.minutes || priorConstraints.minutes || null,
      mood: cooking.mood || priorConstraints.mood || '',
    });
    const italianSoup = cooking.category === 'soup' && /ital/i.test(`${constraints.countryName || ''} ${constraints.country || ''} ${softened}`);
    return {
      kind: cooking.intent === 'recommend_category' ? 'recommend_category' : 'decide',
      mode: cooking.intent === 'recommend_category' ? 'category' : 'surprise',
      original,
      constraints,
      cooking,
      category: cooking.category,
      categoryLabel: cooking.categoryLabel,
      ideas: italianSoup ? ['Pasta e fagioli', 'Minestrone', 'Tortellini in brodo'] : undefined,
      pick: italianSoup ? 'Pasta e fagioli' : undefined,
      reason: cooking.reason,
    };
  }
  if (cooking.intent === 'refuse' || cooking.intent === 'contradiction' || cooking.intent === 'clarify' || cooking.intent === 'empty') {
    return { kind: cooking.intent, original, constraints: priorConstraints, cooking, reason: cooking.reason };
  }

  const dish = tidyDish(cooking.dish || '');
  // “Help me make butternut squash soup” is spoken coaching, like a voice chat. Do not open a recipe page.
  const wantsSpokenHelp = /\b(?:help me|can you help(?: me)?|could you help(?: me)?|walk me through|talk me through)\b/i.test(softened)
    && /\b(?:make|cook|prepare)\b/i.test(softened)
    || /\bi (?:want|need|would like|'d like) to (?:make|cook|prepare)\b/i.test(softened);
  const spokenDish = dish.replace(/^(?:help me|can you help me|could you help me)\s+(?:make|cook|prepare)\s+/i, '').trim();
  if (wantsSpokenHelp && spokenDish && spokenDish.split(/\s+/).length >= 2 && !/^(?:soup|stew|salad|pasta|rice)$/i.test(spokenDish)) {
    return {
      kind: 'cook_talk',
      mode: 'speak',
      original,
      dish: spokenDish,
      constraints: priorConstraints,
      cooking: { ...cooking, dish: spokenDish },
      reason: `Spoken cooking help for ${spokenDish}. Stay in the voice chat.`,
    };
  }
  // Require clear recipe evidence, never turn unresolved banter into a dish lookup.
  const tooThin = !dish || dish.length < 2 || /^(?:x+|ok|hmm+|uh+|um+)$/i.test(dish);
  const candidate = {
    kind: 'recipe',
    original,
    dish,
    constraints: priorConstraints,
    cooking: { ...cooking, dish },
    ideas: previous?.ideas,
  };
  if (
    tooThin
    || isFakeHearDish(dish)
    || isMicCheck(dish)
    || cooking.intent === 'undecided'
    || !canDispatchRecipeLookup(original, candidate)
  ) {
    // A long food thought is still the kitchen, even when the first words never say "cook".
    // News and politics stay outside. Everything else can be answered in conversation.
    const heard = String(input || '');
    const kitchenTalk = /\b(?:cook|cooking|recipe|make|eat|eating|ate|dinner|diner|souper|lunch|breakfast|dish|meal|food|ingredient|sugar|sweet|dessert|coffee|tea|cream|creamer|donut|doughnut|diet|healthy|unhealthy|mushroom|drink|soda|juice|bread|butter|cheese|oil|fruit|vegetable|carb|calorie|snack|four)\b/i;
    if (heard.split(/\s+/).filter(Boolean).length >= 8 && !kitchenTalk.test(heard) && !(previous && previous.mode !== 'off_topic')) {
      return {
        kind: 'chat',
        mode: 'off_topic',
        original,
        constraints: priorConstraints,
        cooking,
        reason: 'No recipe intent, do not search.',
      };
    }
    return {
      kind: 'chat',
      mode: 'clarify',
      original,
      constraints: priorConstraints,
      cooking,
      reason: 'No clear recipe retrieval intent, ask once instead of searching.',
    };
  }
  return {
    kind: 'recipe',
    original,
    dish,
    constraints: parseConstraints(softened, {
      ...priorConstraints,
      meal: cooking.meal || priorConstraints.meal || '',
      country: cooking.country || priorConstraints.country || '',
      countryName: cooking.countryName || priorConstraints.countryName || '',
      minutes: cooking.minutes || priorConstraints.minutes || null,
      excluded: uniqueList([...(priorConstraints.excluded || []), ...(cooking.excluded || [])]),
      required: uniqueList([...(priorConstraints.required || []), ...(cooking.required || [])]),
      gearMissing: uniqueList([...(priorConstraints.gearMissing || []), ...(cooking.excludedGear || [])]),
      diet: cooking.diet || priorConstraints.diet || '',
    }),
    cooking: { ...cooking, dish },
    reason: `Recipe guidance for ${dish}.`,
  };
}

function uniqueList(items) {
  const seen = new Set();
  const out = [];
  for (const item of items || []) {
    const key = fold(item);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(String(item).trim());
  }
  return out;
}

/** Pull last Chef chat turn state from a message thread. */
export function priorChefChat(history = []) {
  for (let i = history.length - 1; i >= 0; i -= 1) {
    const item = history[i];
    const turn = item?.chefTurn || item?.answer?.chefTurn;
    if (turn?.kind) return turn;
    const answer = item?.answer;
    if (!answer) continue;
    if (answer.hello) return { kind: 'chat', constraints: {} };
    if (answer.pantry) return { kind: 'pantry', constraints: {} };
    if (answer.suggest || answer.category || answer.meal) {
      const prior = item?.chefTurn || item?.answer?.chefTurn || {};
      const priorConstraints = prior.constraints || {};
      return {
        kind: answer.category ? 'recommend_category' : 'decide',
        mode: 'surprise',
        constraints: {
          meal: answer.meal || priorConstraints.meal || '',
          country: answer.country || priorConstraints.country || '',
          countryName: answer.countryName || priorConstraints.countryName || '',
          mood: answer.mood || priorConstraints.mood || '',
          minutes: priorConstraints.minutes || null,
          guests: priorConstraints.guests || null,
          excluded: answer.excluded || priorConstraints.excluded || [],
          excludedIds: priorConstraints.excludedIds || [],
        },
        cooking: { intent: answer.category ? 'recommend_category' : 'suggest', meal: answer.meal || '' },
      };
    }
  }
  return null;
}

export const DECIDE_PROMPT = 'What sounds right today?';
export const DECIDE_ACTIONS = [
  { label: 'Quick & easy', ask: 'Just for me and I am tired' },
  { label: 'Use my pantry', ask: 'Use my pantry' },
  { label: 'Surprise me', ask: 'Surprise me' },
];

export function decideAskGuestsLine() {
  return 'Oh, lovely! How many people are coming? We can do something impressive that won’t keep you stuck in the kitchen all evening.';
}

export function decideAskCuisineLine() {
  return 'Any country or cuisine calling you, Cameroonian, Italian, something else, or say Surprise me and I’ll pick.';
}

export function decideAskMealLine() {
  return 'Breakfast, lunch, or dinner? Or say Surprise me and I’ll choose for the time of day.';
}

export function decideAskTimeLine(constraints = {}) {
  if (constraints.when === 'tomorrow') {
    return 'How much time will you have to cook, about 30 minutes, or do you have longer to enjoy it?';
  }
  return 'How much time do you have? Are we making something quick, or do you have time to enjoy cooking?';
}

export function chatBanterLine(asked = '') {
  const t = fold(asked);
  if (/hungry/.test(t)) return hungerBanterLine;
  if (/there|ready|busy|ok|okay|well|good/.test(t)) {
    return 'Right here. Craving something specific, or want me to help you decide?';
  }
  return 'Hey, I’m here. We can chat, pick dinner, or dig into a dish whenever you’re ready.';
}
