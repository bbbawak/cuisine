import { createHash } from 'node:crypto';
import { toolDefinitions } from '../shared/chef-actions.js';
import { LIVE_TOOL_NAMES } from '../shared/live-tools.js';
import { buildChloeHandsfreeInstructions, CHLOE_LIVE_TOOL_RULES } from '../shared/chloe-handsfree.js';
import { formatLiveCookContext } from '../shared/cook-guide.js';
import { transcriptionPrompt } from '../shared/chloe-transcription.js';

/** One cook, not one minute. The realtime client secret allows up to 7200 seconds. */
export const COOK_VOICE_SECONDS = 60 * 60;

export function voiceSessionConfig(recipe, step = 0, { name = '', focus = null, mode = '', cook = null, context = null } = {}) {
  const chloe = mode === 'chloe';
  const dishHint = chloe ? transcriptionPrompt({ cuisine: context?.cuisine }) : '';
  const history = Array.isArray(context?.history) ? context.history.slice(-40)
    .filter((line) => ['user', 'assistant'].includes(line?.role) && typeof line.text === 'string')
    .map(({ role, text }) => ({ role, text: text.slice(0, 900) })) : [];
  const diet = typeof context?.diet === 'string' ? context.diet.slice(0, 2400) : '';
  const task = typeof context?.task === 'string' ? context.task.slice(0, 1600) : '';
  return {
    type: 'realtime',
    model: 'gpt-realtime',
    output_modalities: ['audio'],
    max_output_tokens: 1600,
    audio: {
      input: {
        // Chloe Mode shows the conversation as text, so both sides are transcribed.
        ...(chloe ? { transcription: { model: 'gpt-4o-mini-transcribe', ...(context?.replyLanguage === 'ht' || context?.replyLanguage === 'fr' ? {} : { language: 'en' }), ...(dishHint ? { prompt: dishHint } : {}) }, noise_reduction: { type: 'near_field' } } : {}),
        turn_detection: chloe ? {
          type: 'semantic_vad',
          // Low eagerness waits out a pause, a dish name, and her own voice.
          // The provider must not cancel playback on speech_started: the words
          // are not known yet. The client cuts in after it admits the transcript.
          eagerness: 'low',
          create_response: false,
          interrupt_response: false,
        } : {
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
      toolRules: CHLOE_LIVE_TOOL_RULES,
      cookBrief: [formatLiveCookContext(cook), diet, task ? `Current task and pending plan (context only, not confirmation): ${task}` : ''].filter(Boolean).join('\n'),
      history,
    }),
  };
}

export async function createVoiceSecret({ apiKey, accountId, recipe, step, mode = '', name = '', cook = null, context = null, fetcher = fetch }) {
  const response = await fetcher('https://api.openai.com/v1/realtime/client_secrets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'OpenAI-Safety-Identifier': createHash('sha256').update(String(accountId || 'guest')).digest('hex'),
    },
    body: JSON.stringify({
      expires_after: { anchor: 'created_at', seconds: COOK_VOICE_SECONDS },
      session: voiceSessionConfig(recipe, step, { mode, name, cook, context }),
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
