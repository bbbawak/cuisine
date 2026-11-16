// Recipe-specific readiness. Pure functions: no model, no camera, no timer, no network.
//
// The question is never "is the dish ready?" asked of a model. Each cooking step gets a checklist of the evidence that
// would show it is ready, and the evidence the cook gave (what they tasted or saw, a thermometer reading, the time) is
// compared with that checklist.
//
// Rules this file enforces:
// - A picture is a visual observation. It can raise a verdict to "possibly ready" and never higher, and it never counts
//   as a temperature or as proof of food safety.
// - A safety temperature (poultry, ground meat, fish, whole cuts, egg dishes) is met only by a plausible thermometer reading
//   at or above the number. Color, texture, time, and a finished timer do not meet it.
// - Anything critical that is missing keeps the verdict below "ready", and the answer names the one thing to check next.
// - Every verdict has one of five names: ready, possibly_ready, not_ready, problem, insufficient_evidence.

export const VERDICTS = ['ready', 'possibly_ready', 'not_ready', 'problem', 'insufficient_evidence'];
export const VERDICT_LABEL = {
  ready: 'Ready to continue',
  possibly_ready: 'Possibly ready, confirm it',
  not_ready: 'Not ready yet',
  problem: 'Possible problem, act now',
  insufficient_evidence: 'Not enough evidence yet',
};

const COOK_VERB = /\b(?:cook|simmer|boil|fry|bake|roast|grill|steam|braise|sear|saut[eé]|reduce|toast|brown|char|poach|stew|broil|heat|warm|rest|proof|rise)\b/i;

// Minimum safe internal temperatures, from the U.S. FDA / USDA charts the app already cites. The number is the rule.
export const SAFE_TEMPS = [
  { id: 'poultry', label: 'poultry', minC: 74, minF: 165, rest: 0, re: /\b(?:chicken|turkey|duck|goose|poultry|hen|drumsticks?|wings?)\b/i },
  { id: 'ground', label: 'ground or minced meat', minC: 71, minF: 160, rest: 0, re: /\b(?:ground|minced?)\s+(?:beef|pork|lamb|veal|meat)\b|\b(?:beef|pork|lamb)\s+(?:mince|burgers?)\b|\bmeatballs?\b|\bburgers?\b|\bsausages?\b|\bmeat\s?loaf\b/i },
  { id: 'egg', label: 'a dish made with eggs', minC: 71, minF: 160, rest: 0, re: /\b(?:quiche|frittata|egg bake|egg casserole|custard|flan|baked eggs)\b/i },
  { id: 'fish', label: 'fish', minC: 63, minF: 145, rest: 0, re: /\b(?:salmon|cod|tilapia|tuna|fish|snapper|trout|haddock|halibut|mackerel|catfish|sea bass)\b/i },
  { id: 'whole', label: 'whole cuts of beef, pork, lamb, or veal', minC: 63, minF: 145, rest: 3, re: /\b(?:steaks?|pork chops?|pork loin|pork roast|roast (?:beef|pork|lamb)|lamb chops?|leg of lamb|rack of lamb|beef roast|ham|ribs?|brisket|goat|mutton)\b/i },
];

// What each kind of dish or task is judged by. `until` text from the recipe's own step is added to every cooking step.
const q = (id, question, options, extra = {}) => ({ id, question, options, critical: false, visual: false, ...extra });
const YES_NO = (yes, no, problem) => [{ id: 'yes', label: yes, effect: 'pass' }, { id: 'no', label: no, effect: 'fail' }, ...(problem ? [{ id: 'problem', label: problem, effect: 'problem' }] : [])];

