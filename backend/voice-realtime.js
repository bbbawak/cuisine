import { createHash } from 'node:crypto';
import { toolDefinitions } from '../shared/chef-actions.js';
import { LIVE_TOOL_NAMES } from '../shared/live-tools.js';
import { buildChloeHandsfreeInstructions, CHLOE_LIVE_TOOL_RULES } from '../shared/chloe-handsfree.js';
import { formatLiveCookContext } from '../shared/cook-guide.js';
import { transcriptionPrompt } from '../shared/chloe-transcription.js';

/** One cook, not one minute. The realtime client secret allows up to 7200 seconds. */
export const COOK_VOICE_SECONDS = 60 * 60;

export function voiceSessionConfig(recipe, step = 0, { name = '', focus = null, mode = '', cook = null, context = null, roomCoach = false } = {}) {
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
          // Immersive Chloe admits transcripts locally; isolated private
          // Studio coach relies on provider turn handling.
          create_response: roomCoach === true,
          interrupt_response: roomCoach === true,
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
    instructions: (context?.replyLanguage === 'ht' || context?.replyLanguage === 'fr' ? '' : 'LANGUAGE: Speak only American English. If a transcript is in another language, garbled, or not meant for you, do not answer in that language; stay quiet or ask in English. Never invent what is cooking or how long something has simmered.\n\n') + buildChloeHandsfreeInstructions({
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

// Never forward provider messages, payloads, account identifiers or tokens into
// browser errors or logs. Only classify from known codes and HTTP status.
export function voiceProviderFailure(status, payload = {}) {
  const code = String(payload?.error?.code || '');
  if (code === 'insufficient_quota' || code === 'credit_balance_too_low' || code === 'billing_hard_limit_reached') return 'voice_credit_unavailable';
  if (status === 401 || status === 403) return 'voice_authorization_failed';
  if (code === 'model_not_found' || code === 'unsupported_model') return 'voice_model_unavailable';
  if (status === 429) return 'voice_rate_limited';
  if (status === 400 || status === 422) return 'voice_request_rejected';
  return 'voice_provider_unavailable';
}

const VOICE_FAILURE_MESSAGES = Object.freeze({
  voice_credit_unavailable: 'Live voice is out of API credit. You can keep typing here.',
  voice_authorization_failed: 'Live voice configuration needs attention. You can keep typing here.',
  voice_model_unavailable: 'The voice model is unavailable. You can keep typing here.',
  voice_rate_limited: 'Voice is busy right now. Try again shortly, or keep typing.',
  voice_request_rejected: 'Live voice configuration needs attention. You can keep typing here.',
  voice_provider_unavailable: 'Live voice is temporarily unavailable. Tap to retry or keep typing.',
});

export async function createVoiceSecret({ apiKey, accountId, recipe, step, mode = '', name = '', cook = null, context = null, roomCoach = false, fetcher = fetch }) {
  let response;
  try {
    response = await fetcher('https://api.openai.com/v1/realtime/client_secrets', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'OpenAI-Safety-Identifier': createHash('sha256').update(String(accountId || 'guest')).digest('hex'),
      },
      body: JSON.stringify({
        expires_after: { anchor: 'created_at', seconds: COOK_VOICE_SECONDS },
        session: voiceSessionConfig(recipe, step, { mode, name, cook, context, roomCoach }),
      }),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw Object.assign(new Error(VOICE_FAILURE_MESSAGES.voice_provider_unavailable), { status: 503, voiceReason: 'voice_provider_unavailable', providerStatus: 0 });
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok || typeof body.value !== 'string') {
    const providerStatus = Number(response.status) || 0;
    const voiceReason = voiceProviderFailure(providerStatus, body);
    throw Object.assign(new Error(VOICE_FAILURE_MESSAGES[voiceReason]), {
      status: voiceReason === 'voice_rate_limited' ? 429 : 503, voiceReason, providerStatus,
    });
  }
  return { token: body.value, model: 'gpt-realtime', expiresAt: body.expires_at };
}
