import { assessReadiness, checkReading, foodSafetyAnswer, parseTemperature, readObservation } from './readiness.js';
import { troubleshoot } from './troubleshoot.js';
import { spokenDuration } from './hands-free.js';

// What the live voice tools do to the cook session. Pure: it reads a snapshot of the session the app holds and returns the answer
// plus `effects` (the same effect objects the typed and spoken commands use) for the device to carry out. The snapshot is the only
// truth about the step, the timers and the evidence, so a model that "remembers" a different step cannot move the cook.
//
// snapshot: { now, recipe: { title, ingredients[], steps[], substitutions[] }, step, mode, paused, timers[{id,label,seconds,running}],
//             criteria, evidence, elapsedSeconds, timerFinished, photo: { summary, verdict } | null }
// -> { ok: true, ...result, effects?: [] } | { ok: false, error }

const norm = (text) => String(text || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const amount = (item) => [item.amount, item.unit].filter((part) => part !== undefined && part !== '').join(' ');

function evidenceFor(snap) {
  return { ...(snap.evidence || {}), elapsedSeconds: snap.elapsedSeconds, timerFinished: snap.timerFinished };
}

function readiness(snap) {
  const criteria = snap.criteria;
  if (!criteria) return null;
  const out = assessReadiness(criteria, evidenceFor(snap));
  return { verdict: out.verdict, label: out.label, reasons: out.reasons.slice(0, 3), missing: out.missing.slice(0, 3).map((item) => item.question), recovery: (out.recovery || []).slice(0, 2), safety_note: out.safetyNote || '', next_action: out.nextAction || '' };
}

export function runCookTool(name, args, snap) {
  const steps = snap?.recipe?.steps || [];
  const step = Math.max(0, Math.min(Math.max(0, steps.length - 1), snap?.step || 0));
  const now = snap?.now ?? Date.now();
  const stepText = steps[step] || '';
  const timers = (snap?.timers || []).map((timer) => ({ id: timer.id, label: timer.label || 'Timer', seconds_left: Math.max(0, Math.round(timer.seconds)), spoken: timer.seconds <= 0 ? 'finished' : `${spokenDuration(timer.seconds)} left`, running: timer.running !== false }));
  const stamp = { step: step + 1, total: steps.length };

  switch (name) {
    case 'get_cooking_session':
      return {
        ok: true, recipe: snap.recipe?.title || '', ...stamp, step_text: stepText, mode: snap.mode || 'guided', guidance_paused: Boolean(snap.paused), timers,
        reported: (snap.evidence?.observations || []).slice(-8).map((item) => `${item.id}: ${item.option}`),
        temperatures_c: (snap.evidence?.temperatures || []).slice(-4).map((item) => item.c),
        warnings: (snap.evidence?.warnings || []).slice(-3), readiness: readiness(snap),
        note: 'This is the live session on the cook\'s screen. Trust it over anything said earlier.',
      };
    case 'get_current_step':
      return { ok: true, ...stamp, text: stepText, uses: (snap.stepIngredients || []).map((item) => ({ name: item.name, amount: amount(item) })) };
    case 'get_recipe_ingredients':
      return { ok: true, recipe: snap.recipe?.title || '', ingredients: (snap.recipe?.ingredients || []).slice(0, 80).map((item) => ({ name: item.name, amount: amount(item), note: item.note || '' })) };
    case 'get_readiness_criteria': {
      if (!snap.criteria) return { ok: false, error: 'There is no readiness check for this step.' };
      const c = snap.criteria;
      return { ok: true, ...stamp, text: c.text, checks: c.checks.map((check) => ({ id: check.id, question: check.question, options: check.options.map((option) => option.label) })), temperature_needed: Boolean(c.measured), readiness: readiness(snap), note: 'A photo or a timer never makes a step ready on its own. Meat and poultry need a thermometer reading.' };
    }
    case 'repeat_step':
      return { ok: true, ...stamp, text: stepText, effects: [{ type: 'speak', text: stepText }] };
    case 'pause_cooking':
      return { ok: true, paused: true, note: 'Voice guidance is paused. Timers keep running. Nothing on the stove or oven is paused.', effects: [{ type: 'guidance', paused: true }] };
    case 'resume_cooking':
      return { ok: true, paused: false, effects: [{ type: 'guidance', paused: false }] };
    case 'get_active_timers':
      return { ok: true, timers, note: timers.length ? 'A finished timer is a reminder to check the food. It does not mean the food is done.' : 'No timers are running.' };
    case 'cancel_timer': {
      if (!timers.length) return { ok: false, error: 'There are no timers to cancel. Nothing was changed.' };
      const label = norm(args.label);
      const found = label ? timers.filter((timer) => norm(timer.label).includes(label)) : timers.length === 1 ? timers : [];
      if (found.length === 0) return { ok: false, error: label ? `No timer is called ${args.label}. The timers are: ${timers.map((timer) => timer.label).join(', ')}. Nothing was changed.` : `There is more than one timer: ${timers.map((timer) => timer.label).join(', ')}. Ask which one. Nothing was changed.` };
      if (found.length > 1) return { ok: false, error: `More than one timer matches: ${found.map((timer) => timer.label).join(', ')}. Ask which one. Nothing was changed.` };
      return { ok: true, cancelled: found[0].label, effects: [{ type: 'timer.cancel', id: found[0].id }] };
    }
    case 'record_user_observation': {
      const parsed = readObservation(args.observation, snap.criteria);
      if (parsed.urgent) return { ok: true, urgent: true, recorded: false, advice: 'Treat this as an emergency: stay safe, turn off the heat if it is safe to reach, and do not use water on a grease fire.', effects: [{ type: 'hazard', id: 'fire' }] };
      if (!parsed.matches.length) return { ok: true, recorded: false, note: 'That does not match a check for this step. Nothing was recorded as evidence. Ask the cook what they see, taste or measure.', readiness: readiness(snap) };
      const entries = parsed.matches.map((entry) => ({ id: entry.id, option: entry.option }));
      const next = { ...snap, evidence: { ...(snap.evidence || {}), observations: [...(snap.evidence?.observations || []), ...entries.map((entry) => ({ ...entry, source: 'user', at: now, step }))] } };
      return { ok: true, recorded: true, source: 'the cook\'s own report, not verified', entries, readiness: readiness(next), effects: [{ type: 'observe', entries }] };
    }
    case 'record_temperature': {
      const parsed = parseTemperature(args.reading);
      if (!parsed) return { ok: false, error: 'That is not a temperature reading. Ask for the number and Celsius or Fahrenheit. Nothing was recorded.' };
      if (!parsed.unit) return { ok: false, needs_unit: true, error: `${parsed.value} degrees, but the unit was not said. Ask Celsius or Fahrenheit, then try again. Nothing was recorded.` };
      const reading = checkReading(parsed.value, parsed.unit);
      if (!reading.ok) return { ok: false, error: `${reading.error || 'That reading is not possible.'} Ask the cook to read it again. Nothing was recorded.` };
      const next = { ...snap, evidence: { ...(snap.evidence || {}), temperatures: [...(snap.evidence?.temperatures || []), { c: reading.c, at: now, step }] } };
      return { ok: true, recorded: true, celsius: reading.c, readiness: readiness(next), effects: [{ type: 'temperature', c: reading.c, value: parsed.value, unit: parsed.unit }] };
    }
    case 'check_food_safety': {
      const out = foodSafetyAnswer(args.question, snap.recipe || {}, stepText);
      return { ok: true, answer: out?.say || 'I do not have a fixed rule for that. Use the written recipe and a food thermometer, and when in doubt, throw it out.', note: 'These are fixed rules, not a judgement about the cook\'s food. A photo cannot prove food is safe.' };
    }
    case 'check_ingredient_substitution': {
      const wanted = norm(args.ingredient).replace(/s$/, '');
      const listed = (snap.recipe?.substitutions || []).filter((line) => norm(line).includes(wanted));
      const inRecipe = (snap.recipe?.ingredients || []).some((item) => norm(item.name).includes(wanted) || wanted.includes(norm(item.name).replace(/s$/, '')));
      if (listed.length) return { ok: true, listed: true, swap: listed[0], note: 'Check it suits the cook\'s diet and allergies.' };
      return { ok: true, listed: false, in_recipe: inRecipe, answer: inRecipe ? 'The recipe lists no swap for this. Say so plainly. Do not invent one with exact amounts: offer a general idea and say it will change the dish.' : 'That is not an ingredient in this recipe.' };
    }
    case 'suggest_recipe_adjustment': {
      const out = troubleshoot(args.problem, { recipe: snap.recipe, stepText, evidence: snap.evidence });
      if (!out) return { ok: true, understood: false, answer: 'I could not tell what went wrong. Ask the cook what they see, smell or taste.' };
      return { ok: true, understood: true, answer: out.say, steps: out.steps, urgent: Boolean(out.urgent), effects: [{ type: 'advice', id: out.id, steps: out.steps, urgent: Boolean(out.urgent) }, ...(out.urgent ? [{ type: 'hazard', id: out.id }] : [])] };
    }
    case 'request_camera_capture':
      return { ok: true, executed: false, status: 'awaiting_cook_choice', note: 'The Show Chef card is open on the cook\'s screen. The camera is OFF and stays off until the cook taps to take or choose a photo. Tell them how to share one and that they can say no.', effects: [{ type: 'show', subject: args.subject || '' }] };
    case 'analyze_cooking_image':
      return snap.photo
        ? { ok: true, summary: snap.photo.summary, verdict: snap.photo.verdict, note: 'This is what the photo shows. It is not proof of doneness, safety or allergens.' }
        : { ok: false, error: 'The cook has not shared a photo in this session. Use request_camera_capture to offer it. Nothing was analyzed.' };
    case 'finish_cooking_session':
      return { ok: true, effects: [{ type: 'finish.ask' }] };
    default:
      return { ok: false, error: 'That is not something Chef can do here. Nothing was changed.' };
  }
}