const PROFILES = [
  {
    id: 'rice', re: /\brice\b(?!\s+(?:vinegar|wine|flour|noodles?|paper|milk))/i, needs: /\b(?:simmer|cook(?:ed|ing)?|steam|boil|absorb\w*|covered|tender)\b/i,
    expected: ['Grains are tender with no hard center', 'Most of the liquid is absorbed', 'Nothing is stuck or scorching on the bottom'],
    checks: [
      q('grain', 'Taste a grain. Is the center still firm?', [{ id: 'tender', label: 'Tender all the way', effect: 'pass' }, { id: 'firm', label: 'Still firm in the center', effect: 'fail' }], { critical: true }),
      q('liquid', 'How much liquid is left in the pot?', [{ id: 'absorbed', label: 'Mostly absorbed', effect: 'pass' }, { id: 'wet', label: 'Still a lot of liquid', effect: 'fail' }, { id: 'dry', label: 'Dry with the rice still firm', effect: 'fail' }], { visual: true }),
      q('stick', 'Do you smell scorching or see rice stuck and dark on the bottom?', [{ id: 'no', label: 'No', effect: 'pass' }, { id: 'yes', label: 'Yes, it is catching', effect: 'problem' }], { visual: true }),
    ],
    recovery: ['Rice firm and the pot is dry: add a small splash of hot water, cover tightly, and cook on the lowest heat for a few minutes, then taste again.', 'Rice firm with liquid left: keep it covered on low heat and check again soon.'],
  },
  {
    id: 'pasta', re: /\b(?:pasta|spaghetti|noodles?|macaroni|penne|linguine|fettuccine|rigatoni)\b/i,
    expected: ['Pasta is tender with a slight bite in the center', 'Sauce coats the pasta instead of pooling'],
    checks: [q('bite', 'Bite a piece. Is there a hard, chalky center?', [{ id: 'bite', label: 'Pleasant bite, no chalky center', effect: 'pass' }, { id: 'hard', label: 'Hard or chalky in the center', effect: 'fail' }], { critical: true })],
    recovery: ['Still hard in the center: keep it boiling and taste again in one minute.'],
  },
  {
    id: 'fried', re: /\b(?:plantains?|fritters?|doughnuts?|donuts?|puff[- ]?puff|akara|beignets?|fried)\b/i,
    expected: ['Even golden brown color on both sides', 'Soft inside, not greasy'],
    checks: [
      q('brown', 'What color is the underside?', [{ id: 'golden', label: 'Golden brown', effect: 'pass' }, { id: 'pale', label: 'Still pale', effect: 'fail' }, { id: 'dark', label: 'Dark brown or black spots', effect: 'problem' }], { visual: true }),
      q('soft', 'Press one gently. Is it soft inside?', [{ id: 'soft', label: 'Soft', effect: 'pass' }, { id: 'firm', label: 'Still firm', effect: 'fail' }]),
    ],
    recovery: ['Browning too fast: lower the heat and give the next batch more time.'],
  },
  {
    id: 'bread', re: /\b(?:bread|loaf|rolls?|buns?|dough|focaccia|baguette|bake|baking)\b/i, only: /\b(?:bread|loaf|rolls?|buns?|focaccia|baguette|dough)\b/i,
    expected: ['Crust is deep golden', 'The base sounds hollow when tapped', 'Bread is cooled before slicing'],
    checks: [
      q('crust', 'What does the crust look like?', [{ id: 'golden', label: 'Deep golden', effect: 'pass' }, { id: 'pale', label: 'Pale', effect: 'fail' }, { id: 'dark', label: 'Very dark or burnt at the edges', effect: 'problem' }], { visual: true }),
      q('hollow', 'Tap the base. Does it sound hollow?', [{ id: 'hollow', label: 'Hollow sound', effect: 'pass' }, { id: 'dull', label: 'Dull thud', effect: 'fail' }]),
    ],
    measured: { id: 'bread', label: 'the inside of the bread', minC: 93, minF: 200, safety: false, location: 'the center of the loaf' },
    recovery: ['Dull sound or pale crust: return it to the oven for a few minutes and check again.'],
  },
  {
    id: 'cake', re: /\b(?:cake|brownies?|muffins?|cupcakes?|cornbread|banana bread)\b/i,
    expected: ['A toothpick in the center comes out clean or with a few dry crumbs', 'The center is set and springs back lightly'],
    checks: [
      q('pick', 'Push a toothpick into the center. What comes out?', [{ id: 'clean', label: 'Clean or dry crumbs', effect: 'pass' }, { id: 'wet', label: 'Wet batter', effect: 'fail' }], { critical: true }),
      q('set', 'Does the center jiggle?', [{ id: 'set', label: 'Set, no jiggle', effect: 'pass' }, { id: 'jiggle', label: 'Jiggles like liquid', effect: 'fail' }], { visual: true }),
    ],
    recovery: ['Top browning but the center is wet: cover loosely with foil and bake a few more minutes, then test again.'],
  },
  {
    id: 'sauce', re: /\b(?:sauce|gravy|reduce|reduced|thicken|thickened|coats? the back of a spoon)\b/i, needs: /\b(?:reduce|reduced|thicken|thickened|coats?)\b/i,
    expected: ['Sauce coats the back of a spoon', 'It has reduced to the thickness the recipe describes'],
    checks: [q('coat', 'Dip a spoon. Does the sauce coat the back and hold a line when you run a finger through?', [{ id: 'coats', label: 'Coats and holds a line', effect: 'pass' }, { id: 'thin', label: 'Thin and runs off', effect: 'fail' }, { id: 'thick', label: 'Too thick, like paste', effect: 'problem' }], { visual: true })],
    recovery: ['Too thin: simmer uncovered a few more minutes. Too thick: stir in a small splash of the cooking liquid or water.'],
  },
  {
    id: 'onion', re: /\b(?:onions?|garlic|shallots?|saut[eé]|sweat)\b/i, only: /\b(?:onions?|shallots?|saut[eé]|sweat)\b/i,
    expected: ['Onions are soft and translucent or golden, as the recipe says', 'Nothing is burnt'],
    checks: [q('onion', 'What do the onions look like?', [{ id: 'soft', label: 'Soft and translucent or golden', effect: 'pass' }, { id: 'raw', label: 'Still white and firm', effect: 'fail' }, { id: 'burnt', label: 'Dark or bitter-smelling', effect: 'problem' }], { visual: true })],
    recovery: ['Browning too fast: lower the heat and add a splash of water.'],
  },
  {
    id: 'stew', re: /\b(?:stew|soup|curry|braise|braised|casserole|broth)\b/i, needs: /\b(?:simmer|cook(?:ed|ing)?|boil|braise|tender|until)\b/i,
    expected: ['The main ingredients are tender', 'The broth is seasoned to taste', 'It is steaming hot all the way through'],
    checks: [
      q('tender', 'Test the biggest piece of the main ingredient. Is it tender?', [{ id: 'tender', label: 'Tender', effect: 'pass' }, { id: 'firm', label: 'Still tough or firm', effect: 'fail' }], { critical: true }),
      q('taste', 'Taste the broth. Is the seasoning right?', [{ id: 'good', label: 'Seasoned well', effect: 'pass' }, { id: 'flat', label: 'Needs seasoning', effect: 'fail' }, { id: 'salty', label: 'Too salty', effect: 'problem' }]),
    ],
    recovery: ['Still firm: keep simmering gently and check again at the next timer.'],
  },
];

