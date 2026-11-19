import { createHash } from 'node:crypto';
import { toolDefinitions } from '../shared/chef-actions.js';
import { LIVE_TOOL_NAMES } from '../shared/live-tools.js';
import { buildChloeHandsfreeInstructions } from '../shared/chloe-handsfree.js';

const LIVE_TOOL_RULES = [
  'TOOL DISPATCH (Cuisine enforces this; do not invent results):',
  'Use tools for recipes, steps, pantry, and timers — never from memory.',
  'Never call a recipe search for greetings, audio checks, unfinished speech, background chatter, or a food word inside an unrelated sentence.',
  'Recipe lookup needs a clear open/how-to/show request and a resolved dish or shortlist reference.',
  'advance_step and create_timer happen on the cook screen only when the cook asked.',
  'update_shopping_list and save_recipe only ask the cook to tap Confirm, so never say they are done until a tool result says executed true.',
  'Call get_cooking_session before saying where the cook is; trust it over memory.',
  'Pass from_step to advance_step. Timers come from get_active_timers, never from your own counting.',
  'When the cook says it looks done, call get_readiness_criteria and ask the one missing question.',
  'A timer does not watch the stove, and you cannot tell doneness from a picture or a description.',
  'Chicken, poultry and ground meat need a thermometer reading — photo, colour or time cannot prove they are safe.',
  'If the cook asks for allergen-free, say you cannot check it.',
  'request_camera_capture never turns a camera on — only the cook can.',
  'suggest_recipe_adjustment for recovery; never invent amounts.',
  'If they say just answer when I ask, stay quiet until asked, but speak at once for fire, smoke or a finished timer.',
  'finish_cooking_session only asks the cook to tap Confirm.',
  'Let the cook interrupt you. Interrupt your own speech when they cut in.',
].join(' ');

export function voiceSessionConfig(recipe, step = 0, { name = '', focus = null } = {}) {
  return {
    type: 'realtime',
    model: 'gpt-realtime',
    output_modalities: ['audio'],
    max_output_tokens: 600,
    audio: {
      input: {
        turn_detection: {
          type: 'server_vad',
          threshold: 0.5,
          prefix_padding_ms: 300,
          silence_duration_ms: 900,
          create_response: true,
          interrupt_response: true,
        },
      },
      output: { voice: 'marin' },
    },
    tools: toolDefinitions(LIVE_TOOL_NAMES),
    tool_choice: 'auto',
    instructions: buildChloeHandsfreeInstructions({
      name,
      recipe,
      step,
      focus,
      toolRules: LIVE_TOOL_RULES,
    }),
  };
}

export async function createVoiceSecret({ apiKey, accountId, recipe, step, fetcher = fetch }) {
  const response = await fetcher('https://api.openai.com/v1/realtime/client_secrets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'OpenAI-Safety-Identifier': createHash('sha256').update(String(accountId || 'guest')).digest('hex'),
    },
    body: JSON.stringify({
      expires_after: { anchor: 'created_at', seconds: 60 },
      session: voiceSessionConfig(recipe, step),
    }),
    signal: AbortSignal.timeout(15000),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || typeof body.value !== 'string') {
    throw Object.assign(
      new Error(
        response.status === 429
          ? 'Live voice is busy or its usage limit has been reached. Try again shortly.'
          : 'Live voice could not connect. Please try again.',
      ),
      { status: response.status === 429 ? 429 : 503 },
    );
  }
  return { token: body.value, model: 'gpt-realtime', expiresAt: body.expires_at };
}
