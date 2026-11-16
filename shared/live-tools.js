import { validateAction } from './chef-actions.js';

// What the live voice model is allowed to ask for, and how each request is carried out.
// The model only sends a function call. This file checks it against the shared action table, then:
// - "read" actions are answered by the Cuisine server from published data;
// - "device" actions run on the cook's device, and only when Cook Mode (or My Kitchen) is actually open;
// - "confirm" actions are shown to the cook as a tap, and the model is told they are NOT done.
// The result is always a small JSON object the model reads back, and a failure never claims anything changed.

export const LIVE_TOOL_NAMES = ['search_recipes', 'compare_recipe_ingredients', 'recommend_recipes', 'discover_recipes', 'get_recipe_step', 'get_my_kitchen', 'advance_step', 'create_timer', 'update_shopping_list', 'save_recipe'];

const MAX_ARGUMENTS = 2000;
const NOTHING = ' Nothing was changed.';

export function parseToolCall(event) {
  if (!event || event.type !== 'response.function_call_arguments.done') return null;
  const name = typeof event.name === 'string' ? event.name : '';
  const callId = typeof event.call_id === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(event.call_id) ? event.call_id : '';
  if (!callId) return null;
  const raw = typeof event.arguments === 'string' ? event.arguments : '';
  let args = {};
  if (raw.length > MAX_ARGUMENTS) return { callId, name, args: null, error: 'The request was too long.' };
  if (raw.trim()) { try { args = JSON.parse(raw); } catch { return { callId, name, args: null, error: 'The request could not be read.' }; } }
  return { callId, name, args };
}

// handlers: { read(name,args) -> {ok,result|error}, kitchen() -> {ok,result|error}, cooking?: { advance(direction) -> {ok,step,total}|{ok:false,error}, timer(seconds,label) -> {ok,...} }, confirm(name,args) -> boolean }
export async function runLiveTool(call, handlers, seen = new Set()) {
  if (!call) return null;
  if (seen.has(call.callId)) return null;
  seen.add(call.callId);
  const done = (output) => ({ callId: call.callId, name: call.name, output });
  if (call.args === null) return done({ ok: false, error: call.error + NOTHING });
  if (!LIVE_TOOL_NAMES.includes(call.name)) return done({ ok: false, code: 'unknown_action', error: 'That is not something Chef can do here.' + NOTHING });
  const checked = validateAction(call.name, call.args);
  if (!checked.ok) return done({ ok: false, code: checked.code, error: checked.error + NOTHING });
  try {
    if (checked.kind === 'read') {
      const out = await handlers.read(checked.name, checked.args);
      return done(out?.ok ? { ok: true, ...out.result } : { ok: false, error: out?.error || 'That could not be looked up.' });
    }
    if (checked.kind === 'device') {
      if (checked.name === 'get_my_kitchen') {
        const out = await handlers.kitchen?.();
        return done(out?.ok ? { ok: true, ...out.result } : { ok: false, error: out?.error || 'My Kitchen is not available.' });
      }
      if (!handlers.cooking) return done({ ok: false, code: 'not_cooking', error: 'Cook Mode is not open, so there is no step or timer to change. Tell the cook to open a recipe and start cooking.' + NOTHING });
      if (checked.name === 'advance_step') {
        const out = await handlers.cooking.advance(checked.args.direction);
        return done(out?.ok ? { ok: true, executed: true, ...out } : { ok: false, error: out?.error || 'The step could not be changed.' + NOTHING });
      }
      const out = await handlers.cooking.timer(checked.args.seconds, checked.args.label || '');
      return done(out?.ok ? { ok: true, executed: true, ...out, note: 'A timer on the screen does not turn off or watch your stove.' } : { ok: false, error: out?.error || 'The timer could not be started.' + NOTHING });
    }
    // confirm: the cook taps, the model waits.
    const queued = await handlers.confirm(checked.name, checked.args);
    return done(queued
      ? { ok: true, executed: false, status: 'awaiting_cook_confirmation', note: 'The cook has been asked to confirm on the screen. It is NOT done yet. Say that it waits for their tap.' }
      : { ok: false, error: 'That could not be offered to the cook.' + NOTHING });
  } catch {
    return done({ ok: false, code: 'failed', error: 'That did not work.' + NOTHING });
  }
}

// The two events that hand the result back to the model and let it speak.
export function toolReplyEvents(result) {
  return [
    { type: 'conversation.item.create', item: { type: 'function_call_output', call_id: result.callId, output: JSON.stringify(result.output).slice(0, 12000) } },
    { type: 'response.create' },
  ];
}