const DEFAULT_RECOVERY = ['If it is not there yet, keep the heat low and check again in a few minutes.'];

export const FAILURE_WORDS = [
  { id: 'burning', re: /\b(?:burn(?:t|ing|ed)?|scorch(?:ed|ing)?|char(?:red|ring)?|smok(?:e|ing|y)|acrid|black(?:ened)?|catching|sticking and dark)\b/i, label: 'burning or scorching' },
  { id: 'grease-fire', re: /\b(?:grease|oil|pan|pot|stove|kitchen|oven)\b.{0,24}\b(?:fire|flames?|on fire|ablaze)\b|\b(?:fire|flames?)\b.{0,24}\b(?:pan|pot|oil|stove|oven)\b|\bon fire\b/i, label: 'a fire', urgent: true },
];

function untilClause(text) {
  const match = String(text || '').match(/\buntil\b\s+([^.;]{3,110})/i);
  return match ? match[1].replace(/[,\s]+$/, '').trim() : '';
}

function minutesRange(text) {
  const value = String(text || '').toLowerCase().replace(/\bhalf an hour\b/g, '30 minutes').replace(/(\d+(?:\.\d+)?)\s*hours?\b/g, (_, h) => `${Number(h) * 60} minutes`);
  const found = [...value.matchAll(/(\d+(?:\.\d+)?)(?:\s*(?:to|[-–—])\s*(\d+(?:\.\d+)?))?\s*(?:minutes?|mins?)\b/g)].filter((m) => !/\bevery\s*$/.test(value.slice(0, m.index)));
  if (!found.length) return null;
  const lows = found.map((m) => Number(m[1])); const highs = found.map((m) => Number(m[2] || m[1]));
  return { minSeconds: Math.round(Math.min(...lows) * 60), maxSeconds: Math.round(Math.max(...highs) * 60) };
}

