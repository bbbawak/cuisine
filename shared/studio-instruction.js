// Turns a creator's plain-language edit request into the concrete Studio actions it maps to.
// Pure and deterministic: nothing here touches footage. Anything the request asks for that Studio
// cannot do automatically is listed in `manual`, so the screen never pretends it happened.

const WORD_NUMBERS = { ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, 'forty-five': 45, sixty: 60, ninety: 90 };

function seconds(text) {
  const minute = text.match(/\b(?:(one|a|1|2|two)\s*-?\s*)minutes?\b/);
  if (minute) return /2|two/.test(minute[1]) ? 120 : 60;
  const numeric = text.match(/\b(\d{1,3})\s*-?\s*(?:s|sec|secs|second|seconds)\b/);
  if (numeric) return Number(numeric[1]);
  const worded = text.match(/\b(ten|fifteen|twenty|thirty|forty-five|forty|sixty|ninety)\s*-?\s*seconds?\b/);
  if (worded) return WORD_NUMBERS[worded[1]];
  return null;
}

/**
 * @param {string} request
 * @returns {{ target: number | null, cut: 'highlights' | 'pauses' | null, labels: boolean, stepNumbers: boolean,
 *   captions: boolean, voiceover: boolean, finalReveal: boolean, elegant: boolean, manual: string[], understood: boolean, summary: string }}
 */
export function planStudioEdit(request) {
  const text = String(request || '').toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 400);
  const plan = { target: null, cut: null, labels: false, stepNumbers: false, captions: false, voiceover: false, finalReveal: false, elegant: false, manual: [], understood: false, summary: '' };
  if (!text) { plan.summary = 'Tell Studio what you want, for example "Make this 30 seconds with step labels."'; return plan; }

  const target = seconds(text);
  if (target != null) plan.target = Math.max(8, Math.min(90, target));
  if (target != null && target > 90) plan.manual.push('A smart cut keeps at most 90 seconds. Add more clips by hand in Clips for a longer video.');
  if (/\b(remove|cut|trim|drop|skip)\b[^.]*\b(pauses?|silences?|quiet|dead air|waiting)\b/.test(text)) plan.cut = 'pauses';
  else if (plan.target != null || /\b(highlights?|best (?:bits|moments|parts)|shorter|tighten|tutorial|reel|short)\b/.test(text)) plan.cut = 'highlights';
  plan.stepNumbers = /\bstep (?:numbers?|labels?)\b|\bnumber(?:ed)? (?:the )?steps\b/.test(text);
  plan.labels = plan.stepNumbers || /\b(ingredient|cooking)? ?labels?\b|\bingredient highlights?\b|\bhighlight (?:the )?ingredients\b/.test(text);
  plan.captions = /\bcaptions?\b|\bsubtitles?\b/.test(text);
  plan.voiceover = /\bvoice ?-?over\b|\bnarrat(?:e|ion)\b|\bvoice\b/.test(text);
  plan.finalReveal = /\b(final|finished) (?:dish|plate|reveal)\b|\bfood reveal\b|\bfocus on the (?:food|dish)\b/.test(text);
  plan.elegant = /\b(elegant|beautiful|clean|minimal|classy|refined)\b/.test(text);

  if (plan.finalReveal) plan.manual.push('Move your best shot of the finished dish to the end in Clips. Studio does not pick the reveal shot for you.');
  if (plan.voiceover) plan.manual.push('Record your own voice or approve an AI voice script in Voice before it is added.');
  if (plan.captions) plan.manual.push('Captions come from your own speech: open Voice and choose "Make captions from speech".');

  plan.understood = Boolean(plan.cut || plan.labels || plan.captions || plan.voiceover || plan.finalReveal || plan.elegant);
  const did = [];
  if (plan.cut === 'pauses') did.push('cut quiet pauses');
  if (plan.cut === 'highlights') did.push(plan.target ? `cut to about ${plan.target} seconds of highlights` : 'cut to the highlights');
  if (plan.labels) did.push(plan.stepNumbers ? 'add numbered step labels' : 'add cooking labels');
  if (plan.elegant) did.push('use the Minimal style');
  plan.summary = plan.understood
    ? (did.length ? `Studio will ${did.join(', then ')}.` : 'Studio will open the tools for this.') + (plan.manual.length === 1 ? ' One part needs you.' : plan.manual.length > 1 ? ' A few parts need you.' : '')
    : 'Studio could not match that request to an edit. Try a length ("make this 15 seconds"), "remove the pauses", "add step labels", "add a voiceover" or "add captions".';
  return plan;
}
