import { readCookRequest } from './cook-agent.js';
import { cuisinePlace } from './world.js';
import { foldText } from './search-text.js';
import { fitsDiet, fitsTime, fitsAvoid, canonicalAvoid, AVOID_CHOICES } from './recipe-filters.js';
import { recipeNeedsGear, recipeHasFood } from './cooking-intent.js';
import { recipeMatchKind } from './dish-identity.js';
import { recipeCountry } from './country-recipes.js';

export function mealPlanningIntent(message) {
  const text = foldText(message).replace(/^(?:hey )?chloe /, '');
  if (!/^(?:what (?:do you think )?(?:i should|we should|should i|should we|can i|could i) (?:make|cook|eat)|help me (?:decide|pick|choose) (?:what to (?:make|cook|eat)|dinner|lunch|breakfast))\b/.test(text)) return '';
  const day = text.match(/\b(?:today|tonight|tomorrow|next week|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/)?.[0];
  if (day) return day;
  // A bare "what should I cook?" means now. "...with what I have" stays with the pantry handler.
  return /^(?:what (?:do you think )?(?:i should|we should|should i|should we|can i|could i) (?:make|cook|eat)|help me (?:decide|pick|choose) what to (?:make|cook|eat))(?: (?:now|for (?:dinner|lunch|breakfast)))?$/.test(text.trim()) ? 'today' : '';
}

export function mealTaskOptions(options) {
  return (Array.isArray(options) ? options : []).filter(option => option?.id && option?.title).slice(0, 3)
    .map(({ id, title, minutes, why }) => ({ id, title, minutes, why }));
}

export function selectMealOption(message, task) {
  const options = task?.options || [];
  const text = foldText(message);
  if (!text || /\b(?:don t|do not|skip|instead of|not the)\b/.test(text)) return null;
  const ordinal = text.match(/^(?:i ll take |let s do |let s make )?(?:the )?(first|second|third)(?: one)?$/);
  if (ordinal) return options[['first', 'second', 'third'].indexOf(ordinal[1])] || null;
  const picks = options.filter(option => {
    const title = foldText(option.title);
    return text === title || text.includes(' ' + title) || text.startsWith(title + ' ');
  });
  if (picks.length === 1) return picks[0];
  const kind = text.match(/\b(?:this|that|the) (soup|stew|salad|sandwich)\b/)?.[1];
  if (!kind) return null;
  const related = options.filter(option => foldText(option.title).split(' ').includes(kind));
  return related.length === 1 ? related[0] : null;
}

export function mealTaskAllowsPreview(task, preview) {
  if (!task || !preview || preview.name !== 'update_shopping_list') return true;
  return task.recipeId === preview.recipeId && (!task.revision || task.revision === preview.recipeRevision) &&
    (!task.servings || task.servings === preview.servings);
}

export function mealFamily(title) {
  const name = foldText(title);
  return name.match(/\b(stir fry|fried rice|fried noodles|pasta|risotto|omelette|ramen|sushi)\b/)?.[0] || '';
}

function uniqueRejected(rows) {
  const seen = new Set();
  return (Array.isArray(rows) ? rows : []).filter((item) => {
    const id = String(item?.id || '');
    if (!id || seen.has(id)) return false;
    seen.add(id);
    return Boolean(item?.title);
  }).map(({ id, title }) => ({ id, title: String(title) })).slice(-18);
}

/** Cuisine label for speech / cards. Japan → Japanese. */
export function mealCuisineLabel(cuisine = '', fallback = '') {
  const name = String(cuisine || fallback || '').trim();
  if (!name) return '';
  if (/^japan$/i.test(name)) return 'Japanese';
  return name;
}

/** Compact meal phrase: "Japanese late lunch", "dinner", etc. */
export function mealDecisionLabel(task = {}) {
  const cuisine = mealCuisineLabel(task.cuisine);
  const meal = task.lateLunch ? 'late lunch' : String(task.meal || '').trim();
  return [cuisine, meal].filter(Boolean).join(' ');
}

/**
 * Honest kitchen aside after a real My Kitchen lookup.
 * stocked / unlogged = lookup succeeded; unavailable = do not claim a check.
 * @param {string} status
 * @param {{ready?: boolean, missing?: Array<{name: string} | string>}} [review]
 */
export function mealKitchenAside(status, { ready = false, missing = [] } = {}) {
  if (status === 'stocked') {
    if (ready) return ' Your logged ingredients cover it.';
    if (missing.length) {
      const names = missing.slice(0, 3).map((item) => typeof item === 'string' ? item : item.name).filter(Boolean);
      return ` Your list may need ${names.join(', ')}${missing.length > 3 ? ', and a few more items' : ''}.`;
    }
    return '';
  }
  if (status === 'unlogged') return ' There’s nothing logged in My Kitchen yet.';
  return ' I couldn’t verify your kitchen inventory.';
}

/** Welcome shortcut copy — never claim a kitchen check unless lookup succeeded with stock. */
export function welcomeKitchenLine(status, fallback = '') {
  return status === 'stocked' ? 'I checked My Kitchen. Want a meal that uses what you have?' : fallback;
}

/** Spoken / transcript line for a delegated one-dish pick.
 * @param {{task?: any, title?: string, minutes?: number|null, kitchenAside?: string, resume?: boolean, kitchenKnown?: boolean}} [params]
 */
export function mealRecommendationLine({
  task = {},
  title = '',
  minutes = null,
  kitchenAside = '',
  resume = false,
  kitchenKnown = false,
} = {}) {
  const label = mealDecisionLabel(task);
  const time = minutes ? ` It takes about ${minutes} minutes.` : '';
  const aside = resume && kitchenKnown ? '' : kitchenAside;
  const follow = resume
    ? (kitchenKnown || task.kitchenChecked
      ? ' Want me to walk you through it?'
      : ' Want me to check what you have or walk you through it?')
    : '';
  if (resume) {
    const lead = label ? `${label}, and I’ll pick this time.` : 'I’ll pick this time.';
    return `I’m here. ${lead} I’d make ${title}.${time}${aside}${follow}`.replace(/\s+/g, ' ').trim();
  }
  return `${label ? `${label}. ` : ''}I’d make ${title}.${time}${aside}${follow}`.replace(/\s+/g, ' ').trim();
}

// Parse the full compound spoken duration before any trailing unit word can be mistaken for the number.
const SMALL_NUMBERS={zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19};
const TENS={twenty:20,thirty:30,forty:40,fifty:50};
function spokenSmallNumber(raw){const text=String(raw||'').trim();if(/^\d{1,3}$/.test(text))return Number(text);const [head,tail,extra]=text.split(' ');if(extra)return null;if(head in SMALL_NUMBERS&&!tail)return SMALL_NUMBERS[head];if(head in TENS&&(!tail||tail in SMALL_NUMBERS&&SMALL_NUMBERS[tail]<10))return TENS[head]+(tail?SMALL_NUMBERS[tail]:0);return null;}
export function spokenMealMinutes(message){const text=foldText(message);if(/\b(?:half an hour|half hour)\b/.test(text))return 30;if(/\b(?:an?|one) hour and a half\b|\bone and a half hours\b/.test(text))return 90;const totalMinutes=text.match(/\b((?:twenty|thirty|forty|fifty)(?: (?:one|two|three|four|five|six|seven|eight|nine))?|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|\d{1,3}) (?:minutes?|mins?)\b/)?.[1];const n=spokenSmallNumber(totalMinutes);const hours=text.match(/\b(an?|one|two|three|four|\d) hours?\b/)?.[1];const h=hours==='a'||hours==='an'?1:spokenSmallNumber(hours);const sum=(h||0)*60+(n||0);return sum>0&&sum<=300?sum:null;}
function temporaryFoodExclusion(words){
  const hit=words.match(/^(?:also |please )?(?:i )?(?:skip|omit|leave out|leave off|hold|don t (?:add|use|include|want)|avoid|without|no|i have no|i m tired of|i am tired of) ([\p{L} ]{2,50}?)(?: (?:just |only )?(?:for tonight|for today|tonight|today|for this meal|for this dish|in this one|in this meal|this time|for now))?$/u);
  return hit?.[1]?.trim()||'';
}
function reportedAllergen(words){
  const suffix=words.match(/(?:^|\b)(?:i (?:have|ve got)|(?:one|a|my|the) [\p{L} ]{1,25}? has) (?:an? )?([\p{L} ]{2,35}) allergy(?: just tonight| today)?$/u);
  const after=words.match(/\ballergic to ([\p{L} ]{2,35}?)(?: today| tonight| just tonight)?$/u);
  const bare=words.match(/^(?:also |a |an )?([\p{L} ]{2,35}) allergy(?: just tonight| today)?$/u);
  const value=(suffix?.[1]||after?.[1]||bare?.[1]||'').trim().replace(/^(?:a|an|also) /,'');
  return value&&value.split(' ').length<=4?value:'';
}
function containsNamedExclusion(recipe,food){const name=foldText(food);const text=foldText([recipe?.title,...(recipe?.ingredients||[]).map(row=>row?.name||''),...(recipe?.steps||[])].join(' '));return recipeHasFood(recipe,food,true)||(` ${text} `).includes(` ${name} `)||(name==='mustard'&&/\bdijon\b/.test(text));}
/**
 * Persist delegated pick-one state across voice, typing, and reconnect.
 * Greeting with an active decision resumes (fresh pick), never restarts the open.
 */
export function mealDecision(message, previous, greeting = false) {
  const words = foldText(message).replace(/^(?:hey )?chloe /, '');
  const current = previous?.delegated ? previous : null;
  const pick = /\b(?:pick|choose|decide on|find me) (?:(?:a |an |my )?(?:[\p{L}]+ ){0,4}(?:meal|dinner|lunch|breakfast)(?=\b)|for (?:me|us)\b)/u.test(words)
    && !/\bpick something else\b/.test(words);
  const explicitDinner = /^plan dinner (?:for )?tonight$/.test(words);
  const exhausted = /\b(?:i m exhausted|i am exhausted|too tired to cook|no energy to cook)\b/.test(words);
  const numberWords={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12};
  const num=word=>Number(word)||numberWords[word]||null;
  // A specific dish request is a task; strip only the explicit serving/date suffix, not dish words.
  const named = words.match(/^(?:let s (?:make|cook|have)|i (?:want to|would like to) (?:make|cook)|i m (?:making|cooking)|we re (?:making|cooking)) ([\p{L} ]{2,60}?)(?: for (\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?: (?:people|servings|guests|of us))?)?(?: (tonight|today|for dinner|for lunch|for breakfast))?$/u);
  const dish = named && !/^(?:something|anything|dinner|lunch|breakfast)\b/.test(named[1]) && !cuisinePlace(named[1]) && (named[2] || named[3] || /^let s /.test(words)) ? named[1] : '';
  const correctionCount = words.match(/^(?:(?:actually |make it |make that |change it to |there will be |there are |for )?)(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?: (?:people|servings|guests|of us))(?: tonight)?$/);
  const bareCorrection = words.match(/^(?:actually |make it |make that |change it to |for )(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)$/);
  const correctedCount=num(correctionCount?.[1]||bareCorrection?.[1]||named?.[2]);
  const addedCount=words.match(/^((?:one|two|three|four|five|\d{1,2})) more (?:people|guests|person|friend|friends)(?: are coming| is coming)?$/);
  const increased=addedCount&&current?.requestedServings?current.requestedServings+num(addedCount[1]):null;
  const vegetarianCount=words.match(/\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve) (?:vegetarians|(?:people|guests|of (?:us|them)) (?:are|is) vegetarian)\b/)?.[1];
  const vegetarianGuests=num(vegetarianCount);
  const explicitCount=correctedCount || increased;
  const confirmedCount=explicitCount>=1&&explicitCount<=24?explicitCount:null;
  const wordMinutes = spokenMealMinutes(message);
  const single = /^(?:it s|it is) (?:only|just) me(?: tonight| today)?$/.test(words);
  const allergy = reportedAllergen(words);
  const exclude = allergy || temporaryFoodExclusion(words);
  const potentialAvoid = canonicalAvoid(exclude);
  const avoid = AVOID_CHOICES.some(choice=>choice.key===potentialAvoid) ? potentialAvoid : '';
  const ordinaryAvoid = exclude && !avoid && !/^(?:oven|stove|microwave|blender|time|money|problem|idea|way|thanks|thank you|please|worries|need)$/.test(exclude) ? exclude : '';
  const interruption = /^(?:hold on|pause a minute|wait a minute)(?: .*)?$/.test(words);
  const resumeTask = /^(?:okay |ok )?(?:where were we|i m back|i am back|continue(?: where we left off)?|pick up where we left off)$/.test(words);
  const recall= /^(?:what did we (?:choose|decide|settle on)|what are we making|show (?:me )?(?:the|our|my|that|this) recipe|show me)$/i.test(words);
  if(current?.natural && recall)return {...current,pauseAction:'show'};
  const returning = current && (interruption || resumeTask || (current.natural && greeting));
  if (returning) return { ...current, pauseAction: interruption ? 'pause' : 'resume' };
  if (exhausted && !current) return { delegated:true, natural:true, taskRevision:1, vegetarianGuests:null, meal:'dinner', lateLunch:false, cuisine:'',rejected:[],equipment:'',gearMissing:[],minutes:null,diets:[],avoid:[],excludedFoods:[],allergenExclusions:[],servings:null,requestedServings:null,kitchenChecked:false,resume:false,dish:'',awaitingTime:true,pauseAction:'' };
  const reject = /\b(?:same thing|pick something else|something different|don t want (?:that|this)|you keep picking|not that one)\b/.test(words);
  const lateLunch = /\b(?:late lunch|(?:2|two) (?:in the )?afternoon.{0,40}(?:why|dinner)|why.{0,40}dinner.{0,40}afternoon)\b/.test(words);
  const parsed = readCookRequest(String(message || '').replace(/’/g, "'"));
  const correction = /^actually\b/.test(words);
  const onlySkillet = /\b(?:i |we )?(?:only have|just have|have only) (?:a |one |the )?(?:skillet|frying pan)\b/.test(words);
  const cuisineWords = words.match(/^(?:no )?(?:let s (?:make|have|cook)|make it|i want) (?:something )?([\p{L} ]{2,35})$/u)?.[1];
  const cuisine = cuisineWords ? cuisinePlace(cuisineWords)?.name || ''
    : pick || correction ? parsed.place?.name || '' : '';
  // An active meal decision must not steal distinctly requested grocery, pantry, timer, plan or creator actions.
  if (current?.natural && !pick && !dish && /\b(?:grocery list|shopping list|buy|checkout|order|timer|my kitchen|pantry|receipt|photo|camera|record|post|message|save|meal plan|plan my week)\b/.test(words)) return null;
  const memoryDietOverride=current?.natural&&/^(?:ignore|don t use) my saved diet (?:for this meal|tonight|this time)$/.test(words);
  const memoryDietRestore=current?.natural&&/^use my saved diet again$/.test(words);
  const hasLimits = Boolean(memoryDietOverride||memoryDietRestore||parsed.minutes || wordMinutes || parsed.diets.length || parsed.gearMissing.length || onlySkillet || parsed.servings || confirmedCount || vegetarianGuests || single || avoid || ordinaryAvoid);
  if (!(pick || explicitDinner || dish || (current && (reject || lateLunch || cuisine || greeting || hasLimits || (correction && parsed.meal))))) return null;
  const meal = explicitDinner ? 'dinner' : named && dish ? (named[3]?.replace('for ', '') === 'lunch' ? 'lunch' : named[3]?.replace('for ', '') === 'breakfast' ? 'breakfast' : /^(?:tonight|for dinner)$/.test(named[3]||'')?'dinner':current?.meal || 'dinner') : lateLunch ? 'lunch'
    : (pick || correction) && parsed.meal ? parsed.meal : current?.meal || '';
  const equipment = onlySkillet ? 'skillet' : current?.equipment || '';
  const gearMissing = [...new Set([...(current?.gearMissing || []), ...parsed.gearMissing])];
  const bumpRejected = reject || cuisine || lateLunch || Boolean(greeting && current);
  const rejected = bumpRejected
    ? uniqueRejected([...(current?.rejected || []), ...(current?.options || [])])
    : uniqueRejected(current?.rejected || []);
  return {
    delegated: true,
    natural: Boolean(dish || current?.natural),
    taskRevision: (Number(current?.taskRevision)||0)+1,
    ignoreSavedDiet:memoryDietOverride?true:memoryDietRestore?false:Boolean(current?.ignoreSavedDiet),
    vegetarianGuests: vegetarianGuests || current?.vegetarianGuests || null,
    meal,
    lateLunch: lateLunch || (meal === 'lunch' && Boolean(current?.lateLunch)),
    cuisine: explicitDinner ? (cuisine || '') : (cuisine || current?.cuisine || ''),
    rejected,
    equipment,
    gearMissing,
    minutes: wordMinutes || parsed.minutes || current?.minutes || null,
    dish: dish || (cuisine || reject ? '' : current?.dish || ''),
    avoid: [...new Set([...(current?.avoid || []), ...(avoid ? [avoid] : [])])],
    excludedFoods: [...new Set([...(current?.excludedFoods || []), ...(ordinaryAvoid ? [ordinaryAvoid] : [])])],
    allergenExclusions: [...new Set([...(current?.allergenExclusions||[]), ...(allergy?[allergy]:[])])],
    awaitingTime: false, pauseAction: '',
    diets: [...new Set([...(current?.diets || []), ...parsed.diets, ...(vegetarianGuests?['vegetarian']:[])])],
    servings: single ? 1 : confirmedCount || parsed.servings || current?.servings || null,
    requestedServings: single ? 1 : confirmedCount || parsed.servings || current?.requestedServings || null,
    kitchenChecked: Boolean(current?.kitchenChecked),
    resume: Boolean(greeting && current),
  };
}