// Which safety temperature applies to this step. The step's own words come first. When the step only says "cook until done",
// the main protein of the recipe applies, because a recipe step often says "it" and the protein is in the ingredients.
export function safetyFor(recipe = {}, stepText = '') {
  const step = String(stepText || '');
  if (!COOK_VERB.test(step)) return null;
  const own = SAFE_TEMPS.find((rule) => rule.re.test(step));
  if (own) return own;
  // A step about the rice, the pasta, or the bread is judged by that food. The chicken has its own step.
  if (PROFILES.some((item) => ['rice', 'pasta', 'bread', 'cake', 'fried'].includes(item.id) && item.re.test(step))) return null;
  const pronoun = /\b(?:it|them|the meat|the protein|the pieces|the chicken|through|done|cooked)\b/i.test(step) || /\buntil\b/i.test(step);
  if (!pronoun) return null;
  const names = (recipe.ingredients || []).map((item) => `${item?.name || ''} ${item?.note || ''}`).filter((text) => !/\b(?:stock|broth|bouillon|cubes?|seasoning|spice|flavou?ring)\b/i.test(text)).join(' ; ');
  const title = String(recipe.title || '');
  return SAFE_TEMPS.find((rule) => rule.re.test(names) || rule.re.test(title)) || null;
}

// The checklist for one step. A recipe that carries its own `readiness` list for the step wins; otherwise it is derived from the
// step's words and the dish, and the result says so (`source`).
export function readinessCriteria(recipe = {}, stepIndex = 0) {
  const steps = Array.isArray(recipe.steps) ? recipe.steps : [];
  const text = String(steps[stepIndex] || '');
  const authored = Array.isArray(recipe.readiness) ? recipe.readiness[stepIndex] : null;
  const cooking = COOK_VERB.test(text);
  const base = { step: stepIndex, text, source: authored ? 'authored' : 'derived', checks: [], measured: null, timeRange: null, expected: [], recovery: [], cooking };
  if (authored && Array.isArray(authored.checks)) {
    return { ...base, expected: authored.expected || [], checks: authored.checks.slice(0, 6), measured: authored.measured || null, recovery: authored.recovery || DEFAULT_RECOVERY, timeRange: minutesRange(text) };
  }
  if (!cooking) return base;
  const hay = `${text} ${recipe.title || ''}`;
  const fits = (item) => (item.only || item.re).test(text) && (!item.needs || item.needs.test(text));
  const profile = PROFILES.find((item) => fits(item) && item.re.test(hay));
  const checks = profile ? profile.checks.map((item) => ({ ...item })) : [];
  const expected = profile ? [...profile.expected] : [];
  const until = untilClause(text);
  if (until && !profile) {
    checks.push(q('until', `The recipe says to go "until ${until}". Has it reached that?`, YES_NO('Yes, it has', 'Not yet', 'Something looks wrong'), { critical: true, visual: true }));
    expected.push(`Until ${until}`);
  } else if (until) expected.push(`Until ${until}`);
  const safety = safetyFor(recipe, text);
  let measured = safety ? { id: safety.id, label: safety.label, minC: safety.minC, minF: safety.minF, rest: safety.rest, safety: true, location: 'the thickest part, away from bone' } : profile?.measured ? { ...profile.measured } : null;
  return { ...base, expected, checks, measured, timeRange: minutesRange(text), recovery: profile?.recovery || DEFAULT_RECOVERY, profile: profile?.id || (until ? 'until' : 'general') };
}

// ----- temperatures -----

