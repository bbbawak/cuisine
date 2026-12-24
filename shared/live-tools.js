import { validateAction } from './chef-actions.js';

// What the live voice model is allowed to ask for, and how each request is carried out.
// The model only sends a function call. This file checks it against the shared action table, then:
// - "read" actions are answered by the Cuisine server from published data;
// - "device" actions run on the cook's device, and only when Cook Mode (or My Kitchen) is actually open;
// - "confirm" actions are shown to the cook as a tap, and the model is told they are NOT done.
// The result is always a small JSON object the model reads back, and a failure never claims anything changed.

// Tools that read or change the live cook session on the cook's device. One handler, `cooking.run(name, args)`, carries them out.
export const COOK_TOOLS = ['get_cooking_session', 'get_current_step', 'get_recipe_ingredients', 'get_readiness_criteria', 'repeat_step', 'pause_cooking', 'resume_cooking', 'get_active_timers', 'cancel_timer', 'record_user_observation', 'record_temperature', 'check_food_safety', 'check_ingredient_substitution', 'suggest_recipe_adjustment', 'request_camera_capture', 'analyze_cooking_image', 'finish_cooking_session'];

export const DINNER_TOOLS = ['plan_dinner', 'get_dinner_plan', 'update_dinner_dish', 'revise_dinner_plan', 'replace_dinner_dish', 'start_dinner_timer', 'change_dinner_timer', 'cancel_dinner_timer'];

export const LIVE_TOOL_NAMES = ['search_recipes', 'compare_recipe_ingredients', 'recommend_recipes', 'discover_recipes', 'get_recipe_step', 'get_my_kitchen', 'advance_step', 'create_timer', 'update_shopping_list', 'save_recipe', 'draft_cuisine_message', 'get_pantry_expiries', 'get_week_plan', 'suggest_week_meals', 'draft_week_meals', ...COOK_TOOLS, ...DINNER_TOOLS];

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

// Argument events may arrive before a response is cancelled by an interruption.
export function completedVoiceCalls(event) {
  if (event?.type !== 'response.done' || event.response?.status !== 'completed' || !Array.isArray(event.response.output)) return [];
  return event.response.output
    .filter((item) => item?.type === 'function_call')
    .map((item) => parseToolCall({ ...item, type: 'response.function_call_arguments.done' }))
    .filter(Boolean);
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
      if (checked.name === 'request_camera_capture' && handlers.requestPhoto) {
        return done(await handlers.requestPhoto(checked.args.subject || ''));
      }
      if (checked.name === 'draft_cuisine_message') {
        return done(await handlers.draftMessage?.(checked.args.recipient, checked.args.body) || { ok: false, error: 'Open Chloe to prepare a Cuisine message.' });
      }
      if (checked.name === 'get_pantry_expiries') {
        return done(await handlers.expiries?.() || { ok: false, error: 'Pantry dates are unavailable here.' });
      }
      if (['get_week_plan', 'suggest_week_meals', 'draft_week_meals'].includes(checked.name)) {
        return done(await handlers.week?.(checked.name, checked.args) || { ok: false, error: 'Open Chloe to use the weekly planner.' });
      }
      if (DINNER_TOOLS.includes(checked.name)) {
        return done(handlers.dinner ? await handlers.dinner(checked.name, checked.args) : { ok: false, error: 'Open Chloe to coordinate dinner.' });
      }
      if (!handlers.cooking) return done({ ok: false, code: 'not_cooking', error: 'Cook Mode is not open, so there is no step or timer to change. Tell the cook to open a recipe and start cooking.' + NOTHING });
      if (checked.name === 'advance_step') {
        const out = await handlers.cooking.advance(checked.args.direction, checked.args.from_step);
        return done(out?.ok ? { ok: true, executed: true, ...out } : { ok: false, error: out?.error || 'The step could not be changed.' + NOTHING });
      }
      if (COOK_TOOLS.includes(checked.name)) {
        if (!handlers.cooking.run) return done({ ok: false, error: 'That is not available on this screen.' + NOTHING });
        const out = await handlers.cooking.run(checked.name, checked.args);
        return done(out?.ok ? { ok: true, ...out } : { ok: false, error: out?.error || 'That could not be done.' + NOTHING });
      }
      const out = await handlers.cooking.timer(checked.args.seconds, checked.args.label || '');
      return done(out?.ok ? { ok: true, executed: true, ...out, note: 'A timer on the screen does not turn off or watch your stove.' } : { ok: false, error: out?.error || 'The timer could not be started.' + NOTHING });
    }
    // confirm: the cook taps, the model waits.
    if (checked.name === 'finish_cooking_session') {
      if (!handlers.cooking?.run) return done({ ok: false, code: 'not_cooking', error: 'Cook Mode is not open, so there is nothing to finish.' + NOTHING });
      const out = await handlers.cooking.run('finish_cooking_session', {});
      return done(out?.ok ? { ok: true, executed: false, status: 'awaiting_cook_confirmation', note: 'The cook has been asked to confirm on the screen. The cook session is NOT finished. Say that it waits for their tap.' } : { ok: false, error: out?.error || 'That could not be offered to the cook.' + NOTHING });
    }
    const queued = await handlers.confirm(checked.name, checked.args);
    return done(queued
      ? { ok: true, executed: false, status: 'awaiting_cook_confirmation', note: checked.name === 'update_shopping_list' ? 'The list is ready for review. The cook can say “Read the list” or “Yes, save it”, or use the on-screen buttons.' : 'The cook has been asked to confirm on the screen. It is NOT done yet. Say that it waits for their tap.' }
      : { ok: false, error: 'That could not be offered to the cook.' + NOTHING });
  } catch {
    return done({ ok: false, code: 'failed', error: 'That did not work.' + NOTHING });
  }
}

// A move is only made when the cook is where the model thinks they are. A repeated or late request (the model saw step 3, the cook
// already moved to 4) answers with where the cook is now instead of skipping a step. -> { ok, target } | { ok: false, error, step }
export function checkAdvance({ direction, fromStep, step, total }) {
  if (Number.isInteger(fromStep) && fromStep !== step + 1) return { ok: false, stale: true, step: step + 1, total, error: `The cook is on step ${step + 1}, not step ${fromStep}, so nothing was moved. Read the current step before moving again.` };
  const target = direction === 'next' ? step + 1 : step - 1;
  if (target < 0) return { ok: false, step: step + 1, total, error: 'This is already the first step. Nothing was changed.' };
  if (target >= total) return { ok: false, step: step + 1, total, error: 'This is the last step. The cook can finish from the screen. Nothing was changed.' };
  return { ok: true, target };
}

// The two events that hand the result back to the model and let it speak.
export function toolReplyEvents(result) {
  return [
    { type: 'conversation.item.create', item: { type: 'function_call_output', call_id: result.callId, output: JSON.stringify(result.output).slice(0, 12000) } },
    { type: 'response.create' },
  ];
}
