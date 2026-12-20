/**
 * Life situations Chloe should act on, not only sympathize with.
 * A passing mood during an open cook stays on that cook.
 * Equipment and ingredient constraints stay with the existing planner.
 */

function fold(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9$'\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function readLifeCare(text, { previous = null } = {}) {
  const t = fold(text);
  if (!t) return null;
  if (previous?.kind === 'guide' || previous?.kind === 'troubleshoot') return null;
  // “Exhausted, microwave, use the spinach” is already a kitchen plan. Do not replace it.
  if (/\b(?:spinach|microwave|oven|stove|blender|air fryer)\b/.test(t)) return null;

  const dollars = t.match(/\$\s*(\d{1,4})\b/);
  const budgetTalk = /\b(?:only have|just have|until friday|can'?t afford|cannot afford|tight on money|grocery budget)\b/.test(t);
  if (budgetTalk && (dollars || /\b(?:money|budget|dollars?)\b/.test(t))) {
    return {
      kind: 'budget',
      budget: dollars ? Number(dollars[1]) : null,
      minutes: 30,
      reason: 'Tight budget. Use the pantry first. Do not invent a grocery total.',
    };
  }

  if (/\b(?:miss|homesick|grew up|back home|my (?:mother|mom|mum|grandma|grandmother))\b/.test(t)
    && /\b(?:food|cook|dish|eat|meal|cameroon|ndole|eru|koki|jollof)\b/.test(t)) {
    const cameroon = /\b(?:cameroon|ndole|eru|koki)\b/.test(t);
    return {
      kind: 'home',
      countryName: cameroon ? 'Cameroon' : '',
      ideas: cameroon ? ['Ndole', 'Eru', 'Koki'] : [],
      reason: 'Ask which dish from home, then open that catalog recipe.',
    };
  }

  if (/\b(?:never cooked|never made|first time(?: cooking)?|i'?ve never|i have never)\b/.test(t) && /\b(?:cook|chicken|before|recipe)\b/.test(t)) {
    const dish = /\bchicken\b/.test(t) ? 'chicken' : '';
    return {
      kind: 'beginner',
      dish,
      reason: dish
        ? 'First time with this food. Open the recipe and explain the first step.'
        : 'They are new to cooking. Ask what they want to make, then teach one step.',
    };
  }

  if (/\b(?:terrible day|awful day|too tired to cook|don'?t want to cook|do not want to cook|can'?t face cooking|cannot face cooking|too tired for dinner)\b/.test(t)) {
    return {
      kind: 'ease',
      minutes: 20,
      reason: 'They are worn out. Offer one easy published dish. Do not claim the pantry or invent a price.',
    };
  }
  return null;
}

export function lifeCareTurn(text, { original, priorConstraints = {}, meal = '', previous = null } = {}) {
  const care = readLifeCare(text, { previous });
  if (!care) return null;
  if (care.kind === 'home') {
    return {
      kind: 'decide',
      mode: 'home',
      original,
      ideas: care.ideas,
      constraints: { ...priorConstraints, care: 'home', countryName: care.countryName },
      reason: care.reason,
    };
  }
  if (care.kind === 'beginner' && care.dish) {
    return {
      kind: 'recipe',
      original,
      dish: care.dish,
      constraints: { ...priorConstraints, care: 'beginner' },
      reason: care.reason,
    };
  }
  if (care.kind === 'beginner') {
    return {
      kind: 'chat',
      mode: 'beginner',
      original,
      constraints: { ...priorConstraints, care: 'beginner' },
      reason: care.reason,
    };
  }
  return {
    kind: 'decide',
    mode: 'surprise',
    original,
    constraints: {
      ...priorConstraints,
      care: care.kind,
      mood: 'quick',
      minutes: care.minutes,
      budget: care.budget || null,
      meal: priorConstraints.meal || meal,
    },
    reason: care.reason,
  };
}

export function careInstruction(turn) {
  const care = turn?.constraints?.care || (turn?.mode === 'home' ? 'home' : '');
  if (care === 'ease') {
    return 'They are exhausted. Recommend one easy published dish from a tool result and say its real time. Do not claim those ingredients are at home unless the pantry context lists them. Do not invent a price or a photograph.';
  }
  if (care === 'budget') {
    return 'They have a tight budget. Do not invent a grocery total or say a meal costs a dollar amount. The catalog does not store prices. Prefer short filling meals and food already in the pantry. Any cost is unverified until a store quote exists.';
  }
  if (care === 'beginner') {
    return 'They are new to this. Explain the first step patiently: the heat, the ingredient, and how they know it is ready. Do not pile on later steps.';
  }
  if (care === 'home') {
    return 'They miss food from home. Ask which dish, then open that catalog recipe. Do not attach a photo of a different dish.';
  }
  return '';
}

export function homeCareLine(ideas = [], countryName = '') {
  if (countryName && ideas.length) {
    return `What dish reminds you most of home? ${ideas.join(', ')}, or something else? I’ll open the Cuisine recipe and we can cook it together.`;
  }
  return 'What dish reminds you most of home? Name it and I’ll open the recipe we have.';
}

export function beginnerCareLine() {
  return 'We can take it one step at a time. What do you want to cook first?';
}
