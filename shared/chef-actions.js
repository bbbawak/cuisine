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
    args: { request: text(500) },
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
    summary: 'Move to the next or previous step in Cook Mode. Only when the cook asked to move.',
    args: { direction: { type: 'enum', values: ['next', 'back'] } },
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
};

export const ACTION_NAMES = Object.keys(ACTIONS);

function checkValue(spec, value) {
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
  const typeOf = (spec) => (spec.type === 'id' || spec.type === 'string' ? { type: 'string', ...(spec.max ? { maxLength: spec.max } : {}) } : spec.type === 'integer' ? { type: 'integer', minimum: spec.min, maximum: spec.max } : { type: 'string', enum: spec.values });
  return names.filter((name) => ACTIONS[name]).map((name) => ({
    type: 'function', name,
    description: ACTIONS[name].summary,
    parameters: { type: 'object', additionalProperties: false, properties: Object.fromEntries(Object.entries(ACTIONS[name].args).map(([key, spec]) => [key, typeOf(spec)])), required: Object.entries(ACTIONS[name].args).filter(([, spec]) => !spec.optional).map(([key]) => key) },
  }));
}
