import { stepReport } from './chloe-cook-progress.js';
import { cookReturnIntent } from './chloe-return.js';
import { groceryFollowUp } from './chloe-voice-gate.js';
// Spoken cook-along. One next action from what is already known.
// The same state drives the live reply and the slow-model fallback, so Chloe does not restart or switch methods.

import { softenSpeechTypos } from './chef-conversation.js';

const BUTTERNUT_ID = 'butternut-squash-soup';

function fold(text) {
  return softenSpeechTypos(String(text || '').replace(/[’]/g, "'"))
    .toLowerCase()
    .replace(/[^a-z0-9\s']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function blank(dish = '') {
  return {
    dish,
    servings: dish === 'Butternut squash soup' ? 4 : null,
    energy: '',
    skill: '',
    equipment: '',
    blender: '',
    squashForm: '',
    onion: '',
    step: 'start',
    paused: false,
    hold: '',
    situation: '',
    ideas: [],
    pick: '',
    lastSay: '',
    lastStepSay: '',
    instructedStep: '',
    confirmedStep: '',
    squashWasSoft: false,
  };
}

function readPrior(previous) {
  if (!previous || typeof previous !== 'object') return null;
  const cook = previous.cook && typeof previous.cook === 'object' ? previous.cook : null;
  if (cook && (cook.dish || cook.situation)) return { ...blank(cook.dish || ''), ...cook, dish: cook.dish || '' };
  if (previous.kind === 'cook_talk' && previous.dish) return { ...blank(previous.dish), dish: previous.dish, step: previous.step || 'start' };
  return null;
}

function isHelpMake(text) {
  return (/\b(?:help me|can you help(?: me)?|could you help(?: me)?|walk me through|talk me through)\b/.test(text) && /\b(?:make|cook|prepare|made)\b/.test(text))
    || /\bi (?:want|need|would like|d like) to (?:make|cook|prepare)\b/.test(text);
}

export function identifyGuidedDish(text) {
  const t = fold(text);
  if (/\b(?:butenu|butternut)\b/.test(t) && /\b(?:squash|soup)\b/.test(t)) return 'Butternut squash soup';
  return '';
}

function wantsOpen(text) {
  return /\bopen (?:the |a )?(?:recipe|card)\b/.test(text);
}

function wantsFull(text) {
  return /\b(?:full recipe|whole recipe|entire recipe|all the steps|write (?:the |it )?out)\b/.test(text);
}

function wantsRepeat(text) {
  return /^(?:repeat|again)$/.test(text) || /\b(?:say that again|repeat that|repeat the step|one more time)\b/.test(text);
}

function wantsSlower(text) {
  return /\b(?:slower|slow down|break it down|smaller steps?)\b/.test(text);
}

function isAdvance(text) {
  return /^(?:what now|what next|and now|next|ok now|okay now|done|it s done|its done|ready)\b/.test(text)
    || /\b(?:what now|what next|what comes next|comes next)\b/.test(text);
}

function alreadyDid(text) {
  return /\b(?:already did that|i already did|done that|already done)\b/.test(text);
}

function isBubbling(text) {
  return /\b(?:gently bubbling|gentle bubbles|small bubbles|bubbling)\b/.test(text);
}

function squashSoft(text) {
  return /\b(?:squash is soft|it'?s soft|it s soft|it is soft)\b/.test(text);
}

function isPause(text) {
  if (/\b(?:oven|stovetop|frozen|cubed|cubes|onion|soft|blender|bubbl|already did|what next|what now|comes next)\b/.test(text)) return false;
  return /^(?:wait|hold on|pause)\b/.test(text) || /\b(?:need to grab|grab something|be right back|give me a (?:sec|second|minute))\b/.test(text);
}

function isBack(text) {
  return /\b(?:i'?m back|i am back|ok i'?m back|okay i'?m back)\b/.test(text);
}

function isAck(text) {
  return /^(?:ok|okay|got it|alright|all right|thanks|thank you)$/.test(text);
}

function wantsSimmerMeaning(text) {
  return /\b(?:what simmer means|what does simmer|explain simmer|don'?t (?:really )?know what simmer|do not (?:really )?know what simmer|what'?s simmer|what is simmer)\b/.test(text);
}

function wantsTranslucent(text) {
  return /\b(?:translucent means|what translucent|what'?s translucent|what is translucent|what does translucent)\b/.test(text);
}

function wantsReteach(text) {
  return /\b(?:don'?t get it|do not get it|still don'?t|what do you mean)\b/.test(text);
}

function applyFacts(state, text) {
  const next = { ...state };
  if (/\b(?:no oven|without (?:an |the )?oven|don'?t (?:want|wanna) (?:to )?use the oven|do not (?:want|wanna) (?:to )?use the oven|stovetop|stove top)\b/.test(text)) {
    next.equipment = 'stovetop';
  } else if (/\b(?:use the oven|have an oven|roast it|roasting)\b/.test(text) && next.equipment !== 'stovetop') {
    next.equipment = 'oven';
  }
  if (/\bfrozen\b/.test(text) && /\b(?:cube|cubed|cubes|bag)\b/.test(text)) next.squashForm = 'frozen_cubed';
  else if (/\bfrozen\b/.test(text) && /\bsquash\b/.test(text)) next.squashForm = 'frozen_cubed';
  else if (/\b(?:already cubed|cubed|cubes|pre cut|precut|already cut)\b/.test(text)) next.squashForm = next.squashForm === 'frozen_cubed' ? 'frozen_cubed' : 'cubed';
  else if (/\bwhole\b/.test(text) && !/\bwhole recipe\b/.test(text)) next.squashForm = 'whole';
  if (/\b(?:onion(?:'s| is)? already soft|onions already soft|already soft|onion is soft|onion s soft|already softened the onion|softened the onion)\b/.test(text)) {
    next.onion = 'soft';
  }
  if (/\b(?:just me|for myself|only me|cooking for myself)\b/.test(text) || /\bit'?s just me\b/.test(text)) next.servings = 1;
  if (/\b(?:tired|exhausted)\b/.test(text)) next.energy = 'tired';
  if (/\b(?:never cooked|never made|first time|i'?ve never|i ve never|don'?t know how)\b/.test(text)) next.skill = 'beginner';
  if (/\b(?:no blender|don'?t have a blender|do not have a blender|without a blender|no immersion)\b/.test(text)) next.blender = 'none';
  return next;
}

function fullButternut(state) {
  if (state.servings === 1) {
    const mash = state.blender === 'none'
      ? 'Take it off the heat and mash it in the pot.'
      : 'Blend it smooth, or mash it in the pot if you have no blender.';
    return `For one generous bowl, estimate about a cup and a half of cubed squash, half a small onion, and about a cup of stock. Stay in one pot. Soften the onion in a little oil over medium heat until it looks glassy, add the squash and stock, and simmer until a cube mashes with a spoon. ${mash} Salt as you taste.`;
  }
  const squash = state.squashForm === 'frozen_cubed'
    ? 'about 1 kg of frozen butternut cubes'
    : state.squashForm === 'cubed'
      ? 'about 1 kg of cubed butternut'
      : 'one medium butternut squash, about 1 kg';
  const heat = state.equipment === 'stovetop'
    ? 'Stay on the stovetop.'
    : state.equipment === 'oven'
      ? 'Roast the squash at 200°C / 400°F until the edges brown, then simmer.'
      : 'Roast if you want it sweeter, or stay on the stovetop.';
  const start = state.squashForm === 'whole'
    ? 'Set the squash flat, peel it, and cube it.'
    : 'Skip peeling and cutting.';
  const finish = state.blender === 'none'
    ? 'Mash it in the pot until it is as smooth as you want, warm it back through, and salt as you taste.'
    : 'Blend until smooth, warm it back through, and salt as you taste.';
  return `For about four bowls, estimate ${squash}, one onion, and about three cups of stock. ${heat} ${start} Soften the onion in a little oil over medium heat until it turns translucent, add the squash and stock, and simmer until a cube mashes easily. ${finish}`;
}

function simmerMeaning() {
  return 'Look for small bubbles breaking the surface now and then. If the whole pot is bubbling hard, turn the heat down a little. You\'re just getting it to that gentle bubble for now.';
}

function simmerMeaningAgain() {
  return 'Picture the pot breathing. A few small bubbles, then a quiet patch. If it is rolling, the heat is too high, so turn it down a little and wait for those small bubbles again.';
}

function translucentMeaning() {
  return 'Translucent means the onion turns glassy and you can almost see light through a piece. It feels soft when you stir it, and it should not be brown yet.';
}

function stockAdd(state) {
  const cubes = state.squashForm === 'frozen_cubed' ? 'frozen squash' : 'cubed squash';
  if (state.servings === 1) {
    return `Add the ${cubes} and stock to the onion. Bring it to a gentle simmer.`;
  }
  return `Add the ${cubes} and about three cups of stock. Bring it up until you see gentle bubbles.`;
}

function softenLine(state) {
  const lead = state.squashForm === 'frozen_cubed' ? 'That saves you the chopping. ' : 'No need to peel it. ';
  if (state.pace === 'slow' || state.skill === 'beginner') {
    return `${lead}Put a little oil in the pot and set it over medium heat. Add the diced onion. It is ready when the pieces look glassy and feel soft, not brown.`;
  }
  return `${lead}Soften the diced onion in a little oil over medium heat until it turns translucent.`;
}

function restLine() {
  return 'Now let the squash soften. Check a cube after about ten minutes. It\'s ready for the next step when you can mash it against the side of the pot with a spoon.';
}

function mashCue() {
  return 'Keep the pot at a gentle simmer until a cube mashes easily with a spoon.';
}

function masherLine() {
  return 'A potato masher works. Take the pot off the heat and mash the squash right in it. You\'ll get a slightly chunky soup. If it\'s thicker than you like, stir in a splash of stock.';
}

function butternutLine(state, text, { advancing = false } = {}) {
  if (wantsFull(text)) return { say: fullButternut(state), step: state.step || 'start', aside: true };
  if (wantsOpen(text)) {
    return {
      say: 'Opening the butternut squash soup recipe. I\'ll stay with you if you want the next step out loud.',
      step: state.step || 'start',
      openHref: `/home/recipe/${BUTTERNUT_ID}`,
      recipeId: BUTTERNUT_ID,
      aside: true,
    };
  }
  if (wantsRepeat(text)) {
    return { say: state.lastStepSay || state.lastSay || 'Tell me where the pot is and I\'ll pick up there.', step: state.step, aside: true };
  }
  if (wantsSimmerMeaning(text) || (wantsReteach(text) && (state.step === 'simmer' || state.step === 'rest' || state.hold === 'explain'))) {
    const again = state.hold === 'explain' && wantsReteach(text);
    return { say: again ? simmerMeaningAgain() : simmerMeaning(), step: state.step, aside: true, hold: 'explain' };
  }
  if (wantsTranslucent(text) || (wantsReteach(text) && state.step === 'soften_onion')) {
    return { say: translucentMeaning(), step: state.step, aside: true, hold: 'explain' };
  }
  if (wantsSlower(text)) {
    state.pace = 'slow';
    if (state.step === 'soften_onion' || ((state.squashForm === 'frozen_cubed' || state.squashForm === 'cubed') && state.onion !== 'soft')) {
      return { say: 'Put a little oil in the pot over medium heat. When it loosens, add the diced onion and stir. Stop when the pieces look glassy and feel soft.', step: 'soften_onion' };
    }
    return { say: state.lastStepSay ? `Slower. ${state.lastStepSay}` : 'Tell me the part that feels fast and I\'ll split it.', step: state.step, aside: true };
  }
  if (isPause(text)) {
    return { say: 'I\'ll wait. We\'re staying on this step.', step: state.step, paused: true, aside: true };
  }

  const bubbling = isBubbling(text);
  const softSquash = squashSoft(text);
  const formKnown = Boolean(state.squashForm);
  const noOven = state.equipment === 'stovetop';
  const one = state.servings === 1;

  if (/\b(?:too|still) (?:watery|thin|runny)\b/i.test(text)) {
    return {
      say: 'Leave the lid off and simmer gently, stirring until the soup coats the back of a spoon. If you haven’t mashed the soft squash yet, press it against the side of the pot with the masher or a fork. Check the texture before adding any liquid.',
      step: state.step, aside: true,
    };
  }

  if (state.blender === 'none' && (softSquash || state.step === 'rest' || state.step === 'blend' || state.step === 'mash')) {
    return { say: masherLine(), step: 'mash' };
  }
  if (bubbling && (state.step === 'simmer' || state.onion === 'soft')) {
    return { say: restLine(), step: 'rest' };
  }
  if (isBack(text) && !bubbling) {
    const place = state.lastStepSay || 'Tell me what the pot looks like and I\'ll pick up there.';
    return { say: `Welcome back. ${place}`, step: state.step, aside: true };
  }
  if (isAck(text)) {
    return { say: 'I\'ll stay right here.', step: state.step, aside: true };
  }
  if (state.skill === 'beginner' && !formKnown && /\b(?:never|first time|don'?t know how)\b/.test(text)) {
    return {
      say: 'The skin is thin, and the round end rocks on the board, so don\'t force the knife. Is yours still whole, or already cut up?',
      step: 'ask_form',
    };
  }

  if (!formKnown) {
    if (noOven) {
      return { say: 'Stovetop it is. Is the squash whole, or already cubed?', step: 'ask_form' };
    }
    if (one && (state.step === 'start' || state.energy === 'tired')) {
      return {
        say: 'Let\'s keep it to one pot. For a generous bowl, start with about a cup and a half of cubed squash and a cup of stock. Is your squash whole or already cut up?',
        step: 'ask_form',
      };
    }
    if (state.step === 'ask_form') {
      return { say: 'I\'ll wait. Is the squash whole, or already cubed?', step: 'ask_form', aside: true };
    }
    return {
      say: 'For about four bowls, I\'d start with one medium butternut squash, one onion, and about three cups of stock. I\'d roast the squash if you have an oven for a sweeter flavor. Is yours whole or already cubed?',
      step: 'ask_form',
    };
  }

  if (state.squashForm === 'whole' && noOven && state.step !== 'prep_squash' && state.onion !== 'soft' && !advancing) {
    return {
      say: 'Stovetop it is. Slice a thin piece off the bottom so the squash sits flat, then peel it. If cutting it feels awkward, tell me before you force the knife.',
      step: 'prep_squash',
    };
  }
  if ((state.squashForm === 'frozen_cubed' || state.squashForm === 'cubed') && state.onion !== 'soft') {
    return { say: softenLine(state), step: 'soften_onion' };
  }

  const sameBreath = /\bfrozen\b/.test(text) && /\b(?:softened the onion|already soft|onion is soft)\b/.test(text);
  if ((state.squashForm === 'frozen_cubed' || state.squashForm === 'cubed') && state.onion === 'soft' && state.step !== 'simmer' && state.step !== 'rest' && state.step !== 'blend' && state.step !== 'mash') {
    const lead = sameBreath ? 'Perfect, you\'ve already done the prep that takes the most effort. ' : '';
    return { say: `${lead}${stockAdd(state)}`, step: 'simmer' };
  }
  if (state.step === 'simmer' && (advancing || bubbling)) {
    return { say: one ? restLine() : mashCue(), step: one ? 'rest' : 'blend' };
  }
  if (state.step === 'simmer') {
    return { say: state.lastStepSay || stockAdd(state), step: 'simmer', aside: true };
  }
  if (state.step === 'rest' && (advancing || softSquash)) {
    return state.blender === 'none'
      ? { say: masherLine(), step: 'mash' }
      : { say: 'Blend until it is smooth, warm it back through, and salt as you taste.', step: 'season' };
  }
  if (state.step === 'rest') {
    return { say: restLine(), step: 'rest', aside: true };
  }
  if (state.step === 'blend' || state.step === 'season' || state.step === 'mash') {
    return state.blender === 'none'
      ? { say: masherLine(), step: 'mash' }
      : { say: 'Blend until it is smooth, warm it back through, and salt as you taste.', step: 'season' };
  }
  if (state.squashForm === 'whole' && !noOven) {
    return {
      say: 'Slice a thin piece off the bottom so the squash sits flat, then peel it. If you would rather not use the oven, say so and I\'ll keep this on the stove.',
      step: 'prep_squash',
    };
  }
  return {
    say: 'For about four bowls, I\'d start with one medium butternut squash, one onion, and about three cups of stock. Is yours whole or already cubed?',
    step: 'ask_form',
  };
}

function turnFor(state, original) {
  return {
    kind: 'cook_talk',
    mode: 'speak',
    original,
    dish: state.dish,
    ideas: state.ideas || [],
    pick: state.pick || '',
    cook: state,
    reason: state.dish
      ? `Spoken step for ${state.dish}. Stay in the chat unless they ask to open the recipe.`
      : 'Spoken help from the current kitchen moment. No community action.',
  };
}

function finish(state, line, original) {
  const next = { ...state };
  next.step = line.step || state.step;
  next.updatedAt = Date.now();
  if (squashSoft(fold(original))) {
    next.squashWasSoft = true;
    next.confirmedStep = 'soften squash';
  }
  if (!line.aside) next.instructedStep = next.step;
  next.paused = Boolean(line.paused);
  next.hold = line.hold || '';
  next.lastSay = line.say;
  if (!line.aside) next.lastStepSay = line.say;
  if (line.ideas) next.ideas = line.ideas;
  if (line.pick) next.pick = line.pick;
  if (line.situation) next.situation = line.situation;
  return {
    say: line.say,
    turn: turnFor(next, original),
    openHref: line.openHref || '',
    recipeId: line.recipeId || '',
    used: line.openHref ? ['open_recipe'] : [],
  };
}

function companion(text) {
  if (/\btortillas?\b/.test(text) && /\beggs?\b/.test(text)) {
    return {
      situation: 'eggs',
      say: 'You\'re tired and it\'s just you, so one pan. Scramble two eggs in a little oil over medium heat until they just set, then fold them into one warm tortilla.',
      step: 'eggs',
    };
  }
  if (/\bdough\b/.test(text) && /\bstick/.test(text)) {
    return {
      situation: 'dough',
      say: 'Get a little oil on your hands so the dough stops grabbing the counter and your fingers. If it\'s a very wet dough, oil works better than more flour. Is this a wet dough, or a regular bread dough that should only feel tacky?',
      step: 'ask_dough',
    };
  }
  if (/\b(?:thirty nine|39)\b/.test(text) && /\bminutes?\b/.test(text)) {
    return {
      situation: 'rush',
      say: 'Thirty-nine minutes and no oven, so dinner stays on the stove. I\'d boil pasta and make a tomato sauce in the pan next to it. Start the water now. Put a salad together in the last five minutes, once the pasta is going.',
      step: 'pasta_water',
    };
  }
  if (/\beru\b/.test(text) && /\b(?:walk me through|slowly|never made|i'?ve never|i ve never)\b/.test(text)) {
    return {
      situation: 'eru',
      dish: 'Eru',
      say: 'We\'ll make the Southwest Cameroon pot: eru leaves and waterleaf, not the bitterleaf and peanut stew. The waterleaf gives the moisture, so we won\'t add a cup of stock. Are the leaves already washed and chopped, or are we starting from the bunch?',
      step: 'ask_leaves',
    };
  }
  if (/\bcabbage\b/.test(text) && /\b(?:waste|use up|what else|before i)\b/.test(text)) {
    return {
      situation: 'cabbage',
      ideas: ['garlic sauté', 'crunchy slaw', 'fried rice'],
      pick: 'garlic sauté',
      say: 'Use it tonight so it doesn\'t sit. A garlic sauté, a crunchy slaw, or fried rice if you already have leftover rice. I\'d sauté it. Which one do you want?',
      step: 'ask_cabbage',
    };
  }
  if (/\btell (?:the household|everyone|the family)\b/.test(text) && /\b(?:dinner|lunch)\b/.test(text)) {
    return {
      situation: 'household',
      say: 'Dinner at five. I can message people in your Cuisine household once I know who should get it. Nothing is sent until that message actually goes through. Who should I tell?',
      step: 'ask_who',
    };
  }
  return null;
}

function continueSituation(state, text, original) {
  if (state.situation === 'cabbage') {
    const slaw = /\b(?:slaw|second)\b/.test(text);
    const rice = /\b(?:fried rice|third)\b/.test(text);
    const saute = /\b(?:saut[eé]|first|garlic)\b/.test(text);
    if (slaw) {
      return finish({ ...state, pick: 'crunchy slaw' }, {
        say: 'Shred the cabbage thin. Toss it with a pinch of salt, a spoon of vinegar, and a little oil. It should taste bright, not soggy. Eat it within a couple of hours.',
        step: 'slaw',
        situation: 'cabbage',
        pick: 'crunchy slaw',
      }, original);
    }
    if (rice) {
      return finish({ ...state, pick: 'fried rice' }, {
        say: 'Chop the cabbage small. Stir it into the leftover rice over medium heat with a little oil until the cabbage softens and the rice is hot through.',
        step: 'rice',
        situation: 'cabbage',
        pick: 'fried rice',
      }, original);
    }
    if (saute || /\b(?:that one|the saute|saut)\b/.test(text)) {
      return finish({ ...state, pick: 'garlic sauté' }, {
        say: 'Warm a little oil in a pan over medium heat. Add the chopped cabbage and a sliced garlic clove, and stir until the edges soften and a few pieces pick up color.',
        step: 'saute',
        situation: 'cabbage',
        pick: 'garlic sauté',
      }, original);
    }
  }
  if (state.situation === 'eru' || state.dish === 'Eru') {
    if (/\b(?:washed|chopped|already cut|ready)\b/.test(text)) {
      return finish(state, {
        say: 'Put the chopped eru and waterleaf in the pot. Warm a few tablespoons of palm oil in a small pan until it clears, then pour it over the leaves. Keep the heat low and stir until the leaves wilt and look soft.',
        step: 'wilt',
        situation: 'eru',
      }, original);
    }
    if (/\b(?:bunch|scratch|not yet|haven'?t|have not)\b/.test(text)) {
      return finish(state, {
        say: 'Rinse the eru and the waterleaf under cold water until the grit is gone. Then chop them. Tell me when the leaves are clean.',
        step: 'wash',
        situation: 'eru',
      }, original);
    }
  }
  if (state.situation === 'household') {
    if (/\b(?:tell|message|text)\s+(?!the household|everyone|the family)[a-z]/.test(text)) return null;
    return finish(state, {
      say: 'I still need a name before I can message anyone. Nothing has been sent.',
      step: 'ask_who',
      situation: 'household',
      aside: true,
    }, original);
  }
  if (state.situation === 'dough' && state.step === 'ask_dough') {
    if (/\bwet\b/.test(text)) {
      return finish(state, {
        say: 'Oil your hands and the counter, and use a dough scraper if you have one. Wet dough should stay sticky. Fold it instead of adding handfuls of flour.',
        step: 'wet_dough',
        situation: 'dough',
      }, original);
    }
    if (/\b(?:regular|bread|tacky|normal)\b/.test(text)) {
      return finish(state, {
        say: 'A light dust of flour on the counter is enough. The dough should feel tacky and pull off your hand in one piece. If it smears, it still needs a minute of kneading, not a pile of flour.',
        step: 'bread_dough',
        situation: 'dough',
      }, original);
    }
  }
  return null;
}

/**
 * Next spoken step for an active cook-along or a kitchen moment Chloe can answer without a tool.
 * Returns null when this message is not part of guided cooking.
 */
export function advanceCookGuide(message, previous) {
  const text = fold(message);
  if (!text) return null;
  const prior = readPrior(previous);
  if (/^(?:hi|hello|hey)(?: chloe| chef)?$/.test(text)) {
    if (!prior?.dish || !prior.lastStepSay || prior.step === 'start') return null;
    return finish(prior, {
      say: "We're still on " + prior.dish + ". " + prior.lastStepSay,
      step: prior.step, paused: prior.paused, hold: prior.hold, aside: true,
    }, String(message || ''));
  }
  const named = identifyGuidedDish(text);
  const starting = isHelpMake(text) && Boolean(named);
  const soup = named === 'Butternut squash soup' || prior?.dish === 'Butternut squash soup';

  if (!soup) {
    const job = companion(text);
    if (job) {
      const state = { ...blank(job.dish || ''), situation: job.situation, dish: job.dish || '', ideas: job.ideas || [], pick: job.pick || '' };
      return finish(state, job, String(message || ''));
    }
    if (prior?.situation) {
      const followed = continueSituation(prior, text, String(message || ''));
      if (followed) return followed;
    }
    if (prior?.dish && prior.dish !== 'Butternut squash soup') {
      return finish(prior, {
        say: `We'll make ${prior.dish} in the chat. Are you starting from scratch, or is something already done?`,
        step: 'ask_form',
      }, String(message || ''));
    }
    return null;
  }

  let state = prior?.dish === 'Butternut squash soup' ? { ...blank(prior.dish), ...prior } : blank('Butternut squash soup');
  if (named) state.dish = named;
  if (!prior && !starting && !named) return null;
  state = applyFacts(state, text);
  const correction = prior && groceryFollowUp(message, prior.servings);
  if (correction?.kind === 'servings') {
    state.servings = correction.servings;
    return finish(state, {
      say: `I'll plan for ${state.servings} servings. If the soup is already in the pot, tell me how much you made before we change what's cooking.`,
      step: state.step, paused: state.paused, hold: state.hold, aside: true,
    }, String(message || ''));
  }
  if (alreadyDid(text)) {
    if (state.step === 'soften_onion') state.onion = 'soft';
    if (state.step === 'prep_squash' && state.squashForm === 'whole') state.squashForm = 'cubed';
  }
  const advancing = isAdvance(text) || (alreadyDid(text) && state.step === 'simmer');
  const mashed = state.step === 'mash' && (stepReport(message, 'Mash the squash') ||
    /^(?:(?:yes|yeah) )?(?:i |we )?(?:already )?(?:mashed (?:it|the squash)|did (?:that|it))(?: already)?$/.test(text));
  if (mashed) {
    state.confirmedStep = 'mash squash';
    return finish(state, { say: 'Taste the soup and adjust the seasoning. Is it ready to serve?', step: 'season' }, String(message || ''));
  }
  const line = butternutLine(state, text, { advancing });
  if (line.paused) state.paused = true;
  else state.paused = false;
  return finish(state, line, String(message || ''));
}

// A confirmed action already has a local next step. Use the same result for
// text and speech before a transport or model request can consume the turn.
export function confirmedGuideUpdate(message, previous) {
  const cook = readPrior(previous);
  if (!cook?.dish || !cook.lastStepSay || !stepReport(message, cook.lastStepSay)) return null;
  const next = advanceCookGuide(message, previous);
  if (!next?.turn?.cook?.confirmedStep || next.turn.cook.confirmedStep === cook.confirmedStep) return null;
  return next;
}

/** Facts the live model must carry. Wording stays with the model. */
export function formatLiveCookContext(cook) {
  const state = cook && typeof cook === 'object' ? cook : null;
  if (!state) return '';
  const bits = [];
  if (state.dish) bits.push(`Dish: ${state.dish}`);
  if (state.servings) bits.push(`Servings: ${state.servings}`);
  if (state.energy) bits.push(`Energy: ${state.energy}`);
  if (state.equipment) bits.push(`Equipment: ${state.equipment}`);
  if (state.squashForm) bits.push(`Ingredient form: ${state.squashForm}`);
  if (state.onion) bits.push(`Onion: ${state.onion}`);
  if (state.blender === 'none') bits.push('No blender');
  if (state.confirmedStep) bits.push(`Confirmed progress: ${state.confirmedStep}`);
  if (state.instructedStep || (state.step && state.step !== 'start')) bits.push(`Last instruction given: ${state.instructedStep || state.step}`);
  if (state.paused) bits.push('They asked you to wait on this step');
  if (Array.isArray(state.ideas) && state.ideas.length) bits.push(`You offered, in order: ${state.ideas.join(', ')}`);
  if (state.pick) bits.push(`You picked: ${state.pick}`);
  if (state.situation) bits.push(`Situation: ${state.situation}`);
  if (!bits.length) return '';
  return `${bits.join('\n')}\nCarry this forward. Apply a correction immediately. Do not restart or switch methods unless they ask.`;
}

/** True when a model reply would restart prep, switch methods, or leave the current step. */
export function guideReplyAgrees(reply, cook) {
  const said = fold(reply);
  const state = cook || {};
  if (!said) return false;
  if (state.situation === 'household') {
    return /\b(?:who|name|nothing|sent)\b/.test(said) && !/\b(?:i told|i messaged|i sent|i texted|delivered|they know)\b/.test(said);
  }
  if (state.situation === 'eggs') return /\begg/.test(said) && /\b(?:tortilla|pan)\b/.test(said);
  if (state.situation === 'dough' || state.step === 'ask_dough' || state.step === 'wet_dough' || state.step === 'bread_dough') {
    return /\b(?:dough|flour|oil)\b/.test(said);
  }
  if (state.situation === 'rush') return /\b(?:pasta|stove|water)\b/.test(said) && !/\b(?:roast|preheat|into the oven)\b/.test(said);
  if (state.situation === 'cabbage') return /\b(?:cabbage|slaw|saut|rice)\b/.test(said);
  if (state.situation === 'eru' || state.dish === 'Eru') {
    const addsStock = /\badd (?:a |the )?cup of stock\b/.test(said) && !/\b(?:won'?t|will not|do not|don'?t) add\b/.test(said);
    const swapsDish = /\b(?:use|add) (?:the )?(?:bitterleaf|peanut)\b/.test(said);
    return /\b(?:eru|waterleaf|leaves)\b/.test(said) && !addsStock && !swapsDish;
  }
  if (state.paused) {
    return /\b(?:wait|hold|stay|here)\b/.test(said) && !/\b(?:peel|add the|roast|soften the diced)\b/.test(said);
  }
  if (state.hold === 'explain') {
    return /\b(?:bubble|heat|surface|glassy|translucent|breathing)\b/.test(said) && !/\b(?:peel|four bowls|slice a thin)\b/.test(said);
  }
  if (state.servings === 1 && /\b(?:four bowls|three cups)\b/.test(said)) return false;
  if ((state.blender === 'none' || state.step === 'mash') && /\bblend until\b/.test(said)) return false;
  if (state.equipment === 'stovetop' && /\b(?:roast|oven)\b/.test(said)) return false;
  if (state.squashForm === 'frozen_cubed' || state.squashForm === 'cubed') {
    if (/\bpeel\b/.test(said) || /\bslice a thin piece\b/.test(said)) return false;
  }
  if (state.onion === 'soft' && /\bsoften the diced onion\b/.test(said)) return false;
  if (!state.squashForm && state.dish === 'Butternut squash soup' && /\bpeel\b/.test(said)) return false;
  if (state.dish === 'Butternut squash soup' && (state.step === 'ask_form' || !state.squashForm) && !/\b(?:whole|cubed|cubes|cut)\b/.test(said)) return false;
  if (state.step === 'simmer' && !/\b(?:add|stock|bubble|simmer)\b/.test(said)) return false;
  if (state.step === 'rest' && !/\b(?:minute|mash|spoon|soften)\b/.test(said)) return false;
  if (state.step === 'blend' && !/\b(?:simmer|mash|spoon|blend)\b/.test(said)) return false;
  if (state.step === 'mash' && !/\b(?:mash|masher|chunky)\b/.test(said)) return false;
  if (state.dish === 'Eru' && /\b(?:bitterleaf|peanut|cup of stock)\b/.test(said)) return false;
  return true;
}


/** Recover guided state from a transcript written before live voice saved its state. */
export function restoreCookGuide(previous, transcript = []) {
  if (previous?.cook) return previous;
  let state = null;
  for (const line of transcript.slice(-40)) {
    if (line?.role !== 'user') continue;
    const intent = cookReturnIntent(line.text);
    if (intent?.kind === 'finished' || intent?.kind === 'ended') {
      state = null;
      continue;
    }
    const guided = advanceCookGuide(line.text, state);
    if (guided) {
      const at = Date.parse(line.at || '');
      guided.turn.cook.updatedAt = Number.isFinite(at) ? at : 0;
      state = guided.turn;
    }
  }
  return state?.cook?.dish ? state : previous;
}
