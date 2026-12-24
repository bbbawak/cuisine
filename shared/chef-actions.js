// The AI Chef's action table. This is the only list of things any model, voice session or text assistant may ask for.
//
// A model's output is a request. Every request is checked here before anything runs:
// - the action must be in this table, and any other name is refused;
// - every argument must have the listed type and size, and any extra argument is refused;
// - an action is a "read" (the server answers from published data), a "device" action (it changes the cook's screen or
//   timers, so only the cook's device can run it) or a "confirm" action (it changes what the cook keeps and needs a tap).
// The model never receives database access, a query language, or a write path of its own.

const ID = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}$/;

const text = (max, { min = 1 } = {}) => ({ type: 'string', min, max });
const whole = (min, max, { optional = true } = {}) => ({ type: 'integer', min, max, optional });
const id = () => ({ type: 'id' });

export const ACTIONS = {
  search_recipes: {
    kind: 'read', needs: [],
    summary: 'Search published recipes by dish, ingredient, cuisine or country.',
    args: { query: text(120), limit: whole(1, 8), max_minutes: whole(5, 1440), cuisine: { ...text(40), optional: true } },
  },
  get_my_kitchen: {
    kind: 'device', needs: ['kitchen'], confirm: false,
    summary: 'Read the foods saved in My Kitchen on this device. Saved is not confirmed: items not updated for two weeks are flagged.',
    args: {},
  },
  compare_recipe_ingredients: {
    kind: 'read', needs: ['kitchen'],
    summary: 'Compare one recipe with My Kitchen: what is there, what is missing, how much.',
    args: { recipe_id: id(), servings: whole(1, 24) },
  },
  recommend_recipes: {
    kind: 'read', needs: [],
    summary: 'Recommend published recipes for a request. Time, meal, equipment and diet are limits; region and taste only rank.',
    args: { request: text(500), exclude_ids: { ...text(1500), optional: true }, exclude_families: { ...text(150), optional: true }, strict_cuisine: { ...text(60), optional: true }, equipment_only: { ...text(20), optional: true } },
  },
  discover_recipes: {
    kind: 'read', needs: [],
    summary: 'Look up a dish that is not published, in approved outside sources. Returns what the sources say and where. Writes no recipe.',
    args: { dish: text(120) },
  },
  get_recipe_step: {
    kind: 'read', needs: [],
    summary: 'Read one step of a published recipe with its ingredients and any written time.',
    args: { recipe_id: id(), step: { type: 'integer', min: 1, max: 80 } },
  },
  advance_step: {
    kind: 'device', needs: ['cooking'], confirm: false,
    summary: 'Move to the next or previous step in Cook Mode. Only when the cook asked to move. Pass from_step (the step number you believe is current) so a repeated or late request cannot skip a step.',
    args: { direction: { type: 'enum', values: ['next', 'back'] }, from_step: { type: 'integer', min: 1, max: 80, optional: true } },
  },
  draft_cuisine_message: {
    kind: 'device', needs: [], confirm: false,
    summary: 'Prepare a Cuisine inbox message only when asked. Ask for the recipient if missing. For dinner-ready messages use the cook’s words, or “Dinner is ready!” if they asked to tell someone dinner is ready. The cook reviews and chooses Send.',
    args: { recipient: text(40), body: text(280) },
  },
  get_pantry_expiries: {
    kind: 'device', needs: ['kitchen'], confirm: false,
    summary: 'Read saved pantry dates already passed or coming up. Date labels are not food safety determinations.',
    args: {},
  },
  get_week_plan: {
    kind: 'device', needs: [],
    summary: 'Read the real upcoming week dates and existing meals before choosing slots.',
    args: {},
  },
  suggest_week_meals: {
    kind: 'device', needs: [],
    summary: 'Suggest safe catalog meals using saved favorites, recently viewed recipes and new ideas.',
    args: { preference: { type: 'enum', values: ['mixed', 'new', 'favorites'] }, meal: { type: 'enum', values: ['breakfast', 'lunch', 'dinner'] }, max_minutes: { ...whole(5, 360), optional: true }, cuisine: { ...text(60), optional: true }, pantry_focus: { ...text(80), optional: true } },
  },
  draft_week_meals: {
    kind: 'device', needs: [], confirm: false,
    summary: 'Preview changes to the saved meal calendar. Use verified recipe IDs and the next occurrence of each weekday in the active week. The cook confirms before anything is saved. The grocery list is updated after confirmation.',
    args: { recipes: { type: 'array', min: 1, max: 7, properties: {
      recipe_id: id(), weekday: { type: 'enum', values: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] },
      meal: { type: 'enum', values: ['breakfast', 'lunch', 'dinner'] }, servings: whole(1, 24),
    } }, save_recipes: { type: 'enum', values: ['yes', 'no'] } },
  },
  plan_dinner: {
    kind: 'device', needs: [], confirm: false,
    summary: 'Create or replace a dinner schedule when the cook asks to coordinate several dishes. Ask for an unambiguous serving time. Include realistic total prep and cooking estimates, in minutes, for each dish. Starts no timers.',
    args: { hour: whole(0, 23), minute: whole(0, 59), day: { type: 'enum', values: ['today', 'tomorrow'], optional: true }, dishes: { type: 'array', min: 2, max: 6, properties: { name: text(60), minutes: whole(1, 360) } } },
  },
  get_dinner_plan: {
    kind: 'device', needs: [],
    summary: 'Read the current dinner schedule, dish status, estimated serving time and named timers.',
    args: {},
  },
  revise_dinner_plan: {
    kind: 'device', needs: [], confirm: false,
    summary: 'Change the serving time only when the cook requests it. Preserve dishes, progress and running timers.',
    args: { hour: whole(0, 23), minute: whole(0, 59), day: { type: 'enum', values: ['today', 'tomorrow'], optional: true } },
  },
  replace_dinner_dish: {
    kind: 'device', needs: [], confirm: false,
    summary: 'Replace one unstarted dinner dish only after the cook chooses the replacement. Preserves all other dishes and timers. Does not change the weekly grocery list.',
    args: { dish: text(60), name: text(60), minutes: whole(1, 360) },
  },
  update_dinner_dish: {
    kind: 'device', needs: [], confirm: false,
    summary: 'Update a named dinner dish after the cook reports progress. Use estimate with remaining_minutes for a new estimate from now or a revised duration for an unstarted dish. Timers are independent.',
    args: { dish: text(60), state: { type: 'enum', values: ['started', 'done', 'estimate'] }, remaining_minutes: { ...whole(1, 360), optional: true } },
  },
  start_dinner_timer: {
    kind: 'device', needs: [], confirm: false,
    summary: 'Start a named countdown for the active dinner plan only when the cook explicitly asks. Never start timers just because a plan was created.',
    args: { label: text(40), seconds: whole(5, 86400) },
  },
  change_dinner_timer: {
    kind: 'device', needs: [], confirm: false,
    summary: 'Change only the explicitly named running dinner timer to the requested remaining duration from now.',
    args: { label: text(40), seconds: whole(5, 86400, { optional: false }) },
  },
  cancel_dinner_timer: {
    kind: 'device', needs: [], confirm: false,
    summary: 'Cancel a running named dinner timer when the cook asks.',
    args: { label: text(40) },
  },
  create_timer: {
    kind: 'device', needs: ['cooking'], confirm: false,
    summary: 'Start a named timer on the cook\'s screen.',
    args: { seconds: { type: 'integer', min: 5, max: 86400 }, label: { ...text(40), optional: true } },
  },
  update_shopping_list: {
    kind: 'confirm', needs: [],
    summary: 'Propose adding a recipe\'s missing ingredients to the grocery list. Nothing is added until the cook approves.',
    args: { recipe_id: id(), servings: whole(1, 24) },
  },
  save_recipe: {
    kind: 'confirm', needs: [],
    summary: 'Propose saving a recipe. Nothing is saved until the cook approves.',
    args: { recipe_id: id() },
  },

  // The cooking-companion tools. They only run on the cook's device, against the cook session the app holds: the app is the
  // source of truth for the step, the timers and the evidence, never the model's memory of the conversation.
  get_cooking_session: {
    kind: 'device', needs: ['cooking'], confirm: false,
    summary: 'Read the live cook session: recipe, current step, mode, running timers, what the cook has reported, and warnings. Use it before answering about where the cook is.',
    args: {},
  },
  get_current_step: {
    kind: 'device', needs: ['cooking'], confirm: false,
    summary: 'Read the current step text and the ingredients it uses.',
    args: {},
  },
  get_recipe_ingredients: {
    kind: 'device', needs: ['cooking'], confirm: false,
    summary: 'Read the full ingredient list of the recipe being cooked, with amounts.',
    args: {},
  },
  get_readiness_criteria: {
    kind: 'device', needs: ['cooking'], confirm: false,
    summary: 'Read what this recipe step needs before it counts as ready, and the verdict from what the cook has reported so far. A photo can never prove doneness or safety.',
    args: {},
  },
  repeat_step: {
    kind: 'device', needs: ['cooking'], confirm: false,
    summary: 'Read the current step again. Changes nothing.',
    args: {},
  },
  pause_cooking: {
    kind: 'device', needs: ['cooking'], confirm: false,
    summary: 'Pause the spoken guidance only. Timers keep running and the stove is not paused.',
    args: {},
  },
  resume_cooking: {
    kind: 'device', needs: ['cooking'], confirm: false,
    summary: 'Resume the spoken guidance.',
    args: {},
  },
  get_active_timers: {
    kind: 'device', needs: ['cooking'], confirm: false,
    summary: 'Read every timer and the time left. The time comes from a stored end time, not from memory.',
    args: {},
  },
  cancel_timer: {
    kind: 'device', needs: ['cooking'], confirm: false,
    summary: 'Cancel one timer by its label. Only when the cook asked, and name which timer was cancelled.',
    args: { label: { ...text(40), optional: true } },
  },
  record_user_observation: {
    kind: 'device', needs: ['cooking'], confirm: false,
    summary: 'Record what the cook said they see, smell or feel about the food, in their own words. It is the cook\'s report, not a fact Chef verified.',
    args: { observation: text(200) },
  },
  record_temperature: {
    kind: 'device', needs: ['cooking'], confirm: false,
    summary: 'Record a thermometer reading the cook read out, with its unit, for example "165 F" or "74 C". If the unit was not said, ask first.',
    args: { reading: text(24) },
  },
  check_food_safety: {
    kind: 'device', needs: ['cooking'], confirm: false,
    summary: 'Answer a food safety question from fixed rules and this recipe. Never guess about meat, eggs, rice, or allergens.',
    args: { question: text(300) },
  },
  check_ingredient_substitution: {
    kind: 'device', needs: ['cooking'], confirm: false,
    summary: 'Look up whether the recipe lists a swap for an ingredient the cook does not have. If it lists none, say so.',
    args: { ingredient: text(60) },
  },
  suggest_recipe_adjustment: {
    kind: 'device', needs: ['cooking'], confirm: false,
    summary: 'Troubleshoot a cooking problem (too salty, too thin, burning, rice hard) with fixes grounded in this recipe. It never invents amounts, and it says when something cannot be fixed.',
    args: { problem: text(300) },
  },
  request_camera_capture: {
    kind: 'device', needs: ['cooking'], confirm: false,
    summary: 'Ask the cook to show a specific visible detail. The photo controls appear on screen. The cook chooses whether to take or pick a photo.',
    args: { subject: { ...text(80), optional: true } },
  },
  analyze_cooking_image: {
    kind: 'device', needs: ['cooking'], confirm: false,
    summary: 'Read the latest result of a photo the cook chose to share. You cannot send an image yourself: use request_camera_capture to ask for one. A photo describes what is visible and never proves doneness, safety, or the absence of allergens.',
    args: {},
  },
  finish_cooking_session: {
    kind: 'confirm', needs: ['cooking'],
    summary: 'Propose finishing the cook. Nothing ends until the cook taps Confirm on the screen.',
    args: {},
  },
};

