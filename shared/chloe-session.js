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
    turnRevision: Number.isSafeInteger(seed.turnRevision) && seed.turnRevision >= 0 ? seed.turnRevision : 0,
    lastInputMode: seed.lastInputMode === 'voice' || seed.lastInputMode === 'text' ? seed.lastInputMode : '',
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
  for (const key of ['mealTask', 'turnRevision', 'lastInputMode', 'activeRecipeId', 'activeServings', 'activeRecipeRevision', 'activeStep', 'pendingGrocery', 'savedListId', 'lastTurn', 'pendingMessage']) {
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

/** An admitted user turn advances the same task clock for text and realtime transcripts.
 * No utterance text or provider credential is added to durable task metadata.
 */
export function beginChloeTurn(session, mode) {
  const previous=emptyChloeSession(session);
  return mergeChloeSession(previous,{turnRevision:previous.turnRevision+1,lastInputMode:mode==='voice'?'voice':'text'});
}
export function chloeTurnMatches(session, revision) {return Number.isSafeInteger(revision)&&revision===session?.turnRevision;}

/** Narrow natural single-timer interpretation. Multi-timer sentences remain on the existing timer parser. */
export function singleNamedTimerIntent(message){
 const text=String(message||'').trim().toLowerCase().replace(/^(?:hey[, ]+)?chloe[, ]+/,'').replace(/[.!?]+$/,'');
 const num={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,fifteen:15,twenty:20,thirty:30};
 const words='\\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty';
 const seconds=(count,unit)=>(Number(count)||num[count])*(unit.startsWith('m')?60:1);
 const label=(named)=>{const value=String(named||'').trim();return value&&!/^(?:a|an|the|my|another|new|kitchen)$/.test(value)?value:'Kitchen';};
 // “Set a rice timer for 10 minutes” or, with no name, “Set a timer for 10 minutes” (the Kitchen timer).
 const start=text.match(new RegExp('^(?:please )?(?:set|start) (?:a |the |another |my )?(?:([a-z][a-z -]{0,24}?) )?timer for ('+words+') (minutes?|mins?|seconds?|secs?)$'));
 if(start){const total=seconds(start[2],start[3]);return total>=5&&total<=86400?{kind:'start',label:label(start[1]),seconds:total}:null;}
 const sized=text.match(new RegExp('^(?:please )?(?:set|start) (?:a |an )?('+words+')[ -](minutes?|mins?|seconds?|secs?) (?:([a-z][a-z -]{0,24}?) )?timer$'));
 if(sized){const total=seconds(sized[1],sized[2]);return total>=5&&total<=86400?{kind:'start',label:label(sized[3]),seconds:total}:null;}
 if(/^(?:please )?(?:set|start) (?:a |the |my )?(?:([a-z][a-z -]{0,24}?) )?timer$/.test(text))return {kind:'ask',label:'Kitchen',seconds:0};
 const read=text.match(/^(?:how (?:much time|long) (?:is )?left on|how long (?:is )?left for|read) (?:the |my )?(?:([a-z][a-z -]{0,24}?) )?timer$/);
 if(read)return {kind:'read',label:label(read[1]),seconds:0};
 if(/^how (?:much time|long) is left$/.test(text))return {kind:'read',label:'Kitchen',seconds:0};
 const cancel=text.match(/^(?:please |actually )?(?:cancel|stop) (?:the |my )?(?:([a-z][a-z -]{0,24}?) )?timer$/);
 return cancel?{kind:'cancel',label:label(cancel[1]),seconds:0}:null;
}

/** A recipe-linked shopping request cannot use an older card while a correction is still being verified. */
export function pendingMealGroceryRequest(message,session){const task=session?.mealTask;if(!task?.natural||task.status!=='reading'&&!(task.status==='paused'&&!task.recipeId))return false;const text=String(message||'').toLowerCase();return /\b(?:grocery|shopping|ingredient) list\b/.test(text)&&/\b(?:this|that|it|recipe|selected|our meal)\b/.test(text)||/\b(?:price|prices|shop|buy)\b.*\b(?:for this|for that|for it|for the recipe)\b/.test(text);}