/** Validate actual published card data after service recommendation; never silently relax constraints. */
export function mealTaskCardMatches(task, recipe) {
  if (!recipe?.id || !recipe?.title || !Array.isArray(recipe.ingredients) || !recipe.ingredients.length || !Array.isArray(recipe.steps) || !recipe.steps.length || recipe.quality?.status === 'blocked') return false;
  if (task.meal && !recipe.meals?.includes(task.meal)) return false;
  if (task.cuisine && cuisinePlace(recipe.cuisine)?.name !== task.cuisine && recipeCountry(recipe) !== task.cuisine) return false;
  if (task.dish && !['exact','alias','variant','regional'].includes(recipeMatchKind(task.dish, recipe))) return false;
  if (!fitsTime(recipe,task.minutes) || (task.diets || []).some(diet=>!fitsDiet(recipe,diet)) || (task.avoid || []).some(food=>!fitsAvoid(recipe,food))) return false;
  if ([...(task.excludedFoods||[]),...(task.allergenExclusions||[])].some(food=>containsNamedExclusion(recipe,food))) return false;
  if ((task.gearMissing || []).some(gear=>recipeNeedsGear(recipe,gear))) return false;
  if ((task.rejected || []).some(item=>item.id===recipe.id || (mealFamily(item.title) && mealFamily(item.title)===mealFamily(recipe.title)))) return false;
  if (task.equipment === 'skillet' && (['oven','microwave','air-fryer','slow-cooker','blender'].some(gear=>recipeNeedsGear(recipe,gear)) || /\b(?:saucepan|stockpot|rice cooker|wok|pot|baking (?:dish|sheet)|tray|steamer)\b/i.test([...(recipe.equipment||[]),...recipe.steps].join(' ')))) return false;
  return true;
}