export const ACTION_NAMES = Object.keys(ACTIONS);

function checkValue(spec, value) {
  if (spec.type === 'array') {
    if (!Array.isArray(value) || value.length < spec.min || value.length > spec.max) return { ok: false };
    const entries = [];
    for (const item of value) {
      if (!item || typeof item !== 'object' || Array.isArray(item)
        || Object.keys(item).length !== Object.keys(spec.properties).length) return { ok: false };
      const values = Object.entries(spec.properties).map(([name, child]) => [name, checkValue(child, item[name])]);
      if (values.some(([, checked]) => !checked.ok)) return { ok: false };
      entries.push(Object.fromEntries(values.map(([name, checked]) => [name, checked.value])));
    }
    return { ok: true, value: entries };
  }
  if (spec.type === 'id') return typeof value === 'string' && ID.test(value) ? { ok: true, value } : { ok: false };
  if (spec.type === 'string') {
    if (typeof value !== 'string') return { ok: false };
    const clean = value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
    return clean.length >= (spec.min ?? 1) && clean.length <= spec.max ? { ok: true, value: clean } : { ok: false };
  }
  if (spec.type === 'integer') {
    const number = typeof value === 'string' && /^\d{1,6}$/.test(value) ? Number(value) : value;
    return Number.isInteger(number) && number >= spec.min && number <= spec.max ? { ok: true, value: number } : { ok: false };
  }
  if (spec.type === 'enum') return typeof value === 'string' && spec.values.includes(value) ? { ok: true, value } : { ok: false };
  return { ok: false };
}