// "165", "74 C", "165°F", "seventy four celsius". Returns { value, unit } where unit may be '' when the cook did not say.
export function parseTemperature(raw) {
  const text = String(raw ?? '').toLowerCase().replace(/degrees?|°|º/g, ' ').replace(/\s+/g, ' ').trim();
  const match = text.match(/(-?\d+(?:\.\d+)?)\s*(celsius|centigrade|c|fahrenheit|f)?\b/);
  if (!match) return null;
  const unit = match[2] ? (/^c/.test(match[2]) ? 'C' : 'F') : '';
  return { value: Number(match[1]), unit };
}

export const toCelsius = (value, unit) => (unit === 'F' ? Math.round(((value - 32) * 5 / 9) * 10) / 10 : value);

// -> { ok, c, error?, needsUnit? }. A reading that cannot be food (a frozen or boiling-sugar number) is refused, not "corrected".
export function checkReading(value, unit) {
  const number = Number(value);
  if (!Number.isFinite(number)) return { ok: false, error: 'I could not read that number.' };
  if (unit !== 'C' && unit !== 'F') return { ok: false, needsUnit: true, error: 'Is that Celsius or Fahrenheit?' };
  const c = toCelsius(number, unit);
  if (c < -30 || c > 260) return { ok: false, error: `${number} degrees ${unit === 'C' ? 'Celsius' : 'Fahrenheit'} is not a reading I can use for food. Check the thermometer, and tell me the number and the unit.` };
  return { ok: true, c: Math.round(c * 10) / 10 };
}

// ----- reading what the cook said -----

const NEG = /\b(?:not|never|no longer|isn't|isnt|aren't|arent|wasn't|hasn't|hasnt|barely|nowhere near)\b/;
const has = (text, words) => words.test(text);