/** Apply consented memory as defaults without turning it into temporary user statements.
 * Explicit meal count/diet/cuisine always wins; saved ingredient exclusions remain conservative.
 */
export function effectiveMealTask(task, memoryState) {
  if(!task?.natural||memoryState?.memoryEnabled!==true)return {task,used:[]};
  const prefs=memoryState.memory||{},used=[];
  const effective={...task,diets:[...(task.diets||[])],avoid:[...(task.avoid||[])]};
  if(!task.ignoreSavedDiet&&prefs.diet?.value&&!effective.diets.includes(prefs.diet.value)){effective.diets.push(prefs.diet.value);used.push('diet');}
  if(prefs.avoid?.value){const keys=prefs.avoid.value.split(',').map(x=>canonicalAvoid(x.trim())).filter(key=>AVOID_CHOICES.some(choice=>choice.key===key));if(keys.length){effective.avoid=[...new Set([...effective.avoid,...keys])];used.push('ingredient exclusions');}}
  if(!task.requestedServings&&Number(prefs.household?.value)>=1&&Number(prefs.household?.value)<=24){effective.servings=Number(prefs.household.value);used.push('household size');}
  if(!task.dish&&!task.cuisine&&prefs.cuisine?.value){const place=cuisinePlace(prefs.cuisine.value);if(place){effective.cuisine=place.name;used.push('cuisine');}}
  return {task:effective,used};
}