// -> { ok: true, name, kind, args } or { ok: false, code, error }. Never throws and never reads anything but its arguments.
export function validateAction(name, raw) {
  if (typeof name !== 'string' || !Object.prototype.hasOwnProperty.call(ACTIONS, name)) return { ok: false, code: 'unknown_action', error: 'That is not an action Chef can take.' };
  const action = ACTIONS[name];
  const given = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : raw == null ? {} : null;
  if (!given) return { ok: false, code: 'bad_arguments', error: 'The arguments must be an object.' };
  const extra = Object.keys(given).filter((key) => !Object.prototype.hasOwnProperty.call(action.args, key));
  if (extra.length) return { ok: false, code: 'bad_arguments', error: `Not allowed here: ${extra.slice(0, 3).join(', ')}.` };
  const args = {};
  for (const [key, spec] of Object.entries(action.args)) {
    const value = given[key];
    if (value === undefined || value === null || value === '') {
      if (spec.optional) continue;
      return { ok: false, code: 'bad_arguments', error: `${key} is required.` };
    }
    const checked = checkValue(spec, value);
    if (!checked.ok) return { ok: false, code: 'bad_arguments', error: `${key} is not valid.` };
    args[key] = checked.value;
  }
  return { ok: true, name, kind: action.kind, args };
}

// The function definitions a voice or text model is told about. Same table, so a model can never ask for more than the server accepts.
export function toolDefinitions(names = ACTION_NAMES) {
  const typeOf = (spec) => (spec.type === 'array' ? {
    type: 'array', minItems: spec.min, maxItems: spec.max,
    items: { type: 'object', additionalProperties: false, properties: Object.fromEntries(Object.entries(spec.properties).map(([name, child]) => [name, typeOf(child)])), required: Object.keys(spec.properties) },
  } : spec.type === 'id' || spec.type === 'string' ? { type: 'string', ...(spec.max ? { maxLength: spec.max } : {}) } : spec.type === 'integer' ? { type: 'integer', minimum: spec.min, maximum: spec.max } : { type: 'string', enum: spec.values });
  return names.filter((name) => ACTIONS[name]).map((name) => ({
    type: 'function', name,
    description: ACTIONS[name].summary,
    parameters: { type: 'object', additionalProperties: false, properties: Object.fromEntries(Object.entries(ACTIONS[name].args).map(([key, spec]) => [key, typeOf(spec)])), required: Object.entries(ACTIONS[name].args).filter(([, spec]) => !spec.optional).map(([key]) => key) },
  }));
}