// "the rice is still hard" -> [{ id: 'grain', option: 'firm' }]. Only what the words clearly say. Anything else returns nothing,
// and the engine keeps asking. A negation flips a plain positive ("not tender" is firm).
export function readObservation(text, criteria) {
  const t = String(text || '').toLowerCase().replace(/[’']/g, "'");
  const out = [];
  const add = (id, option) => { if ((criteria?.checks || []).some((item) => item.id === id && item.options.some((o) => o.id === option))) out.push({ id, option }); };
  const negated = NEG.test(t);
  const hard = has(t, /\b(?:hard|firm|crunchy|chalky|raw|tough|undercooked|not cooked|uncooked)\b/);
  const soft = has(t, /\b(?:tender|soft|cooked through|fluffy|done)\b/);
  const wet = has(t, /\b(?:soupy|watery|wet|lots? of (?:water|liquid)|still (?:a lot of )?(?:water|liquid))\b/);
  const absorbed = has(t, /\b(?:absorbed|no (?:water|liquid)|dried? up|all (?:the )?(?:water|liquid) is gone)\b/);
  const profile = criteria?.profile;
  if (profile === 'rice' || /\brice|grain/.test(t)) {
    if (hard && !/\bnot (?:hard|firm)\b/.test(t)) add('grain', 'firm'); else if (soft && !negated) add('grain', 'tender'); else if (soft && negated) add('grain', 'firm');
    if (wet) add('liquid', 'wet'); else if (absorbed && !negated) add('liquid', 'absorbed');
  }
  if (profile === 'pasta') { if (hard) add('bite', 'hard'); else if (soft && !negated || /\bal dente\b/.test(t)) add('bite', 'bite'); }
  if (profile === 'cake') { if (/\b(?:toothpick|skewer|knife)\b/.test(t)) add('pick', /\b(?:clean|dry)\b/.test(t) ? 'clean' : /\b(?:wet|batter|sticky|gooey)\b/.test(t) ? 'wet' : '__'); if (/\bjiggl/.test(t)) add('set', negated ? 'set' : 'jiggle'); }
  if (profile === 'stew') { if (hard) add('tender', 'firm'); else if (soft && !negated) add('tender', 'tender'); if (/\btoo salty|over ?salted\b/.test(t)) add('taste', 'salty'); }
  if (profile === 'fried') { if (/\bgolden\b/.test(t)) add('brown', 'golden'); else if (/\bpale\b/.test(t)) add('brown', 'pale'); else if (/\b(?:dark|black|burn)/.test(t)) add('brown', 'dark'); }
  if (profile === 'sauce') { if (/\b(?:coats?|thick enough)\b/.test(t) && !negated) add('coat', 'coats'); else if (/\b(?:thin|runny|watery)\b/.test(t)) add('coat', 'thin'); else if (/\b(?:too thick|paste|gloopy)\b/.test(t)) add('coat', 'thick'); }
  if (profile === 'onion') { if (/\b(?:translucent|golden|soft)\b/.test(t) && !negated) add('onion', 'soft'); else if (/\b(?:raw|white|firm)\b/.test(t)) add('onion', 'raw'); else if (/\b(?:burnt|burning|dark|bitter)\b/.test(t)) add('onion', 'burnt'); }
  if (profile === 'bread') { if (/\bhollow\b/.test(t)) add('hollow', negated ? 'dull' : 'hollow'); if (/\bdull|thud\b/.test(t)) add('hollow', 'dull'); }
  if ((criteria?.checks || []).some((item) => item.id === 'until')) {
    if (/\b(?:yes|it has|it is there|reached|done|ready)\b/.test(t) && !negated) add('until', 'yes'); else if (/\b(?:not yet|still|no)\b/.test(t)) add('until', 'no');
  }
  const bad = FAILURE_WORDS.find((item) => item.re.test(t));
  const seen = new Set();
  return { matches: out.filter((item) => item.option !== '__' && !seen.has(item.id) && seen.add(item.id)), problem: bad ? bad.id : '', urgent: Boolean(bad?.urgent) };
}

// ----- the verdict -----

// evidence: { observations: [{ id, option, source: 'user'|'image', at }], temperatures: [{ c, at }], elapsedSeconds, timerFinished }
export function assessReadiness(criteria, evidence = {}) {
  const observations = Array.isArray(evidence.observations) ? evidence.observations : [];
  const temps = Array.isArray(evidence.temperatures) ? evidence.temperatures.filter((item) => Number.isFinite(item?.c)) : [];
  const latest = (id, sources) => observations.filter((item) => item.id === id && sources.includes(item.source || 'user')).sort((a, b) => (b.at || 0) - (a.at || 0))[0] || null;
  const reasons = [];
  const missing = [];
  const result = (verdict, extra = {}) => ({ verdict, label: VERDICT_LABEL[verdict], reasons, missing, nextQuestion: missing[0]?.question || '', recovery: [], safetyNote: '', ...extra });

  if (observations.some((item) => item.id === 'problem' || item.option === 'problem') || criteria.checks.some((item) => { const seen = latest(item.id, ['user']); return seen && item.options.find((o) => o.id === seen.option)?.effect === 'problem'; })) {
    reasons.push('You reported something going wrong.');
    return result('problem', { recovery: criteria.recovery });
  }
  if (!criteria.checks.length && !criteria.measured) {
    reasons.push('This step has no doneness check I can apply. Go by the step as written.');
    return result('possibly_ready', { nextAction: 'Follow the step as written, then move on.' });
  }

  let failed = false; let userOk = 0; let visualOk = 0; let criticalMissing = false;
  for (const check of criteria.checks) {
    const userSaw = latest(check.id, ['user']);
    const imageSaw = latest(check.id, ['image']);
    const effect = userSaw ? check.options.find((o) => o.id === userSaw.option)?.effect : null;
    if (effect === 'fail') { failed = true; reasons.push(`${check.question.replace(/\?$/, '')}: you said "${check.options.find((o) => o.id === userSaw.option)?.label.toLowerCase()}".`); continue; }
    if (effect === 'pass') { userOk += 1; continue; }
    const imageEffect = imageSaw ? check.options.find((o) => o.id === imageSaw.option)?.effect : null;
    if (imageEffect === 'pass' && check.visual) { visualOk += 1; missing.push({ id: check.id, question: `${check.question} The photo looks consistent, but please confirm it yourself.`, kind: 'confirm-visual' }); continue; }
    if (imageEffect === 'fail' && check.visual) { failed = true; reasons.push('The photo does not match what the step describes yet.'); continue; }
    if (check.critical) criticalMissing = true;
    missing.push({ id: check.id, question: check.question, kind: check.critical ? 'critical' : 'check' });
  }

  let measureOk = !criteria.measured;
  let safetyNote = '';
  if (criteria.measured) {
    const m = criteria.measured;
    const reading = temps.sort((a, b) => (b.at || 0) - (a.at || 0))[0];
    const where = `Put the thermometer in ${m.location || 'the thickest part'}.`;
    if (!reading) {
      if (m.safety) { criticalMissing = true; missing.unshift({ id: 'temperature', question: `What does your food thermometer read? ${where}`, kind: 'measure' }); }
      else missing.push({ id: 'temperature', question: `If you have a thermometer, what does it read? ${where}`, kind: 'measure-optional' });
      safetyNote = m.safety ? `Color, time, and a picture cannot show that ${m.label} is safe. It needs ${m.minC} degrees Celsius, ${m.minF} Fahrenheit${m.rest ? `, then a ${m.rest} minute rest` : ''}.` : '';
    } else if (reading.c < m.minC) {
      failed = true;
      reasons.push(`Your reading of ${reading.c} degrees Celsius is below ${m.minC} for ${m.label}. Keep cooking and measure again.`);
    } else {
      measureOk = true;
      reasons.push(`Your reading of ${reading.c} degrees Celsius meets ${m.minC} for ${m.label}.${m.rest ? ` Rest it ${m.rest} minutes before cutting.` : ''}`);
    }
  }

  const timed = criteria.timeRange;
  const early = Boolean(timed && Number.isFinite(evidence.elapsedSeconds) && evidence.elapsedSeconds < timed.minSeconds && !evidence.timerFinished);
  if (early) reasons.push('Less time has passed than the recipe says it usually needs.');

  if (failed) return result('not_ready', { recovery: criteria.recovery, safetyNote, nextAction: 'Keep it cooking on gentle heat and check again soon.' });

  const everythingConfirmed = measureOk && !criticalMissing && missing.every((item) => item.kind === 'measure-optional') && (userOk + (criteria.measured && measureOk ? 1 : 0) > 0);
  if (everythingConfirmed && !early) return result('ready', { safetyNote, nextAction: 'You can move to the next step.' });
  if (userOk + visualOk > 0 || (criteria.measured && measureOk && !criticalMissing)) {
    return result('possibly_ready', { safetyNote, nextAction: missing.length ? 'Answer the question below, then I can say more.' : 'Confirm it yourself, then continue.' });
  }
  reasons.push('I do not have evidence about this step yet.');
  return result('insufficient_evidence', { safetyNote, nextAction: 'Tell me what you see, taste, or measure.' });
}

// ----- safety questions that need a number, not a look -----

const ALLERGEN = /\ballerg|\bgluten\b|\bnut[- ]free\b|\bpeanut|\bshellfish\b|\blactose\b|\bcontain(?:s)? (?:nuts|dairy|egg|wheat|soy)|\bcross[- ]contact/i;
const SAFE_Q = /\b(?:safe|raw|undercooked|pink|cooked (?:through|enough)|done|ready|cooked|eat|thermometer|temperature|temp)\b/i;

export function foodSafetyAnswer(text, recipe = {}, stepText = '') {
  const t = String(text || '');
  if (ALLERGEN.test(t)) {
    return { kind: 'allergen', requires: null, say: 'I cannot check for allergens, and a picture cannot show them. Read the label on every packaged ingredient, and use your own allergy plan. I will not tell you something is allergen-free.' };
  }
  if (!SAFE_Q.test(t)) return null;
  const rule = safetyFor(recipe, stepText) || SAFE_TEMPS.find((item) => item.re.test(t)) || null;
  if (!rule) return { kind: 'generic', requires: null, say: 'I can not see or measure your food. Go by the signs in the recipe step, and use a food thermometer for any meat, poultry, fish, or egg dish.' };
  return { kind: 'temperature', requires: { id: rule.id, minC: rule.minC, minF: rule.minF, rest: rule.rest }, say: `For ${rule.label}, color and time do not show it is safe. Put a food thermometer in the thickest part, away from bone. It needs ${rule.minC} degrees Celsius, ${rule.minF} Fahrenheit${rule.rest ? `, then a ${rule.rest} minute rest` : ''}. Tell me the number and the unit and I will check it.` };
}
