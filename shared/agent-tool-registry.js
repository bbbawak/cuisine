// Typed capability registry for Cuisine Chef / agent orchestration.
// Keep this aligned with backend/agent.js AGENT_TOOLS. The model only receives
// the OpenAI function schema; this file adds permissions, IO class, and audit notes.

/** @typedef {'read' | 'write_propose' | 'write'} IoClass */
/** @typedef {'none' | 'signed_in' | 'own_pantry' | 'own_kitchen'} Permission */

/**
 * @type {Array<{
 *   name: string,
 *   capability: string,
 *   description: string,
 *   io: IoClass,
 *   permission: Permission,
 *   timeoutMs: number,
 *   audit: boolean,
 *   status: 'implemented' | 'partial' | 'future',
 *   parameters: object,
 *   required?: string[],
 * }>}
 */
export const TOOL_REGISTRY = [
  {
    name: 'search_recipes',
    capability: 'Culinary search',
    description: 'Search published Cuisine recipes by dish, ingredient, cuisine, country or tradition.',
    io: 'read',
    permission: 'none',
    timeoutMs: 12000,
    audit: true,
    status: 'implemented',
    parameters: { type: 'object', properties: { query: { type: 'string' }, max_minutes: { type: 'integer' }, meal: { type: 'string', enum: ['breakfast', 'lunch', 'dinner'] }, diet: { type: 'string' } }, required: ['query'] },
  },
  {
    name: 'find_pantry_recipes',
    capability: 'Pantry matching',
    description: 'Rank published recipes against named foods or the saved pantry.',
    io: 'read',
    permission: 'own_pantry',
    timeoutMs: 15000,
    audit: true,
    status: 'implemented',
    parameters: { type: 'object', properties: { foods: { type: 'array', items: { type: 'string' } }, max_minutes: { type: 'integer' }, meal: { type: 'string' }, count: { type: 'integer' } } },
  },
  {
    name: 'recommend_recipes',
    capability: 'Request interpretation',
    description: 'Recommend published recipes for a natural-language cooking request.',
    io: 'read',
    permission: 'none',
    timeoutMs: 15000,
    audit: true,
    status: 'implemented',
    parameters: { type: 'object', properties: { request: { type: 'string' } }, required: ['request'] },
  },
  {
    name: 'get_recipe',
    capability: 'Recipe detail',
    description: 'Load one recipe with ingredients, steps and times.',
    io: 'read',
    permission: 'none',
    timeoutMs: 8000,
    audit: false,
    status: 'implemented',
    parameters: { type: 'object', properties: { recipe_id: { type: 'string' }, servings: { type: 'integer' } }, required: ['recipe_id'] },
  },
  {
    name: 'get_recipe_step',
    capability: 'Cooking guidance',
    description: 'Read one recipe step with ingredients and times.',
    io: 'read',
    permission: 'none',
    timeoutMs: 8000,
    audit: false,
    status: 'implemented',
    parameters: { type: 'object', properties: { recipe_id: { type: 'string' }, step: { type: 'integer' } }, required: ['recipe_id', 'step'] },
  },
  {
    name: 'check_pantry',
    capability: 'Pantry gap analysis',
    description: 'Compare a recipe with the cook’s saved pantry.',
    io: 'read',
    permission: 'own_pantry',
    timeoutMs: 10000,
    audit: true,
    status: 'implemented',
    parameters: { type: 'object', properties: { recipe_id: { type: 'string' }, servings: { type: 'integer' } }, required: ['recipe_id'] },
  },
  {
    name: 'discover_recipes',
    capability: 'Source evidence lookup',
    description: 'Look up a dish in approved outside sources. Writes no recipe.',
    io: 'read',
    permission: 'none',
    timeoutMs: 20000,
    audit: true,
    status: 'partial',
    parameters: { type: 'object', properties: { dish: { type: 'string' } }, required: ['dish'] },
  },
  {
    name: 'write_recipe',
    capability: 'AI-assisted draft',
    description: 'Write an AI recipe only when the cook explicitly asked. Labeled not kitchen-tested.',
    io: 'write',
    permission: 'signed_in',
    timeoutMs: 60000,
    audit: true,
    status: 'implemented',
    parameters: { type: 'object', properties: { dish: { type: 'string' } }, required: ['dish'] },
  },
  {
    name: 'find_cooks',
    capability: 'Community search',
    description: 'Find public cooks by name or specialty.',
    io: 'read',
    permission: 'none',
    timeoutMs: 10000,
    audit: false,
    status: 'implemented',
    parameters: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
  },
  {
    name: 'propose_grocery_additions',
    capability: 'Shopping assistance',
    description: 'Offer grocery additions; cook must approve.',
    io: 'write_propose',
    permission: 'own_kitchen',
    timeoutMs: 8000,
    audit: true,
    status: 'implemented',
    parameters: { type: 'object', properties: { recipe_id: { type: 'string' }, servings: { type: 'integer' } }, required: ['recipe_id'] },
  },
  {
    name: 'propose_save_recipe',
    capability: 'Save recipe',
    description: 'Offer to save a recipe; cook must approve.',
    io: 'write_propose',
    permission: 'signed_in',
    timeoutMs: 8000,
    audit: true,
    status: 'implemented',
    parameters: { type: 'object', properties: { recipe_id: { type: 'string' } }, required: ['recipe_id'] },
  },
  {
    name: 'propose_start_cooking',
    capability: 'Start cooking',
    description: 'Offer to open step-by-step cooking.',
    io: 'write_propose',
    permission: 'none',
    timeoutMs: 5000,
    audit: true,
    status: 'implemented',
    parameters: { type: 'object', properties: { recipe_id: { type: 'string' } }, required: ['recipe_id'] },
  },
];

export function openaiToolSchemas() {
  return TOOL_REGISTRY.map((tool) => ({
    type: 'function',
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters,
    },
  }));
}

export function toolByName(name) {
  return TOOL_REGISTRY.find((tool) => tool.name === name) || null;
}
