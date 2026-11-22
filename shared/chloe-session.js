// Per-session dialogue state for Chloe Mode.
// Small, explicit fields — not a second brain. Ask one clarifying question only when it unlocks a better suggestion.

export function emptyChloeSession(seed = {}) {
  return {
    goal: seed.goal || '',
    mood: seed.mood || '',
    constraints: { ...(seed.constraints || {}) },
    pantry: Array.isArray(seed.pantry) ? [...seed.pantry] : [],
    timeMinutes: seed.timeMinutes ?? null,
    skill: seed.skill || '',
    equipment: Array.isArray(seed.equipment) ? [...seed.equipment] : [],
    diet: seed.diet || '',
    allergies: Array.isArray(seed.allergies) ? [...seed.allergies] : [],
    location: seed.location || '',
    allergyAsked: Boolean(seed.allergyAsked),
    returnTo: seed.returnTo || null,
    visionNote: seed.visionNote || '',
    // Carried through every update: the last routed turn, the recipe being cooked, and a message
    // waiting for the cook's "yes". Rebuilding the session must not drop them.
    mealTask: seed.mealTask || null,
    activeRecipeId: seed.activeRecipeId || '',
    activeServings: seed.activeServings || null,
    activeRecipeRevision: typeof seed.activeRecipeRevision === 'string' ? seed.activeRecipeRevision : '',
    activeStep: Number.isInteger(seed.activeStep) && seed.activeStep >= 0 ? seed.activeStep : null,
    pendingGrocery: restoreGroceryPreview(seed.pendingGrocery),
    savedListId: typeof seed.savedListId === 'string' ? seed.savedListId : '',
    lastTurn: seed.lastTurn || null,
    pendingMessage: seed.pendingMessage || undefined,
  };
}

export function mergeChloeSession(prev, patch = {}) {
  const carried = { ...(prev || {}) };
  for (const key of ['mealTask', 'activeRecipeId', 'activeServings', 'activeRecipeRevision', 'activeStep', 'pendingGrocery', 'savedListId', 'lastTurn', 'pendingMessage']) {
    if (Object.hasOwn(patch, key)) carried[key] = patch[key];
  }
  const next = emptyChloeSession(carried);
  if (patch.goal != null) next.goal = String(patch.goal).slice(0, 120);
  if (patch.mood != null) next.mood = String(patch.mood).slice(0, 40);
  if (patch.constraints && typeof patch.constraints === 'object') {
    next.constraints = { ...next.constraints, ...patch.constraints };
  }
  if (Array.isArray(patch.pantry)) next.pantry = patch.pantry.slice(0, 40).map((item) => String(item).slice(0, 60));
  if (patch.timeMinutes != null) next.timeMinutes = Number(patch.timeMinutes) || null;
  if (patch.skill != null) next.skill = String(patch.skill).slice(0, 40);
  if (Array.isArray(patch.equipment)) next.equipment = patch.equipment.slice(0, 12).map((item) => String(item).slice(0, 40));
  if (patch.diet != null) next.diet = String(patch.diet).slice(0, 40);
  if (Array.isArray(patch.allergies)) next.allergies = patch.allergies.slice(0, 20).map((item) => String(item).slice(0, 40));
  if (patch.location != null) next.location = String(patch.location).slice(0, 60);
  if (patch.allergyAsked != null) next.allergyAsked = Boolean(patch.allergyAsked);
  if (patch.returnTo != null) next.returnTo = patch.returnTo;
  if (patch.visionNote != null) next.visionNote = String(patch.visionNote).slice(0, 500);
  return next;
}

/** One short clarifying question — only when it materially improves the next suggestion. */
export function clarifyingQuestion(session = {}) {
  const s = emptyChloeSession(session);
  if (!s.allergyAsked && !s.allergies.length && !s.diet) {
    return 'Before we start — any allergies or ingredients I should avoid?';
  }
  if (s.goal && !s.timeMinutes && /dinner|lunch|cook|meal|eat/i.test(s.goal)) {
    return 'How much time do you have — about 20 minutes, or longer?';
  }
  if ((s.constraints?.gearMissing || []).includes('oven') === false && /\bno oven|without an oven/i.test(JSON.stringify(s.constraints))) {
    return '';
  }
  return '';
}

export function shouldOfferAllergyAsk(session, utterance = '') {
  const s = emptyChloeSession(session);
  if (s.allergyAsked || s.allergies.length || s.diet) return false;
  if (/\ballerg|peanut|shellfish|gluten|dairy|nut[- ]free/i.test(utterance)) return false;
  // Ask once when committing to cook or inventing a dish.
  return /\b(?:cook|make|recipe|dinner|lunch|breakfast|surprise|write|draft)\b/i.test(utterance);
}


export function restoreGroceryPreview(value) {
  if (!value || value.name !== 'update_shopping_list' || typeof value.recipeId !== 'string'
      || !value.recipeId || !value.recipeRevision || typeof value.recipeRevision !== 'string'
      || typeof value.title !== 'string' || !Number.isInteger(value.servings)
      || value.servings < 1 || value.servings > 24 || !Array.isArray(value.missing)
      || !value.missing.length || value.missing.length > 100) return null;
  if (!value.missing.every(item => typeof item === 'string' && item.length <= 180)) return null;
  const excluded = Array.isArray(value.excluded) ? value.excluded.filter(item => typeof item === 'string').slice(0, 100) : [];
  return {
    name: 'update_shopping_list', recipeId: value.recipeId, recipeRevision: value.recipeRevision,
    title: value.title.slice(0, 200), servings: value.servings, missing: value.missing,
    excluded, pantryEmpty: value.pantryEmpty === true, unknown: Number(value.unknown) || 0,
  };
}
